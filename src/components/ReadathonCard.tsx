"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import ChallengeLinkSelect from "@/components/ChallengeLinkSelect";
import { clock } from "@/lib/sessions";

type Row = {
  name: string;
  hours: number;
  started_at: string | null;
  challenge_id: string | null;
};

type Item = { book_id: string; done: boolean; title: string; author: string };
type Plain = { id: string; title: string; author: string; status: string };

export default function ReadathonCard({
  id,
  embedded = false,
  onDeleted,
}: {
  id: string;
  embedded?: boolean;
  onDeleted?: () => void;
}) {
  const [row, setRow] = useState<Row | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [library, setLibrary] = useState<Plain[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [pickId, setPickId] = useState("");
  const [onlyTbr, setOnlyTbr] = useState(true);
  const [hoursDraft, setHoursDraft] = useState("");

  const load = useCallback(async () => {
    const { data: ra, error: raError } = await supabase
      .from("readathons")
      .select("name, hours, started_at, challenge_id")
      .eq("id", id)
      .maybeSingle();

    if (raError) setError(raError.message);

    setRow((ra as Row | null) ?? null);
    if (ra) setHoursDraft(String(ra.hours));

    const { data: rows } = await supabase
      .from("readathon_books")
      .select("book_id, done, books(title, author)")
      .eq("readathon_id", id)
      .order("added_at", { ascending: true });

    setItems(
      (rows ?? []).map((entry) => {
        const raw = (entry as unknown as {
          book_id: string;
          done: boolean;
          books: { title: string; author: string } | { title: string; author: string }[] | null;
        });
        const book = Array.isArray(raw.books) ? raw.books[0] : raw.books;

        return {
          book_id: raw.book_id,
          done: raw.done,
          title: book?.title ?? "Unknown book",
          author: book?.author ?? "",
        };
      })
    );

    const { data: mine } = await supabase
      .from("books")
      .select("id, title, author, status")
      .order("title", { ascending: true });

    setLibrary((mine ?? []) as Plain[]);
    setLoaded(true);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const started = row?.started_at ?? null;

  useEffect(() => {
    setNow(Date.now());
    if (!started) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [started]);

  async function act(
    action: () => PromiseLike<{ error: { message: string } | null }>,
    done: string
  ) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");

    const { error: actionError } = await action();

    setBusy(false);

    if (actionError) {
      setError(actionError.message);
      return false;
    }

    if (done) setMessage(done);
    await load();
    return true;
  }

  const patch = (values: Record<string, unknown>, done: string) =>
    act(() => supabase.from("readathons").update(values).eq("id", id), done);

  async function remove() {
    if (!row || !window.confirm(`Delete the readathon "${row.name}"?`)) return;

    const { error: deleteError } = await supabase.from("readathons").delete().eq("id", id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    onDeleted?.();
  }

  if (!loaded) return <p className="text-sm">Loading the readathon...</p>;
  if (!row) return <p role="alert" className="text-sm text-red-700">Readathon not found.</p>;

  const totalMs = row.hours * 3600000;
  const startMs = row.started_at ? new Date(row.started_at).getTime() : null;
  const elapsed = startMs ? Math.max(0, now - startMs) : 0;
  const phase = !startMs ? "ready" : elapsed >= totalMs ? "done" : "running";
  const percent = startMs ? Math.min(100, Math.round((elapsed / totalMs) * 100)) : 0;

  const finished = items.filter((item) => item.done).length;
  const added = new Set(items.map((item) => item.book_id));
  const choices = library.filter(
    (book) => !added.has(book.id) && (!onlyTbr || book.status === "Want to read")
  );

  return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-[#F4F8FF] p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-serif text-2xl">⏳ {row.name}</h2>
        {embedded && (
          <Link href={`/challenges/ideas/readathon/${id}`} className="text-xs underline">
            Open full page
          </Link>
        )}
      </div>

      <div className="mt-4 rounded-2xl bg-white p-5 text-center shadow-sm">
        <p className="text-xs uppercase tracking-widest text-[#8C7D6A]">
          {phase === "ready" && `${row.hours}-hour readathon`}
          {phase === "running" && "Time left"}
          {phase === "done" && "Readathon finished"}
        </p>
        <p className="mt-1 font-mono text-5xl tabular-nums">
          {phase === "ready" && clock(totalMs)}
          {phase === "running" && clock(totalMs - elapsed)}
          {phase === "done" && "00:00:00"}
        </p>

        <div className="mt-3 h-3 overflow-hidden rounded-full bg-[#E6E9F2]">
          <div
            className="h-full rounded-full bg-[#9DB7E8] transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>

        {phase === "ready" && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void patch({ started_at: new Date().toISOString() }, "Good luck!")}
              disabled={busy}
              className="rounded-full bg-[#65795A] px-6 py-3 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
            >
              ▶ Start now
            </button>
            <label className="text-sm">
              Hours{" "}
              <input
                type="number"
                min="1"
                max="168"
                value={hoursDraft}
                onChange={(event) => setHoursDraft(event.target.value)}
                onBlur={() => {
                  const hours = Number(hoursDraft);
                  if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
                    setError("Hours must be a whole number between 1 and 168.");
                    setHoursDraft(String(row.hours));
                    return;
                  }
                  if (hours !== row.hours) void patch({ hours }, "Length updated.");
                }}
                className="w-20 rounded-lg border border-[#DCCFBD] px-2 py-1 text-sm"
              />
            </label>
          </div>
        )}

        {phase !== "ready" && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Reset the timer? Your book list stays.")) {
                void patch({ started_at: null }, "Timer reset.");
              }
            }}
            disabled={busy}
            className="mt-3 text-xs underline disabled:opacity-50"
          >
            Reset the timer
          </button>
        )}

        {phase === "done" && (
          <p className="mt-2 text-sm text-[#556B4A]">
            You finished {finished} of {items.length} books. Well done! 🎉
          </p>
        )}
      </div>

      <h3 className="mt-6 font-serif text-xl">
        Readathon TBR ({finished}/{items.length} finished)
      </h3>

      {items.length === 0 ? (
        <p className="mt-2 text-sm italic text-[#786956]">No books yet. Add some below.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((item) => (
            <li
              key={item.book_id}
              className="flex items-center gap-3 rounded-xl border border-[#E1E6F2] bg-white p-3"
            >
              <input
                type="checkbox"
                checked={item.done}
                onChange={(event) =>
                  void act(
                    () =>
                      supabase
                        .from("readathon_books")
                        .update({ done: event.target.checked })
                        .eq("readathon_id", id)
                        .eq("book_id", item.book_id),
                    ""
                  )
                }
                disabled={busy}
                aria-label={`Finished ${item.title}`}
                className="h-5 w-5 accent-[#65795A]"
              />
              <Link
                href={`/books/${item.book_id}`}
                className={`min-w-0 flex-1 text-sm hover:underline ${
                  item.done ? "text-[#8C7D6A] line-through" : ""
                }`}
              >
                <span className="font-medium">{item.title}</span>{" "}
                <span className="text-xs text-[#8C7D6A]">{item.author}</span>
              </Link>
              <button
                type="button"
                onClick={() =>
                  void act(
                    () =>
                      supabase
                        .from("readathon_books")
                        .delete()
                        .eq("readathon_id", id)
                        .eq("book_id", item.book_id),
                    ""
                  )
                }
                disabled={busy}
                className="text-xs text-red-700 underline disabled:opacity-50"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 space-y-2">
        <div className="flex gap-2">
          <select
            value={pickId}
            onChange={(event) => setPickId(event.target.value)}
            className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
          >
            <option value="">Add a book from my library...</option>
            {choices.slice(0, 300).map((book) => (
              <option key={book.id} value={book.id}>
                {book.title} — {book.author}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={async () => {
              const ok = await act(
                () =>
                  supabase
                    .from("readathon_books")
                    .insert({ readathon_id: id, book_id: pickId }),
                ""
              );
              if (ok) setPickId("");
            }}
            disabled={busy || !pickId}
            className="rounded-xl bg-[#65795A] px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            Add
          </button>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={onlyTbr}
            onChange={(event) => setOnlyTbr(event.target.checked)}
            className="accent-[#65795A]"
          />
          Only show books on my want-to-read shelf
        </label>
      </div>

      {!embedded && (
        <div className="mt-6 space-y-4 border-t border-[#E1E6F2] pt-5">
          <ChallengeLinkSelect
            value={row.challenge_id ?? ""}
            onChange={(value) =>
              void patch(
                { challenge_id: value || null },
                value ? "Linked. It now shows on that challenge's page." : "Unlinked."
              )
            }
            disabled={busy}
          />
          <button type="button" onClick={() => void remove()} className="text-sm text-red-700 underline">
            Delete this readathon
          </button>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mt-3 text-sm text-green-800">{message}</p>}
    </section>
  );
}