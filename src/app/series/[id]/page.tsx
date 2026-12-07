"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import Confetti from "@/components/Confetti";
import OpenLibrarySearch, { type OLResult } from "@/components/OpenLibrarySearch";
import SeriesCelebration from "@/components/SeriesCelebration";
import { coverSrc, loadSeries, type SeriesSummary, type ShelfState } from "@/lib/series";
import { daysBetween, normalizeKey } from "@/lib/library";
import { formatDate } from "@/lib/challenges";

type Plain = { id: string; title: string; author: string };
type Friend = { id: string; username: string };

const STATUS_LABEL = {
  reading: "Currently reading",
  "caught-up": "Caught up",
  "to-read": "To read",
  paused: "Paused",
  finished: "Finished",
  dnf: "DNF",
} as const;

function SeriesDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const seriesId = params.id;

  const [series, setSeries] = useState<SeriesSummary | null>(null);
  const [userId, setUserId] = useState("");
  const [friends, setFriends] = useState<Friend[]>([]);
  const [unassigned, setUnassigned] = useState<Plain[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [celebKey, setCelebKey] = useState(0);
  const [celebrate, setCelebrate] = useState(false);

  const [editing, setEditing] = useState(false);
  const [eName, setEName] = useState("");
  const [eAuthor, setEAuthor] = useState("");
  const [eTotal, setETotal] = useState("");
  const [eFinished, setEFinished] = useState(false);
  const [eStart, setEStart] = useState("");
  const [eEnd, setEEnd] = useState("");

  const [filter, setFilter] = useState("");
  const [pickId, setPickId] = useState("");
  const [showLookup, setShowLookup] = useState(false);

  const [boostFriend, setBoostFriend] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const { userId: uid, summaries, error: loadError } = await loadSeries();

    if (!uid) {
      router.replace("/login");
      return;
    }

    if (loadError) {
      setError("Couldn't load this series: " + loadError);
      setLoading(false);
      return;
    }

    const found = summaries.find((item) => item.id === seriesId) ?? null;

    if (!found) {
      setError("We couldn't find this series.");
      setLoading(false);
      return;
    }

    setUserId(uid);
    setSeries(found);

    const { data: rest } = await supabase
      .from("books")
      .select("id, title, author")
      .eq("owner_id", uid)
      .is("series_id", null)
      .order("title", { ascending: true })
      .limit(1000);

    setUnassigned((rest ?? []) as Plain[]);
    setLoading(false);
  }, [router, seriesId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    async function loadFriends() {
      const { data: rows } = await supabase
        .from("friendships")
        .select("requester_id, addressee_id")
        .eq("status", "accepted")
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);

      const ids = (rows ?? []).map((row) =>
        row.requester_id === userId ? row.addressee_id : row.requester_id
      ) as string[];

      if (ids.length === 0) {
        if (!cancelled) setFriends([]);
        return;
      }

      const { data: people } = await supabase
        .from("profiles")
        .select("id, username")
        .in("id", ids)
        .order("username", { ascending: true });

      if (!cancelled) setFriends((people ?? []) as Friend[]);
    }

    void loadFriends();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function act(
    action: () => PromiseLike<{ error: { message: string } | null }>,
    done: string
  ) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");

    const { error: actionError } = await action();

    if (actionError) {
      setBusy(false);
      setError(actionError.message);
      return false;
    }

    setMessage(done);
    await load();
    setCelebKey((current) => current + 1);
    setBusy(false);
    return true;
  }

  function nextPosition() {
    const positions = (series?.books ?? []).map((book) => book.series_position ?? 0);
    return Math.floor(Math.max(0, ...positions)) + 1;
  }

  function startEdit() {
    if (!series) return;
    setEName(series.name);
    setEAuthor(series.author ?? "");
    setETotal(series.total_books == null ? "" : String(series.total_books));
    setEFinished(series.marked_finished);
    setEStart(series.started_on ?? "");
    setEEnd(series.finished_on ?? "");
    setError("");
    setMessage("");
    setEditing(true);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const count = eTotal.trim() === "" ? null : Number(eTotal);

    if (!eName.trim()) {
      setError("Please enter a name.");
      return;
    }

    if (count !== null && (!Number.isInteger(count) || count < 1 || count > 500)) {
      setError("The number of books must be a whole number between 1 and 500.");
      return;
    }

    if (eStart && eEnd && eEnd < eStart) {
      setError("The finish date can't be before the start date.");
      return;
    }

    const ok = await act(
      () =>
        supabase
          .from("book_series")
          .update({
            name: eName.trim().slice(0, 150),
            author: eAuthor.trim().slice(0, 200) || null,
            total_books: count,
            marked_finished: eFinished,
            started_on: eStart || null,
            finished_on: eEnd || null,
          })
          .eq("id", seriesId)
          .eq("owner_id", userId),
      "Series updated."
    );

    if (ok) setEditing(false);
  }

  async function markFinished() {
    await act(
      () =>
        supabase
          .from("book_series")
          .update({ marked_finished: true })
          .eq("id", seriesId)
          .eq("owner_id", userId),
      "Marked as finished."
    );
  }

  async function savePosition(bookId: string, current: number | null, text: string) {
    const clean = text.trim().replace(",", ".");
    const value = clean === "" ? null : Number(clean);

    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 9999)) {
      setError("The position must be a number, for example 1 or 2.5.");
      return;
    }

    if (value === current) return;

    await act(
      () =>
        supabase
          .from("books")
          .update({ series_position: value })
          .eq("id", bookId)
          .eq("owner_id", userId),
      "Order updated."
    );
  }

  async function removeBook(bookId: string, title: string) {
    if (!window.confirm(`Remove "${title}" from this series? It stays in your library.`)) {
      return;
    }

    await act(
      () =>
        supabase
          .from("books")
          .update({ series_id: null, series_position: null })
          .eq("id", bookId)
          .eq("owner_id", userId),
      "Removed from the series."
    );
  }

  async function addExisting() {
    if (!pickId) return;

    const ok = await act(
      () =>
        supabase
          .from("books")
          .update({ series_id: seriesId, series_position: nextPosition() })
          .eq("id", pickId)
          .eq("owner_id", userId),
      "Book added to the series."
    );

    if (ok) setPickId("");
  }

  async function addFromLookup(result: OLResult) {
    if (busy) return;

    setBusy(true);
    setError("");
    setMessage("");

    const { data: mine, error: mineError } = await supabase
      .from("books")
      .select("id, title, author, series_id")
      .eq("owner_id", userId);

    if (mineError) {
      setBusy(false);
      setError(mineError.message);
      return;
    }

    const key = normalizeKey(result.title);
    const authorKey = normalizeKey(result.author ?? "");

    const match = (mine ?? []).find(
      (book) =>
        normalizeKey(book.title as string) === key &&
        (!authorKey || normalizeKey(book.author as string) === authorKey)
    );

    if (match?.series_id === seriesId) {
      setBusy(false);
      setMessage("That book is already in this series.");
      return;
    }

    if (match?.series_id) {
      setBusy(false);
      setError("That book is already in another series.");
      return;
    }

    const result2 = match
      ? await supabase
          .from("books")
          .update({ series_id: seriesId, series_position: nextPosition() })
          .eq("id", match.id)
          .eq("owner_id", userId)
      : await supabase.from("books").insert({
          owner_id: userId,
          title: result.title.slice(0, 300),
          author: (result.author || "Unknown author").slice(0, 300),
          status: "Want to read",
          rating: 0,
          cover_id: result.cover_id,
          series_id: seriesId,
          series_position: nextPosition(),
        });

    if (result2.error) {
      setBusy(false);
      setError(result2.error.message);
      return;
    }

    setMessage(
      match
        ? `"${match.title as string}" was already in your library and is now in the series.`
        : `"${result.title}" was added to your library and the series.`
    );
    await load();
    setCelebKey((current) => current + 1);
    setBusy(false);
  }

  async function sendBoost() {
    if (!boostFriend) {
      setError("Please choose a friend.");
      return;
    }

    const friend = friends.find((item) => item.id === boostFriend);

    const ok = await act(
      () =>
        supabase.rpc("boost_series", {
          p_series_id: seriesId,
          p_friend_id: boostFriend,
          p_note: note.trim() || null,
        }),
      `Boosted to ${friend?.username ?? "your friend"}! They'll see it on their homepage.`
    );

        if (ok) {
      const { error: messageError } = await supabase.rpc("recommend_series_message", {
        p_series_id: seriesId,
        p_friend_id: boostFriend,
        p_note: note.trim() || null,
      });

      if (messageError) console.error("Couldn't add the series to the chat:", messageError.message);

      setNote("");
      setBoostFriend("");
    }
  }

  async function changeState(next: ShelfState) {
    if (!series || busy) return;

    const texts: Record<ShelfState, string> = {
      active: "Welcome back to this series.",
      paused: "Series paused. It's waiting in the Paused group.",
      dnf: "Series moved to DNF.",
    };

    let moveBooks = false;

        if (next === "dnf") {
      if (
        !window.confirm(
          `Mark "${series.name}" as DNF? Your books stay in your library, and you can undo this later.`
        )
      ) {
        return;
      }

      moveBooks =
        series.books.some((book) => book.status === "Reading") &&
        window.confirm(
          `Also set the books you're currently reading from this series to "Stopped reading"?`
        );
    }

    const ok = await act(
      () =>
        supabase
          .from("book_series")
          .update({ shelf_state: next })
          .eq("id", seriesId)
          .eq("owner_id", userId),
      texts[next]
    );

    if (ok && moveBooks) {
      const { error: moveError } = await supabase
        .from("books")
        .update({ status: "Stopped reading" })
        .eq("series_id", seriesId)
        .eq("owner_id", userId)
        .eq("status", "Reading");

      if (moveError) setError(moveError.message);
      await load();
    }
  }

  async function removeSeries() {
    if (
      !window.confirm(
        "Delete this series? The books stay in your library, they just aren't grouped anymore."
      )
    ) {
      return;
    }

    const { error: deleteError } = await supabase
      .from("book_series")
      .delete()
      .eq("id", seriesId)
      .eq("owner_id", userId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    router.push("/series");
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">Loading series...</main>
    );
  }

  if (!series) {
    return (
      <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
        <p role="alert">{error || "Series unavailable."}</p>
        <Link href="/series" className="mt-4 inline-block underline">
          Back to my series
        </Link>
      </main>
    );
  }

  const percent =
    series.goal > 0 ? Math.min(100, Math.round((series.readCount / series.goal) * 100)) : 0;

  const choices = unassigned.filter((book) =>
    `${book.title} ${book.author}`.toLowerCase().includes(filter.trim().toLowerCase())
  );

  const lengthDays =
    series.startDate && series.finishDate
      ? daysBetween(series.startDate, series.finishDate) + 1
      : null;

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-6 py-10 text-[#453B32]">
      <Confetti active={celebrate} onDone={() => setCelebrate(false)} />

      <div className="mx-auto max-w-3xl">
        <Link
          href="/series"
          className="text-sm text-[#806b55] transition hover:text-[#4b3828]"
        >
          ← Back to my series
        </Link>

        <header className="mb-6 mt-6">
          <p className="mb-2 text-sm uppercase tracking-[0.2em] text-[#9B866A]">
            {STATUS_LABEL[series.status]}
          </p>
          <h1 className="font-serif text-4xl">{series.name}</h1>
          {series.author && <p className="mt-2 text-[#75634D]">by {series.author}</p>}
          {!editing && (
            <button type="button" onClick={startEdit} className="mt-3 text-sm underline">
              Edit series
            </button>
          )}
        </header>

        <SeriesCelebration refreshKey={celebKey} />

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mb-4 text-sm text-green-800">
            {message}
          </p>
        )}

        {editing && (
          <form
            onSubmit={saveEdit}
            className="mb-6 space-y-4 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6"
          >
            <h2 className="font-serif text-2xl">Edit series</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Name
                <input
                  value={eName}
                  onChange={(event) => setEName(event.target.value)}
                  maxLength={150}
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                />
              </label>
              <label className="block text-sm font-medium">
                Author
                <input
                  value={eAuthor}
                  onChange={(event) => setEAuthor(event.target.value)}
                  maxLength={200}
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                />
              </label>
              <label className="block text-sm font-medium">
                Number of books in the series
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={eTotal}
                  onChange={(event) => setETotal(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Started (optional)
                <input
                  type="date"
                  value={eStart}
                  onChange={(event) => setEStart(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal"
                />
              </label>
              <label className="block text-sm font-medium">
                Finished (optional)
                <input
                  type="date"
                  value={eEnd}
                  min={eStart || undefined}
                  onChange={(event) => setEEnd(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal"
                />
              </label>
            </div>
            <p className="text-xs text-[#8C7D6A]">
              Leave the dates empty to use the reading dates of your books
              automatically.
            </p>

            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={eFinished}
                onChange={(event) => setEFinished(event.target.checked)}
                className="mt-1 accent-[#65795A]"
              />
              <span>
                <span className="font-medium">I consider this series finished</span>
                <span className="block text-[#786956]">
                  Useful when you don&apos;t know the number of books, or you
                  stopped on purpose.
                </span>
              </span>
            </label>

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save changes"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {series.status === "finished" && (
          <section className="mb-6 rounded-2xl border border-[#CFDCC4] bg-[#F0F6EA] p-6 text-center">
            <p className="text-4xl">🎉</p>
            <h2 className="mt-2 font-serif text-2xl">Series finished!</h2>
            <p className="mt-2 text-[#556B4A]">
              {series.startDate && series.finishDate
                ? `You read all of ${series.name} from ${formatDate(series.startDate)} to ${formatDate(series.finishDate)}${lengthDays ? `, in ${lengthDays} ${lengthDays === 1 ? "day" : "days"}` : ""}.`
                : `You finished ${series.name}. Well done!`}
            </p>
            <button
              type="button"
              onClick={() => setCelebrate(true)}
              className="mt-4 rounded-full border border-[#B9CBAB] px-5 py-2 text-sm hover:bg-white"
            >
              Celebrate again
            </button>
          </section>
        )}

        <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
          <h2 className="font-serif text-2xl">Progress</h2>
          <div className="mt-4">
            <div className="flex justify-between text-sm">
              <span>
                {series.readCount} of {series.goal || 0} books read
              </span>
              <span className="text-[#8C7D6A]">{percent}%</span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-[#E8DDCC]">
              <div className="h-full rounded-full bg-[#8A9A78]" style={{ width: `${percent}%` }} />
            </div>
          </div>

          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[#8C7D6A]">Started</dt>
              <dd className="font-medium">
                {series.startDate ? formatDate(series.startDate) : "Not yet"}
              </dd>
            </div>
            <div>
              <dt className="text-[#8C7D6A]">Finished</dt>
              <dd className="font-medium">
                {series.finishDate
                  ? formatDate(series.finishDate)
                  : series.status === "finished"
                    ? "No date yet"
                    : "Not yet"}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-[#8C7D6A]">
            Dates come from the reading dates of the books, unless you set your
            own in Edit series.
          </p>

          {series.total_books == null && 
            ["reading", "caught-up", "to-read"].includes(series.status) && (
            <div className="mt-4 rounded-xl bg-[#FFF8E6] p-3 text-sm text-[#7A5B1E]">
              I don&apos;t know how many books this series has. Set it in Edit
              series, or if you&apos;re done with it:{" "}
              <button
                type="button"
                onClick={() => void markFinished()}
                disabled={busy}
                className="underline disabled:opacity-50"
              >
                mark it as finished
              </button>
              .
            </div>
          )}
        </section>

                <section className="mt-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
          <h2 className="font-serif text-2xl">Series status</h2>
          <p className="mt-2 text-sm text-[#786956]">
            Right now: <strong>{STATUS_LABEL[series.status]}</strong>
            {series.status === "caught-up" &&
              ". You've read everything in your library. Add new books as they come out."}
          </p>

          <div className="mt-4 flex flex-wrap gap-3">
            {series.shelf_state === "active" ? (
              <>
                <button
                  type="button"
                  onClick={() => void changeState("paused")}
                  disabled={busy}
                  className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm hover:bg-[#EEE6D9] disabled:opacity-50"
                >
                  Pause series
                </button>
                <button
                  type="button"
                  onClick={() => void changeState("dnf")}
                  disabled={busy}
                  className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm hover:bg-[#EEE6D9] disabled:opacity-50"
                >
                  DNF this series
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void changeState("active")}
                disabled={busy}
                className="rounded-full bg-[#65795A] px-5 py-3 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
              >
                {series.shelf_state === "paused"
                  ? "Pick it up again"
                  : "Move it back to my series"}
              </button>
            )}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
          <h2 className="font-serif text-2xl">Books ({series.books.length})</h2>

          {series.books.length === 0 ? (
            <p className="mt-3 text-sm italic text-[#786956]">
              No books yet. Add some below.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {series.books.map((book) => (
                <li
                  key={book.id}
                  className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-3"
                >
                  <label className="text-xs text-[#8C7D6A]">
                    #
                    <input
                      key={`${book.id}-${book.series_position}`}
                      defaultValue={book.series_position ?? ""}
                      onBlur={(event) =>
                        void savePosition(book.id, book.series_position, event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          event.currentTarget.blur();
                        }
                      }}
                      inputMode="decimal"
                      aria-label={`Position of ${book.title}`}
                      className="ml-1 w-12 rounded-lg border border-[#DCCFBD] bg-white px-2 py-1 text-sm"
                    />
                  </label>

                  <BookThumb
                    title={book.title}
                    src={coverSrc(book)}
                    className="h-16 w-11 shrink-0 rounded"
                  />

                  <div className="min-w-0 flex-1">
                    <Link href={`/books/${book.id}`} className="font-medium hover:underline">
                      {book.title}
                    </Link>
                    <p className="text-xs text-[#8C7D6A]">
                      {book.author} · {book.status}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void removeBook(book.id, book.title)}
                    disabled={busy}
                    className="text-xs text-red-700 underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 border-t border-[#EEE2D1] pt-5">
            <h3 className="font-serif text-lg">Add a book from my library</h3>
            <div className="mt-3 space-y-2">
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
                  {choices.slice(0, 200).map((book) => (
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
              {choices.length > 200 && (
                <p className="text-xs text-[#8C7D6A]">
                  Showing the first 200. Type to narrow the list.
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 border-t border-[#EEE2D1] pt-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-serif text-lg">Look up more books</h3>
              <button
                type="button"
                onClick={() => setShowLookup((current) => !current)}
                className="text-sm underline"
              >
                {showLookup ? "Hide" : "Search"}
              </button>
            </div>

            {showLookup && (
              <div className="mt-3">
                <p className="mb-3 text-xs text-[#8C7D6A]">
                  New books are added to your library as &quot;Want to read&quot;
                  and numbered after the last book. Fix the numbers above if
                  needed.
                </p>
                <OpenLibrarySearch
                  initialQuery={series.name}
                  actionLabel="Add"
                  onPick={addFromLookup}
                  busy={busy}
                />
              </div>
            )}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
          <h2 className="font-serif text-2xl">Boost to a friend</h2>

          {friends.length === 0 ? (
            <p className="mt-3 text-sm italic text-[#786956]">
              Add friends on the Friends page to boost them a series.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              <select
                value={boostFriend}
                onChange={(event) => setBoostFriend(event.target.value)}
                className="w-full rounded-xl border border-[#DCCFBD] bg-white px-4 py-3 text-sm"
              >
                <option value="">Choose a friend...</option>
                {friends.map((friend) => (
                  <option key={friend.id} value={friend.id}>
                    {friend.username}
                  </option>
                ))}
              </select>

              <label className="block text-sm">
                A little note (optional)
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={300}
                  rows={3}
                  placeholder="You have to read this, the second book wrecked me..."
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] bg-white px-4 py-3 text-sm"
                />
                <span className="text-xs text-[#8C7D6A]">{note.length}/300</span>
              </label>

              <button
                type="button"
                onClick={() => void sendBoost()}
                disabled={busy || !boostFriend}
                className="rounded-full bg-[#65795A] px-5 py-3 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
              >
                Send boost
              </button>
              <p className="text-xs text-[#8C7D6A]">
                They see the series name, author, book titles, covers and your
                note. Never your ratings or reading notes. Boosting the same
                series again replaces the earlier boost.
              </p>
            </div>
          )}
        </section>

        <section className="mt-8">
          <button
            type="button"
            onClick={() => void removeSeries()}
            className="rounded-full border border-red-200 px-5 py-3 text-sm text-red-700 hover:bg-red-50"
          >
            Delete series
          </button>
        </section>
      </div>
    </main>
  );
}

export default function SeriesDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">Loading series...</main>
      }
    >
      <SeriesDetailContent />
    </Suspense>
  );
}