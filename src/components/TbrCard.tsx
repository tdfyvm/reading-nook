"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import OpenLibrarySearch, { type OLResult } from "@/components/OpenLibrarySearch";
import { coverSrc } from "@/lib/series";
import { normalizeKey, todayKey } from "@/lib/library";
import { SEASON_KEYS, THEMES, seasonFor, type SeasonKey } from "@/lib/seasons";

const MAX = 10;

const MOODS: { emoji: string; label: string }[] = [
  { emoji: "😴", label: "Boring" },
  { emoji: "🥱", label: "Too slow" },
  { emoji: "🙄", label: "Not for me" },
  { emoji: "😤", label: "Frustrating" },
  { emoji: "🤢", label: "Yuck" },
  { emoji: "😭", label: "Too sad" },
  { emoji: "💔", label: "Let me down" },
  { emoji: "🙈", label: "Too much" },
  { emoji: "🤯", label: "Confusing" },
  { emoji: "🕰️", label: "Wrong time" },
];

type CardBook = {
  id: string;
  title: string;
  author: string;
  status: string;
  cover_id: number | null;
  custom_cover_url: string | null;
};

type Entry = { book_id: string; moods: string[]; book: CardBook };
type Plain = { id: string; title: string; author: string; status: string };

// Grey while still to read, half grey while reading, full colour once read or stopped
function coverFilter(status: string) {
  if (status === "Want to read") return "grayscale(1) contrast(0.9) brightness(1.05)";
  if (status === "Reading" || status === "Rereading") return "grayscale(0.5)";
  return "none";
}

function statusLabel(status: string) {
  if (status === "Want to read") return "Still to read";
  if (status === "Reading") return "Reading now";
  if (status === "Rereading") return "Rereading";
  if (status === "Read") return "Finished ✓";
  if (status === "Stopped reading") return "Stopped";
  return status;
}

export default function TbrCard({
  refreshKey,
  onLibraryChanged,
}: {
  refreshKey?: string;
  onLibraryChanged?: () => void;
}) {
  const [today, setToday] = useState<string | null>(null);
  const [preview, setPreview] = useState<SeasonKey | "auto">("auto");
  const [showPreview, setShowPreview] = useState(false);

  const [entries, setEntries] = useState<Entry[]>([]);
  const [library, setLibrary] = useState<Plain[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<"library" | "search">("library");
  const [filter, setFilter] = useState("");
  const [pickId, setPickId] = useState("");
  const [moodFor, setMoodFor] = useState<string | null>(null);

  useEffect(() => {
    setToday(todayKey());
  }, []);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    const { data, error: loadError } = await supabase
      .from("tbr_card_books")
      .select("book_id, moods, books(id, title, author, status, cover_id, custom_cover_url)")
      .eq("owner_id", user.id)
      .order("position", { ascending: true })
      .order("added_at", { ascending: true });

    if (loadError) {
      setError("Couldn't load your TBR card: " + loadError.message);
      return;
    }

    const rows = (data ?? []) as unknown as {
      book_id: string;
      moods: string[] | null;
      books: CardBook | CardBook[] | null;
    }[];

    setEntries(
      rows.flatMap((row) => {
        const book = Array.isArray(row.books) ? row.books[0] : row.books;
        return book ? [{ book_id: row.book_id, moods: row.moods ?? [], book }] : [];
      })
    );

    const { data: mine } = await supabase
      .from("books")
      .select("id, title, author, status")
      .eq("owner_id", user.id)
      .order("title", { ascending: true })
      .limit(2000);

    setLibrary((mine ?? []) as Plain[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function putOnCard(bookId: string): Promise<string> {
    if (entries.length >= MAX) return `The card holds at most ${MAX} books.`;

    const { error: insertError } = await supabase
      .from("tbr_card_books")
      .insert({ book_id: bookId, position: entries.length });

    if (insertError) {
      return insertError.code === "23505"
        ? "That book is already on your card."
        : insertError.message;
    }

    return "";
  }

  async function addExisting() {
    if (!pickId || busy) return;

    setBusy(true);
    setError("");
    setMessage("");

    const problem = await putOnCard(pickId);

    setBusy(false);

    if (problem) {
      setError(problem);
      return;
    }

    setPickId("");
    setAdding(false);
    await load();
  }

  async function addFromSearch(result: OLResult) {
    if (busy) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) throw new Error("Please log in again.");

      const key = normalizeKey(result.title);
      const authorKey = normalizeKey(result.author ?? "");

      let match: Plain | undefined = library.find(
        (book) =>
          normalizeKey(book.title) === key &&
          (!authorKey || normalizeKey(book.author) === authorKey)
      );
      let created = false;

      if (!match) {
        const { data, error: insertError } = await supabase
          .from("books")
          .insert({
            owner_id: user.id,
            title: result.title.slice(0, 300),
            author: (result.author || "Unknown author").slice(0, 300),
            status: "Want to read",
            rating: 0,
            cover_id: result.cover_id,
          })
          .select("id, title, author, status")
          .single();

        if (insertError || !data) {
          throw new Error(insertError?.message ?? "Couldn't add the book to your library.");
        }

        match = data as Plain;
        created = true;
      }

      const problem = await putOnCard(match.id);
      if (problem) throw new Error(problem);

      setMessage(
        created
          ? `"${match.title}" was added to your library as Want to read, and to your card.`
          : `"${match.title}" is on your card.`
      );
      setAdding(false);
      await load();
      if (created) onLibraryChanged?.();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function removeFromCard(bookId: string) {
    const { error: deleteError } = await supabase
      .from("tbr_card_books")
      .delete()
      .eq("book_id", bookId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setEntries((current) => current.filter((entry) => entry.book_id !== bookId));
  }

  async function toggleMood(bookId: string, emoji: string) {
    const entry = entries.find((item) => item.book_id === bookId);
    if (!entry) return;

    const next = entry.moods.includes(emoji)
      ? entry.moods.filter((item) => item !== emoji)
      : [...entry.moods, emoji];

    if (next.length > 3) {
      setError("Pick up to 3 feelings.");
      return;
    }

    const { error: updateError } = await supabase
      .from("tbr_card_books")
      .update({ moods: next })
      .eq("book_id", bookId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setError("");
    setEntries((current) =>
      current.map((item) => (item.book_id === bookId ? { ...item, moods: next } : item))
    );
  }

  if (!today) return null;

  const key: SeasonKey = preview === "auto" ? seasonFor(today) : preview;
  const theme = THEMES[key];

  const onCard = new Set(entries.map((entry) => entry.book_id));
  const choices = library.filter(
    (book) =>
      !onCard.has(book.id) &&
      `${book.title} ${book.author}`.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <section
      className="relative mb-10 overflow-hidden rounded-3xl border-2 p-6 shadow-sm sm:p-8"
      style={{ borderColor: theme.border, color: theme.ink }}
    >
      <div
      aria-hidden="true"
      className="absolute inset-0 bg-cover bg-center opacity-40"
      style={{ backgroundImage: `url('${theme.image}')`}}
      />
      <span aria-hidden="true" className="pointer-events-none absolute left-3 top-2 select-none text-3xl opacity-60">{theme.deco[0]}</span>
      <span aria-hidden="true" className="pointer-events-none absolute right-3 top-2 select-none text-3xl opacity-60">{theme.deco[1]}</span>
      <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-3 select-none text-3xl opacity-50">{theme.deco[2]}</span>
      <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-3 select-none text-3xl opacity-50">{theme.deco[3]}</span>

      <div className="relative z-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-serif text-2xl sm:text-3xl">
              {theme.deco[0]} {theme.title}
            </h3>
            <p className="mt-1 text-sm opacity-80">
              {entries.length}/{MAX} books · {theme.tagline}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setAdding((current) => !current);
              setError("");
            }}
            disabled={entries.length >= MAX && !adding}
            className="rounded-full px-5 py-2 text-sm font-medium text-white shadow-sm disabled:opacity-50"
            style={{ backgroundColor: theme.accent }}
          >
            {adding ? "Close" : "+ Add a book"}
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-white/90 p-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mt-3 rounded-lg bg-white/90 p-2 text-sm text-green-800">
            {message}
          </p>
        )}

        {adding && (
          <div className="mt-4 rounded-2xl bg-white/90 p-4 text-[#453B32]">
            <div className="mb-3 flex gap-2">
              {(["library", "search"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setTab(option)}
                  className={`rounded-full border px-4 py-1.5 text-sm ${
                    tab === option
                      ? "border-[#75634D] bg-[#75634D] text-white"
                      : "border-[#DCCFBD] bg-white"
                  }`}
                >
                  {option === "library" ? "From my library" : "Search for a book"}
                </button>
              ))}
            </div>

            {tab === "library" ? (
              <div className="space-y-2">
                <input
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Filter by title or author..."
                  className="w-full rounded-xl border border-[#DCCFBD] bg-white px-4 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <select
                    value={pickId}
                    onChange={(event) => setPickId(event.target.value)}
                    className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Choose a book...</option>
                    {choices.slice(0, 300).map((book) => (
                      <option key={book.id} value={book.id}>
                        {book.title} — {book.author}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void addExisting()}
                    disabled={busy || !pickId}
                    className="rounded-xl bg-[#65795A] px-4 py-2 text-sm text-white disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <p className="mb-2 text-xs text-[#8C7D6A]">
                  A book that isn&apos;t in your library yet is added to it as
                  &quot;Want to read&quot;.
                </p>
                <OpenLibrarySearch
                  actionLabel="Add to my TBR"
                  onPick={addFromSearch}
                  busy={busy}
                />
              </div>
            )}
          </div>
        )}

        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5">
          {entries.map(({ book_id, moods, book }) => {
            const stopped = book.status === "Stopped reading";

            return (
              <li key={book_id} className="min-w-0">
                <div className="relative">
                  <Link
                    href={`/books/${book.id}`}
                    className="block overflow-hidden rounded-lg shadow-md transition duration-700 hover:-translate-y-1"
                    style={{ filter: coverFilter(book.status) }}
                  >
                    <BookThumb
                      title={book.title}
                      src={coverSrc(book)}
                      className="aspect-[2/3] w-full"
                    />
                  </Link>

                  {stopped && moods.length > 0 && (
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-1 flex justify-center"
                      aria-label={`Feelings: ${moods.join(" ")}`}
                    >
                      <span className="rounded-full bg-white/85 px-2 py-0.5 text-lg shadow">
                        {moods.join(" ")}
                      </span>
                    </div>
                  )}
                </div>

                <p className="mt-2 truncate font-serif text-sm font-semibold leading-snug">
                  {book.title}
                </p>
                <p className="truncate text-xs opacity-80">{book.author}</p>
                <p className="text-[10px] uppercase tracking-wider opacity-70">
                  {statusLabel(book.status)}
                </p>

                <div className="mt-1 flex flex-wrap gap-x-3 text-xs">
                  {stopped && (
                    <button
                      type="button"
                      onClick={() => setMoodFor(moodFor === book_id ? null : book_id)}
                      className="underline"
                    >
                      {moods.length > 0 ? "Change feelings" : "How did it feel?"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void removeFromCard(book_id)}
                    className="underline opacity-80"
                  >
                    Remove
                  </button>
                </div>

                {stopped && moodFor === book_id && (
                  <div className="mt-2 rounded-xl bg-white/90 p-2 text-[#453B32]">
                    <div className="flex flex-wrap gap-1">
                      {MOODS.map((mood) => (
                        <button
                          key={mood.emoji}
                          type="button"
                          title={mood.label}
                          aria-label={mood.label}
                          aria-pressed={moods.includes(mood.emoji)}
                          onClick={() => void toggleMood(book_id, mood.emoji)}
                          className={`rounded-lg px-1.5 py-1 text-lg ${
                            moods.includes(mood.emoji)
                              ? "bg-[#E8DDCC] ring-2 ring-[#8B6F47]"
                              : "hover:bg-[#F0E8DB]"
                          }`}
                        >
                          {mood.emoji}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1 text-[10px] text-[#8C7D6A]">Pick up to 3.</p>
                  </div>
                )}
              </li>
            );
          })}

          {entries.length < MAX && (
            <li className="min-w-0">
              <button
                type="button"
                onClick={() => {
                  setAdding(true);
                  setError("");
                }}
                className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-sm transition hover:bg-white/40"
                style={{ borderColor: theme.accent, color: theme.accent }}
              >
                <span className="text-3xl leading-none">＋</span>
                Add a book
              </button>
            </li>
          )}
        </ul>

        {entries.length >= MAX && (
          <p className="mt-3 text-xs opacity-80">
            The card is full. Remove a book to make room.
          </p>
        )}

        <div className="mt-4 text-xs opacity-80">
          <button type="button" onClick={() => setShowPreview((current) => !current)} className="underline">
            {showPreview ? "Hide theme preview" : "Preview another theme"}
          </button>
          {showPreview && (
            <select
              value={preview}
              onChange={(event) => setPreview(event.target.value as SeasonKey | "auto")}
              className="ml-3 rounded-lg border border-[#DCCFBD] bg-white px-2 py-1 text-[#453B32]"
            >
              <option value="auto">Automatic (today)</option>
              {SEASON_KEYS.map((item) => (
                <option key={item} value={item}>
                  {THEMES[item].label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    </section>
  );
}