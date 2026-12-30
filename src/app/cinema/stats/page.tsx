"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { TITLE_FIELDS, posterSrc, type Title } from "@/lib/cinema";
import { todayKey } from "@/lib/library";

const COLORS = ["#E8B86A", "#C98F9D", "#899B78", "#9AACC0", "#B7A6C9", "#D18F69", "#91B7A8", "#D7B46A"];

function minutesOf(t: Title) {
  if (t.media_type === "movie") return t.runtime_minutes ?? 0;
  const episodes = (t.season_episodes ?? []).reduce((sum, n) => sum + n, 0);
  return t.runtime_minutes && episodes ? t.runtime_minutes * episodes : 0;
}

function seenYear(t: Title) {
  const d = t.media_type === "movie" ? t.watched_on : t.finished_on;
  return d ? Number(d.slice(0, 4)) : null;
}

function hm(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${String(Math.round(minutes % 60)).padStart(2, "0")}m`;
}

function genreCounts(list: Title[]) {
  const map = new Map<string, number>();
  list.forEach((t) => t.genres.forEach((g) => map.set(g, (map.get(g) ?? 0) + 1)));
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function Bars({ data }: { data: [string, number][] }) {
  const max = Math.max(1, ...data.map(([, n]) => n));

  if (data.length === 0) {
    return <p className="mt-3 text-sm italic opacity-70">No genres saved yet. Use &quot;Fill in missing details&quot; below.</p>;
  }

  return (
    <ul className="mt-4 space-y-3">
      {data.map(([name, count], index) => (
        <li key={name}>
          <div className="flex justify-between text-sm">
            <span>{name}</span>
            <span className="opacity-70">{count}</span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full"
              style={{ width: `${(count / max) * 100}%`, backgroundColor: COLORS[index % COLORS.length] }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function StatsContent() {
  const router = useRouter();
  const [titles, setTitles] = useState<Title[]>([]);
  const [year, setYear] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [filling, setFilling] = useState(false);
  const [progress, setProgress] = useState("");
  const [fillResult, setFillResult] = useState("");
  const stopRef = useRef(false);

  useEffect(() => {
    setYear(Number(todayKey().slice(0, 4)));
  }, []);

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data, error: loadError } = await supabase.from("cinema_titles").select(TITLE_FIELDS);

    if (loadError) setError("Couldn't load your stats: " + loadError.message);
    else setTitles((data ?? []) as Title[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const seen = useMemo(() => titles.filter((t) => t.status === "seen"), [titles]);

  const years = useMemo(() => {
    const set = new Set<number>();
    seen.forEach((t) => {
      const y = seenYear(t);
      if (y) set.add(y);
    });
    if (year) set.add(year);
    return [...set].sort((a, b) => b - a);
  }, [seen, titles, year]);

  const inYear = useMemo(() => seen.filter((t) => seenYear(t) === year), [seen, year]);
  const films = inYear.filter((t) => t.media_type === "movie").length;
  const series = inYear.filter((t) => t.media_type === "tv").length;
  const yearMinutes = inYear.reduce((sum, t) => sum + minutesOf(t), 0);
  const favorites = titles.filter(
    (t) => t.favorite && seenYear(t) === year
  );

  const allMinutes = seen.reduce((sum, t) => sum + minutesOf(t), 0);
  const missingLength = seen.filter((t) => minutesOf(t) === 0).length;
  const undated = seen.filter((t) => seenYear(t) === null).length;

  const totalSeconds = allMinutes * 60;
  const Y = 365 * 86400;
  const M = 30 * 86400;
  const years_ = Math.floor(totalSeconds / Y);
  let rest = totalSeconds % Y;
  const months_ = Math.floor(rest / M);
  rest %= M;
  const days_ = Math.floor(rest / 86400);
  rest %= 86400;
  const hours_ = Math.floor(rest / 3600);
  rest %= 3600;
  const minutes_ = Math.floor(rest / 60);
  const seconds_ = rest % 60;

    const gaps = useMemo(
    () =>
      titles
        .filter((t) => t.status === "seen" && (t.rating ?? 0) > 0 && t.tmdb_rating != null)
        .map((t) => {
          const mine = t.rating as number;
          const online = Math.round(((t.tmdb_rating as number) / 2) * 100) / 100;
          return { t, mine, online, gap: Math.abs(mine - online) };
        })
        .sort((a, b) => b.gap - a.gap)
        .slice(0, 10),
    [titles]
  );
  const missingOnline = seen.filter((t) => t.tmdb_id && t.tmdb_rating == null).length;

  async function fillMissing() {
    const todo = titles.filter((t) => t.tmdb_id && (t.genres.length === 0 || !t.runtime_minutes || t.tmdb_rating == null));
    if (todo.length === 0) {
      setFillResult("Everything already has its details.");
      return;
    }

    stopRef.current = false;
    setFilling(true);
    setFillResult("");

    const {
      data: { session },
    } = await supabase.auth.getSession();

    let done = 0;

    for (const t of todo) {
      if (stopRef.current) break;
      setProgress(`Looking up ${done + 1} of ${todo.length}...`);

      try {
        const response = await fetch(`/api/cinema/details?type=${t.media_type}&id=${t.tmdb_id}`, {
          headers: { Authorization: `Bearer ${session?.access_token ?? ""}` },
        });

        if (response.ok) {
          const d: {
            genres?: string[];
            runtime?: number | null;
            season_episodes?: number[] | null;
            director?: string | null;
            vote?: number | null;
          } = await response.json();

          const patch: Record<string, unknown> = {};
          if (t.genres.length === 0 && d.genres?.length) patch.genres = d.genres;
          if (!t.runtime_minutes && d.runtime) patch.runtime_minutes = d.runtime;
          if (!t.season_episodes && d.season_episodes) patch.season_episodes = d.season_episodes;
          if (!t.director && d.director) patch.director = d.director;
                 if (t.tmdb_rating == null && d.vote != null) patch.tmdb_rating = d.vote;

          if (Object.keys(patch).length > 0) {
            await supabase.from("cinema_titles").update(patch).eq("id", t.id);
          }
        }
      } catch {
        // Skip this one and carry on
      }

      done++;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    setFilling(false);
    setProgress("");
    setFillResult(`Checked ${done} of ${todo.length} titles.`);
    await load();
  }

  const card = "rounded-2xl border border-white/10 bg-white/5 p-6";

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-6 mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">The Reading Nook Cinema</p>
            <h1 className="font-serif text-4xl">Box office</h1>
            <p className="mt-1 text-sm opacity-80">Your cinema year in numbers.</p>
          </div>
          <select
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            aria-label="Choose year"
            className="rounded-xl border border-white/20 bg-[#2A1E24] px-4 py-2"
          >
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        {loading || !year ? (
          <p>Counting the tickets...</p>
        ) : (
          <div className="space-y-6">
            <section className={card}>
              <h2 className="font-serif text-2xl">{year} overview</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Films", String(films)],
                  ["Series", String(series)],
                  ["Total", String(films + series)],
                  ["Time watched", yearMinutes ? hm(yearMinutes) : "-"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-white/5 p-4">
                    <p className="text-xs uppercase tracking-wider opacity-60">{label}</p>
                    <p className="mt-1 font-serif text-2xl">{value}</p>
                  </div>
                ))}
              </div>

              <h3 className="mt-6 font-serif text-xl">Genres in {year}</h3>
              <Bars data={genreCounts(inYear)} />

              <h3 className="mt-6 font-serif text-xl">Favourites of {year}</h3>
              {favorites.length === 0 ? (
                <p className="mt-2 text-sm italic opacity-70">No starred films or series watched or finished this year.</p>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-3">
                  {favorites.map((t) => (
                    <li key={t.id} className="w-20 sm:w-24">
                      <Link href={`/cinema/title/${t.id}`} title={t.title}>
                        <BookThumb title={t.title} src={posterSrc(t, "w185")} className="aspect-[2/3] w-full rounded-md shadow-lg" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs opacity-60">
                Based on the watched date for films and finished date for series. Only currently starred titles are included.</p>
            </section>

            <section className={card}>
              <h2 className="font-serif text-2xl">All-time genres</h2>
              <p className="mt-1 text-sm opacity-70">Everything with the status Seen ({seen.length} titles).</p>
              <Bars data={genreCounts(seen)} />
            </section>

            <section className={card}>
              <h2 className="font-serif text-2xl">Time tracker</h2>
              <p className="mt-2 text-sm opacity-70">Total time you&apos;ve watched, ever:</p>
              <p className="font-serif text-4xl">{allMinutes ? hm(allMinutes) : "-"}</p>
              <p className="text-xs opacity-60">{allMinutes.toLocaleString()} minutes</p>

              <p className="mt-5 text-sm opacity-70">Or, in a more fun way:</p>
              <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-6">
                {[
                  ["years", years_],
                  ["months", months_],
                  ["days", days_],
                  ["hours", hours_],
                  ["minutes", minutes_],
                  ["seconds", seconds_],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-white/5 p-3 text-center">
                    <p className="font-serif text-2xl">{value}</p>
                    <p className="text-xs uppercase tracking-wider opacity-60">{label}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs opacity-60">A year counts as 365 days and a month as 30 days.</p>
              {missingLength > 0 && (
                <p className="mt-1 text-xs text-[#E8B86A]">
                  {missingLength} seen {missingLength === 1 ? "title has" : "titles have"} no length yet, so{" "}
                  {missingLength === 1 ? "it isn't" : "they aren't"} counted.
                </p>
              )}
              {undated > 0 && (
                <p className="mt-1 text-xs text-[#E8B86A]">
                  {undated} seen {undated === 1 ? "title has" : "titles have"} no watched or finished date, so{" "}
                  {undated === 1 ? "it only shows" : "they only show"} in the all-time numbers.
                </p>
              )}
            </section>

                     <section className={card}>
           <h2 className="font-serif text-2xl">Rating gap</h2>
           <p className="mt-1 text-sm opacity-70">
             Where your rating differs most from the TMDB community score (shown out of 5). Top 10.
           </p>

           {gaps.length === 0 ? (
             <p className="mt-3 text-sm italic opacity-70">
               Rate some seen titles and use &quot;Fill in missing details&quot; below.
             </p>
           ) : (
             <ul className="mt-4 space-y-3">
               {gaps.map(({ t, mine, online, gap }) => (
                 <li key={t.id} className="flex items-center gap-3 rounded-xl bg-white/5 p-2">
                   <Link href={`/cinema/title/${t.id}`}>
                     <BookThumb title={t.title} src={posterSrc(t, "w185")} className="h-16 w-11 shrink-0 rounded" />
                   </Link>
                   <div className="min-w-0 flex-1 text-sm">
                     <p className="truncate font-medium">{t.title}</p>
                     <p className="text-xs opacity-70">
                       You ★ {mine} · online ★ {online} · {mine > online ? "you liked it more" : "you liked it less"}
                     </p>
                   </div>
                   <span className="font-serif text-xl text-[#E8B86A]">{gap.toFixed(1)}</span>
                 </li>
               ))}
             </ul>
           )}
           {missingOnline > 0 && (
             <p className="mt-2 text-xs text-[#E8B86A]">
               {missingOnline} seen {missingOnline === 1 ? "title has" : "titles have"} no online score yet.
             </p>
           )}
         </section>

            <section className={card}>
              <h2 className="font-serif text-2xl">Fill in missing details</h2>
              <p className="mt-2 text-sm opacity-70">
                Looks up genres and lengths on TMDB for titles that don&apos;t have them. Titles added manually
                are skipped.
              </p>
              <div className="mt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => void fillMissing()}
                  disabled={filling}
                  className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50"
                >
                  {filling ? progress : "Fill in missing details"}
                </button>
                {filling && (
                  <button
                    type="button"
                    onClick={() => {
                      stopRef.current = true;
                    }}
                    className="rounded-full border border-white/20 px-5 py-2 text-sm"
                  >
                    Stop
                  </button>
                )}
              </div>
              {fillResult && <p role="status" className="mt-2 text-sm text-green-300">{fillResult}</p>}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

export default function CinemaStatsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <StatsContent />
    </Suspense>
  );
}