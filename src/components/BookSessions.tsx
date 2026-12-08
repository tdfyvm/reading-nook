"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  SESSION_FIELDS,
  dayLabel,
  formatDuration,
  pagesRead,
  timeLabel,
  type Session,
} from "@/lib/sessions";

export default function BookSessions({ bookId }: { bookId: string }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data } = await supabase
        .from("reading_sessions")
        .select(SESSION_FIELDS)
        .eq("book_id", bookId)
        .order("started_at", { ascending: false });

      if (cancelled) return;
      setSessions((data ?? []) as Session[]);
      setLoaded(true);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [bookId]);

  if (!loaded) return null;

  const seconds = sessions.reduce((sum, s) => sum + s.duration_seconds, 0);
  const pages = sessions.reduce((sum, s) => sum + (pagesRead(s) ?? 0), 0);

  return (
    <section className="mt-8 rounded-2xl border border-[#E5D8C5] bg-[#fffdf8] p-6">
      <h2 className="font-serif text-xl">⏱ Reading sessions</h2>

      {sessions.length === 0 ? (
        <p className="mt-2 text-sm text-[#806b55]">
          No sessions yet. Link this book to a timer session in the Library.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-[#806b55]">
            {sessions.length} {sessions.length === 1 ? "session" : "sessions"} ·{" "}
            {formatDuration(seconds)} in total
            {pages > 0 && ` · ${pages} pages`}
          </p>
          <ul className="mt-3 divide-y divide-[#EEE2D1]">
            {sessions.map((session) => {
              const read = pagesRead(session);

              return (
                <li key={session.id} className="py-2 text-sm">
                  <span className="font-medium">{dayLabel(session.started_at)}</span>
                  <span className="text-[#806b55]">
                    {" "}
                    · {timeLabel(session.started_at)} → {timeLabel(session.ended_at)} ·{" "}
                    {formatDuration(session.duration_seconds)}
                    {read !== null &&
                      ` · pages ${session.start_page}-${session.end_page} (${read})`}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}