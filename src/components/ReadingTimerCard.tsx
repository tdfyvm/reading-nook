"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { clock, formatDuration } from "@/lib/sessions";
import type { ReadingTimer } from "@/lib/useReadingTimer";

export type ReadingBook = {
  id: string;
  title: string;
  author: string;
  current_page: number;
  total_pages: number | null;
};

const inputClass =
  "w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm outline-none focus:border-[#8B6F47]";

export default function ReadingTimerCard({
  timer,
  books,
  onClose,
  onSaved,
}: {
  timer: ReadingTimer;
  books: ReadingBook[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [startPage, setStartPage] = useState("");
  const [endPage, setEndPage] = useState("");
  const [updateProgress, setUpdateProgress] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const book = books.find((item) => item.id === timer.bookId) ?? null;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function handleStop() {
    timer.stop();
    setStartPage(book ? String(book.current_page) : "");
    setEndPage("");
    setError("");
  }

  async function save() {
    if (busy || !timer.startedAt || !timer.endedAt) return;

    const hasStart = startPage.trim() !== "";
    const hasEnd = endPage.trim() !== "";

    if (hasStart !== hasEnd) {
      setError("Please fill in both pages, or leave both empty.");
      return;
    }

    let s: number | null = null;
    let e: number | null = null;

    if (hasStart && hasEnd) {
      s = Number(startPage);
      e = Number(endPage);

      if (!Number.isInteger(s) || !Number.isInteger(e) || s < 0 || e < 0) {
        setError("Pages must be whole numbers.");
        return;
      }
      if (e < s) {
        setError("The page you ended on can't be before the page you started on.");
        return;
      }
      if (book?.total_pages && e > book.total_pages) {
        setError(`This book has ${book.total_pages} pages.`);
        return;
      }
    }

    const seconds = Math.round(timer.elapsedMs / 1000);

    if (seconds > 12 * 3600 && !window.confirm("That session is over 12 hours. Save it anyway?")) {
      return;
    }

    setBusy(true);
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setBusy(false);
      setError("Please log in again.");
      return;
    }

    const { error: insertError } = await supabase.from("reading_sessions").insert({
      owner_id: user.id,
      book_id: book?.id ?? null,
      started_at: timer.startedAt,
      ended_at: timer.endedAt,
      duration_seconds: seconds,
      start_page: s,
      end_page: e,
    });

    if (insertError) {
      setBusy(false);
      setError(insertError.message);
      return;
    }

    if (updateProgress && book && e !== null && e > book.current_page) {
      await supabase
        .from("books")
        .update({ current_page: e })
        .eq("id", book.id)
        .eq("owner_id", user.id);
    }

    setBusy(false);
    timer.reset();
    onSaved();
    onClose();
  }

  function discard() {
    if (window.confirm("Discard this session without saving it?")) {
      timer.reset();
    }
  }

  const running = timer.status === "running";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Reading timer"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-2xl border-2 border-[#8B6B4A] bg-[#FFFDF8] p-6 text-[#453B32] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-serif text-2xl">Reading timer</h2>
          <button type="button" onClick={onClose} className="text-sm underline">
            Close
          </button>
        </div>

        <p
          className={`mt-5 text-center font-mono text-5xl tabular-nums ${
            running ? "text-[#B3402F]" : ""
          }`}
          aria-live="off"
        >
          {clock(timer.elapsedMs)}
        </p>
        <p className="mt-1 text-center text-xs text-[#8C7D6A]">
          {timer.status === "idle" && "Ready when you are."}
          {running && "Reading... the library is dimmed."}
          {timer.status === "paused" && "Paused."}
          {timer.status === "stopped" && "Session finished."}
        </p>

        {timer.status !== "stopped" && (
          <>
            <label className="mt-5 block text-sm">
              Book (optional)
              <select
                value={timer.bookId}
                onChange={(event) => timer.setBookId(event.target.value)}
                className={`mt-1 ${inputClass}`}
              >
                <option value="">No book</option>
                {books.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} — {item.author}
                  </option>
                ))}
              </select>
            </label>
            {books.length === 0 && (
              <p className="mt-1 text-xs text-[#8C7D6A]">
                Only books with the status Reading or Rereading are listed.
              </p>
            )}

            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {timer.status === "idle" && (
                <button
                  type="button"
                  onClick={timer.start}
                  className="rounded-full bg-[#65795A] px-6 py-3 text-sm text-white hover:bg-[#536849]"
                >
                  ▶ Start
                </button>
              )}
              {running && (
                <button
                  type="button"
                  onClick={timer.pause}
                  className="rounded-full border border-[#D8CCBA] px-6 py-3 text-sm hover:bg-[#EEE6D9]"
                >
                  ⏸ Pause
                </button>
              )}
              {timer.status === "paused" && (
                <button
                  type="button"
                  onClick={timer.resume}
                  className="rounded-full bg-[#65795A] px-6 py-3 text-sm text-white hover:bg-[#536849]"
                >
                  ▶ Resume
                </button>
              )}
              {(running || timer.status === "paused") && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="rounded-full bg-[#B3402F] px-6 py-3 text-sm text-white hover:bg-[#8F3326]"
                >
                  ■ Stop
                </button>
              )}
            </div>
          </>
        )}

        {timer.status === "stopped" && (
          <div className="mt-5 space-y-3">
            <p className="text-sm">
              You read for <strong>{formatDuration(timer.elapsedMs / 1000)}</strong>
              {book && (
                <>
                  {" "}
                  in <strong>{book.title}</strong>
                </>
              )}
              . How many pages?
            </p>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">
                Starting page
                <input
                  type="number"
                  min="0"
                  value={startPage}
                  onChange={(event) => setStartPage(event.target.value)}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
              <label className="block text-sm">
                Page I ended on
                <input
                  type="number"
                  min="0"
                  value={endPage}
                  onChange={(event) => setEndPage(event.target.value)}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
            </div>

            {book && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={updateProgress}
                  onChange={(event) => setUpdateProgress(event.target.checked)}
                  className="accent-[#65795A]"
                />
                Update my progress on this book
              </label>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void save()}
                disabled={busy}
                className="rounded-full bg-[#65795A] px-5 py-2 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save session"}
              </button>
              <button type="button" onClick={discard} className="text-sm underline">
                Discard
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}