"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  SESSION_FIELDS,
  bookOf,
  dayLabel,
  formatDuration,
  pagesRead,
  timeLabel,
  type Session,
} from "@/lib/sessions";

export default function SignInSheet({
  onClose,
  refreshKey,
}: {
  onClose: () => void;
  refreshKey: number;
}) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [order, setOrder] = useState<"new" | "old">("new");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("reading_sessions")
      .select(`${SESSION_FIELDS}, books(title, author)`)
      .order("started_at", { ascending: false })
      .limit(1000);

    if (loadError) setError("Couldn't load your sessions: " + loadError.message);
    else setSessions((data ?? []) as unknown as Session[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const stats = useMemo(() => {
    const total = sessions.length;
    const seconds = sessions.reduce((sum, s) => sum + s.duration_seconds, 0);
    const withPages = sessions.filter((s) => pagesRead(s) !== null);
    const pages = withPages.reduce((sum, s) => sum + (pagesRead(s) ?? 0), 0);
    const pageSeconds = withPages.reduce((sum, s) => sum + s.duration_seconds, 0);

    return {
      total,
      average: total > 0 ? seconds / total : 0,
      longest: sessions.reduce((max, s) => Math.max(max, s.duration_seconds), 0),
      pagesPerSession: withPages.length > 0 ? pages / withPages.length : null,
      pagesPerHour: pageSeconds > 0 ? pages / (pageSeconds / 3600) : null,
    };
  }, [sessions]);

  const shown = useMemo(
    () =>
      [...sessions].sort((a, b) =>
        order === "new"
          ? b.started_at.localeCompare(a.started_at)
          : a.started_at.localeCompare(b.started_at)
      ),
    [sessions, order]
  );

  async function remove(session: Session) {
    if (!window.confirm("Delete this session?")) return;

    const { error: deleteError } = await supabase
      .from("reading_sessions")
      .delete()
      .eq("id", session.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setSessions((current) => current.filter((item) => item.id !== session.id));
  }

  const statCards: [string, string][] = [
    ["Total sessions", String(stats.total)],
    ["Average session", stats.total ? formatDuration(stats.average) : "-"],
    ["Longest session", stats.total ? formatDuration(stats.longest) : "-"],
    [
      "Pages per session",
      stats.pagesPerSession !== null ? stats.pagesPerSession.toFixed(1) : "-",
    ],
    ["Pages per hour", stats.pagesPerHour !== null ? stats.pagesPerHour.toFixed(1) : "-"],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sign-in sheet"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-md border border-[#C9B68E] bg-[#FBF3DF] p-6 text-[#453B32] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-serif text-3xl">Sign-in sheet</h2>
          <button type="button" onClick={onClose} className="text-sm underline">
            Close
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {statCards.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-[#E4D2A8] bg-white/60 p-3">
              <p className="text-[10px] uppercase tracking-wider text-[#8C7D6A]">{label}</p>
              <p className="mt-1 font-serif text-xl">{value}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-[#8C7D6A]">
          Page stats only use sessions where you filled in the pages.
        </p>

        <div className="mt-5 flex items-center justify-between gap-3">
          <h3 className="font-serif text-xl">Sessions</h3>
          <label className="text-sm">
            Order{" "}
            <select
              value={order}
              onChange={(event) => setOrder(event.target.value as "new" | "old")}
              className="rounded-lg border border-[#DCCFBD] bg-white px-2 py-1 text-sm"
            >
              <option value="new">Recent to old</option>
              <option value="old">Old to recent</option>
            </select>
          </label>
        </div>

        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <p className="mt-3 text-sm">Loading...</p>
        ) : shown.length === 0 ? (
          <p className="mt-3 text-sm italic text-[#786956]">
            No sessions yet. Use the timer at the front desk.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#E4D2A8]">
            {shown.map((session) => {
              const book = bookOf(session);
              const pages = pagesRead(session);

              return (
                <li key={session.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium">{dayLabel(session.started_at)}</p>
                    <p className="font-serif text-lg">
                      {formatDuration(session.duration_seconds)}
                    </p>
                  </div>
                  <p className="text-xs text-[#786956]">
                    {timeLabel(session.started_at)} → {timeLabel(session.ended_at)}
                    {pages !== null &&
                      ` · pages ${session.start_page}-${session.end_page} (${pages} read)`}
                  </p>
                  {book && session.book_id && (
                    <p className="text-xs">
                      <Link href={`/books/${session.book_id}`} className="underline">
                        {book.title}
                      </Link>{" "}
                      <span className="text-[#8C7D6A]">by {book.author}</span>
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void remove(session)}
                    className="mt-1 text-xs text-red-700 underline"
                  >
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}