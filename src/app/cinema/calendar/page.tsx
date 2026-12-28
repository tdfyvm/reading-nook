"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { TITLE_FIELDS, posterSrc, type Title } from "@/lib/cinema";
import { todayKey } from "@/lib/library";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Entry = { t: Title; colored: boolean };

function eachDay(start: string, end: string, cap = 400) {
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const out: string[] = [];
  let time = Date.UTC(sy, sm - 1, sd);
  const last = Date.UTC(ey, em - 1, ed);
  while (time <= last && out.length < cap) {
    out.push(new Date(time).toISOString().slice(0, 10));
    time += 86400000;
  }
  return out;
}

function key(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function CalendarContent() {
  const router = useRouter();
  const [titles, setTitles] = useState<Title[]>([]);
  const [today, setToday] = useState("");
  const [year, setYear] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = todayKey();
    setToday(t);
    setYear(Number(t.slice(0, 4)));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error: loadError } = await supabase.from("cinema_titles").select(TITLE_FIELDS);

      if (cancelled) return;
      if (loadError) setError("Couldn't load your calendar: " + loadError.message);
      else setTitles((data ?? []) as Title[]);
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const byDate = useMemo(() => {
    const map = new Map<string, Entry[]>();

    function put(date: string, entry: Entry) {
      const list = map.get(date) ?? [];
      const existing = list.find((item) => item.t.id === entry.t.id);
      if (existing) existing.colored = existing.colored || entry.colored;
      else list.push(entry);
      map.set(date, list);
    }

    for (const t of titles) {
      if (t.media_type === "movie") {
        if (t.watched_on) put(t.watched_on, { t, colored: true });
        continue;
      }

      const end = t.finished_on ?? (t.status === "watching" ? today : null);

      if (t.started_on && end && end >= t.started_on) {
        eachDay(t.started_on, end).forEach((day) => put(day, { t, colored: false }));
      } else if (t.started_on) {
        put(t.started_on, { t, colored: false });
      }

      if (t.finished_on) put(t.finished_on, { t, colored: true });
    }

    return map;
  }, [titles, today]);

  const doneThisYear = titles.filter((t) => {
    const d = t.media_type === "movie" ? t.watched_on : t.finished_on;
    return d?.startsWith(`${year}-`);
  }).length;

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-6 mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">The Reading Nook Cinema</p>
            <h1 className="font-serif text-4xl">Cinema calendar</h1>
            <p className="mt-1 text-sm opacity-80">
              {doneThisYear} finished in {year}. Series are grey on every day between start and finish, and in
              colour on the day you finished.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setYear((y) => y - 1)} className="rounded-full border border-white/20 px-4 py-2 text-sm hover:bg-white/10">←</button>
            <span className="px-2 font-serif text-xl">{year}</span>
            <button type="button" onClick={() => setYear((y) => y + 1)} className="rounded-full border border-white/20 px-4 py-2 text-sm hover:bg-white/10">→</button>
          </div>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        {loading || !year ? (
          <p>Opening the calendar...</p>
        ) : (
          <div className="space-y-12">
            {MONTHS.map((name, month) => {
              const offset = (new Date(year, month, 1).getDay() + 6) % 7;
              const days = new Date(year, month + 1, 0).getDate();
              const cells: (number | null)[] = [
                ...Array.from({ length: offset }, () => null),
                ...Array.from({ length: days }, (_, i) => i + 1),
              ];

              return (
                <section key={name}>
                  <h2 className="mb-3 font-serif text-2xl">{name} {year}</h2>
                  <div className="grid grid-cols-7 gap-1 sm:gap-2">
                    {WEEKDAYS.map((w) => (
                      <div key={w} className="pb-1 text-center text-xs uppercase tracking-wider opacity-60">{w}</div>
                    ))}

                    {cells.map((day, index) => {
                      if (day === null) return <div key={`b-${index}`} />;

                      const date = key(year, month, day);
                      const entries = byDate.get(date) ?? [];

                      return (
                        <div
                          key={date}
                          className={`flex aspect-[3/4] flex-col overflow-hidden rounded-lg border p-1 ${
                            date === today ? "border-[#E8B86A] bg-white/10" : "border-white/10 bg-white/5"
                          }`}
                        >
                          <span className="text-[11px] opacity-70">{day}</span>
                          {entries.length > 0 && (
                            <div
                              className={`mt-1 grid min-h-0 flex-1 gap-1 ${
                                entries.length === 1 ? "grid-cols-1" : "grid-cols-2"
                              }`}
                            >
                              {entries.slice(0, 4).map(({ t, colored }) => (
                                <Link
                                  key={t.id}
                                  href={`/cinema/title/${t.id}`}
                                  title={`${t.title}${colored ? "" : " (watching)"}`}
                                  className="block h-full w-full overflow-hidden rounded"
                                  style={{ filter: colored ? "none" : "grayscale(1) brightness(0.75)" }}
                                >
                                  <BookThumb title={t.title} src={posterSrc(t, "w185")} className="h-full w-full" />
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

export default function CinemaCalendarPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <CalendarContent />
    </Suspense>
  );
}