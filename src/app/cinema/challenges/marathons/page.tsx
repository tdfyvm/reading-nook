"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import CinemaSearch from "@/components/CinemaSearch";
import { posterSrc, statusDates, type CinemaStatus, type MediaType } from "@/lib/cinema";
import { formatDate } from "@/lib/films";
import { todayKey } from "@/lib/library";

type MTitle = {
  id: string;
  title: string;
  media_type: MediaType;
  release_year: number | null;
  poster_path: string | null;
  poster_url: string | null;
  status: CinemaStatus;
  watched_on: string | null;
  started_on: string | null;
  finished_on: string | null;
};

type Marathon = {
  id: string;
  kind: MediaType;
  film_count: number | null;
  episode_count: number | null;
  season_count: number | null;
  marathon_date: string;
  status: "ongoing" | "completed";
  titles: MTitle[];
};

const TITLE_COLS =
  "id, title, media_type, release_year, poster_path, poster_url, status, watched_on, started_on, finished_on";

const ROLES = [
  "Snack supplier", "Chief blanket officer", "Pillow fluffer", "Remote control wrangler",
  "Head of intermission", "Popcorn quality control", "Lights dimmed by", "Plot twist reactions",
  "Sound of gasping", "Official hot takes", "Tissue distribution",
];
const NAMES = [
  "The Couch", "Grandma's Quilt", "One Very Tired Viewer", "The Last Slice of Pizza",
  "A Sleepy Cat", "Mr. Throw Pillow", "The Snooze Button", "Captain Cushion",
  "The Neighbours (sorry)", "A Cup of Cold Tea", "The Big Bowl of Popcorn",
];

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function shuffle<T>(list: T[]) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildCredits(titles: string[]) {
  const roles = shuffle(ROLES).slice(0, 8);
  const names = shuffle(NAMES);
  return [
    "STARRING",
    ...titles,
    "",
    ...roles.flatMap((role, i) => [role.toUpperCase(), names[i % names.length], ""]),
    "Filmed entirely on a very comfy sofa",
    "",
    "THE END",
  ];
}

function describe(m: Marathon) {
  if (m.kind === "movie") return `${m.film_count ?? m.titles.length} films`;
  return `${m.episode_count ?? "?"} episodes${m.season_count ? ` · ${m.season_count} seasons` : ""}`;
}

function Sofa() {
  return (
    <div className="relative w-full max-w-xs" aria-hidden="true">
      <div className="h-14 rounded-t-[2rem] bg-[#8A4B5A]" />
      <div className="relative -mt-3 flex items-end">
        <span className="h-14 w-7 rounded-2xl bg-[#6E3A47]" />
        <span className="h-10 flex-1 rounded-xl bg-[#A25E70]" />
        <span className="h-10 flex-1 rounded-xl bg-[#A25E70]" />
        <span className="h-14 w-7 rounded-2xl bg-[#6E3A47]" />
      </div>
      <span className="absolute -top-1 left-9 h-11 w-11 -rotate-12 rounded-lg bg-[#F0D9A0]" />
      <span className="absolute top-1 right-10 h-10 w-10 rotate-12 rounded-lg bg-[#9CC5A1]" />
      <span
        className="absolute bottom-3 left-1/2 h-9 w-28 -translate-x-1/2 rotate-2 rounded"
        style={{ backgroundImage: "repeating-linear-gradient(90deg,#7A9E7E 0 12px,#C9DCC4 12px 24px)" }}
      />
      <span className="mx-3 block h-2 bg-[#3A2218]" />
    </div>
  );
}

function MarathonsContent() {
  const router = useRouter();
  const [marathons, setMarathons] = useState<Marathon[]>([]);
  const [vault, setVault] = useState<MTitle[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [kind, setKind] = useState<MediaType>("movie");
  const [count, setCount] = useState("3");
  const [picks, setPicks] = useState<string[]>([]);
  const [episodes, setEpisodes] = useState("");
  const [seasons, setSeasons] = useState("");
  const [date, setDate] = useState("");

  const [credits, setCredits] = useState<string[] | null>(null);
  const [rolling, setRolling] = useState(false);
  const [markSeen, setMarkSeen] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const finishing = useRef(false);

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data, error: loadError } = await supabase
      .from("cinema_marathons")
      .select(
        `id, kind, film_count, episode_count, season_count, marathon_date, status, cinema_marathon_titles(position, cinema_titles(${TITLE_COLS}))`
      )
      .order("marathon_date", { ascending: false });

    if (loadError) setError("Couldn't load your marathons: " + loadError.message);

    type Row = {
      id: string;
      kind: MediaType;
      film_count: number | null;
      episode_count: number | null;
      season_count: number | null;
      marathon_date: string;
      status: "ongoing" | "completed";
      cinema_marathon_titles: { position: number; cinema_titles: MTitle | MTitle[] | null }[];
    };

    setMarathons(
      ((data ?? []) as unknown as Row[]).map((row) => ({
        id: row.id,
        kind: row.kind,
        film_count: row.film_count,
        episode_count: row.episode_count,
        season_count: row.season_count,
        marathon_date: row.marathon_date,
        status: row.status,
        titles: [...row.cinema_marathon_titles]
          .sort((a, b) => a.position - b.position)
          .flatMap((entry) => {
            const t = Array.isArray(entry.cinema_titles) ? entry.cinema_titles[0] : entry.cinema_titles;
            return t ? [t] : [];
          }),
      }))
    );

    const { data: v } = await supabase.from("cinema_titles").select(TITLE_COLS).order("title", { ascending: true });
    setVault((v ?? []) as MTitle[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const ongoing = marathons.find((m) => m.status === "ongoing") ?? null;
  const past = marathons.filter((m) => m.status === "completed");

  async function finish() {
    if (!ongoing || finishing.current) return;
    finishing.current = true;
    setError("");

    const { error: updateError } = await supabase
      .from("cinema_marathons")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", ongoing.id);

    if (updateError) {
      setError(updateError.message);
    } else if (markSeen) {
      for (const t of ongoing.titles) {
        await supabase
          .from("cinema_titles")
          .update({ status: "seen", ...statusDates(t.media_type, "seen", t) })
          .eq("id", t.id);
      }
    }

    setCredits(null);
    setRolling(false);
    finishing.current = false;
    await load();
  }

  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  useEffect(() => {
    if (!credits) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setRolling(!reduce)));
    const timer = window.setTimeout(() => void finishRef.current(), reduce ? 3500 : 12500);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [credits]);

  function startCredits() {
    if (!ongoing) return;
    setRolling(false);
    setCredits(buildCredits(ongoing.titles.map((t) => t.title)));
  }

  function openForm() {
    setShowForm(true);
    setKind("movie");
    setCount("3");
    setPicks([]);
    setEpisodes("");
    setSeasons("");
    setDate(todayKey());
    setError("");
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const n = kind === "movie" ? Number(count) : 1;
    const chosen = Array.from({ length: n }, (_, i) => picks[i] ?? "");

    if (kind === "movie" && (!Number.isInteger(n) || n < 1 || n > 20)) {
      return setError("Choose between 1 and 20 films.");
    }
    if (chosen.some((id) => !id)) {
      return setError(kind === "movie" ? "Please link a title for every film." : "Please choose the series.");
    }
    if (new Set(chosen).size !== chosen.length) return setError("Each film can only be used once.");

    const ep = kind === "tv" ? Number(episodes) : null;
    const se = kind === "tv" && seasons.trim() !== "" ? Number(seasons) : null;

    if (kind === "tv" && (!Number.isInteger(ep) || (ep as number) < 1 || (ep as number) > 1000)) {
      return setError("The number of episodes must be a whole number from 1 to 1000.");
    }
    if (se !== null && (!Number.isInteger(se) || se < 1 || se > 100)) {
      return setError("Seasons must be a whole number from 1 to 100, or empty.");
    }
    if (!date) return setError("Please choose the marathon date.");

    setBusy(true);
    setError("");

    const { data, error: insertError } = await supabase
      .from("cinema_marathons")
      .insert({
        kind,
        film_count: kind === "movie" ? n : null,
        episode_count: ep,
        season_count: se,
        marathon_date: date,
      })
      .select("id")
      .single();

    if (insertError || !data) {
      setBusy(false);
      return setError(
        insertError?.code === "23505"
          ? "You already have a marathon running. Complete or cancel it first."
          : (insertError?.message ?? "Couldn't create the marathon.")
      );
    }

    const { error: titlesError } = await supabase
      .from("cinema_marathon_titles")
      .insert(chosen.map((title_id, position) => ({ marathon_id: data.id, title_id, position })));

    if (titlesError) {
      await supabase.from("cinema_marathons").delete().eq("id", data.id);
      setBusy(false);
      return setError(titlesError.message);
    }

    setBusy(false);
    setShowForm(false);
    setShowSearch(false);
    await load();
  }

  async function cancelMarathon() {
    if (!ongoing || !window.confirm("Cancel this marathon? It won't be added to the log.")) return;

    const { error: deleteError } = await supabase.from("cinema_marathons").delete().eq("id", ongoing.id);
    if (deleteError) return setError(deleteError.message);
    await load();
  }

    async function deletePast(id: string) {
    if (!window.confirm("Delete this marathon from the log?")) return;
    const { error: deleteError } = await supabase.from("cinema_marathons").delete().eq("id", id);
    if (deleteError) return setError(deleteError.message);
    await load();
  }

  const slots = kind === "movie" ? Math.min(20, Math.max(0, Number(count) || 0)) : 1;
  const options = vault.filter((t) => t.media_type === kind);

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema/challenges" className="text-sm underline">← Back to challenges</Link>

        <header className="mb-6 mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">Challenge no. 3</p>
            <h1 className="font-serif text-4xl">Marathons</h1>
          </div>
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : openForm())}
            disabled={!!ongoing && !showForm}
            title={ongoing ? "Finish the current marathon first" : undefined}
            className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white hover:bg-[#A62A3C] disabled:opacity-50"
          >
            {showForm ? "Close" : "+ Make a marathon"}
          </button>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        {showForm && (
          <form onSubmit={create} className="mb-8 space-y-4 rounded-2xl bg-white/95 p-5 text-[#2B2024]">
            <h2 className="font-serif text-2xl">New marathon</h2>

            <div>
              <p className="text-sm font-medium">What are you watching?</p>
              <div className="mt-2 flex gap-2">
                {([["movie", "Films"], ["tv", "A series"]] as [MediaType, string][]).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setKind(value);
                      setPicks([]);
                    }}
                    aria-pressed={kind === value}
                    className={`rounded-full border px-5 py-2 text-sm ${
                      kind === value ? "border-[#8E1F2F] bg-[#FBE9EC]" : "border-[#DCCFBD] bg-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {kind === "movie" ? (
              <label className="block text-sm font-medium">
                How many films?
                <input type="number" min="1" max="20" value={count} onChange={(e) => setCount(e.target.value)} className={`mt-1 w-32 ${inputClass}`} />
              </label>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  How many episodes?
                  <input type="number" min="1" max="1000" value={episodes} onChange={(e) => setEpisodes(e.target.value)} className={`mt-1 ${inputClass}`} />
                </label>
                <label className="block text-sm font-medium">
                  How many seasons? (optional)
                  <input type="number" min="1" max="100" value={seasons} onChange={(e) => setSeasons(e.target.value)} className={`mt-1 ${inputClass}`} />
                </label>
              </div>
            )}

            <label className="block text-sm font-medium">
              Marathon date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`mt-1 sm:max-w-xs ${inputClass}`} />
            </label>

            <div className="space-y-2">
              <p className="text-sm font-medium">
                {kind === "movie" ? "Link the films from your vault" : "Link the series from your vault"}
              </p>
              {Array.from({ length: slots }, (_, i) => (
                <select
                  key={i}
                  value={picks[i] ?? ""}
                  onChange={(e) =>
                    setPicks((current) => {
                      const next = [...current];
                      next[i] = e.target.value;
                      return next;
                    })
                  }
                  aria-label={`Title ${i + 1}`}
                  className={inputClass}
                >
                  <option value="">{kind === "movie" ? `Film ${i + 1}...` : "Choose the series..."}</option>
                  {options.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} {t.release_year ? `(${t.release_year})` : ""}
                    </option>
                  ))}
                </select>
              ))}
              {options.length === 0 && (
                <p className="text-xs text-[#8C7D6A]">Your vault has no {kind === "movie" ? "films" : "series"} yet. Search below.</p>
              )}
              <button type="button" onClick={() => setShowSearch((c) => !c)} className="text-sm underline">
                {showSearch ? "Close search" : "Can't find it? Search and add to my vault"}
              </button>
              {showSearch && <CinemaSearch onAdded={() => void load()} />}
            </div>

            <button type="submit" disabled={busy} className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
              {busy ? "Creating..." : "Start the marathon"}
            </button>
          </form>
        )}

        {loading ? (
          <p>Fluffing the pillows...</p>
        ) : (
          <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#1B1217] to-[#2A1B1F] px-4 pb-6 pt-8 sm:px-8">
            <div className="mx-auto max-w-3xl">
              <div
                className="relative h-72 overflow-hidden rounded-t-[2rem] border-4 border-[#3A3036] text-[#2B2024]"
                style={{
                  background: credits ? "#000" : "#F2EBDD",
                  boxShadow: "0 0 70px 10px rgba(255,236,200,0.2)",
                }}
              >
                {credits ? (
                  <>
                    <div
                      className="absolute inset-x-0 top-0 px-6 text-center text-white"
                      style={{
                        transform: rolling ? "translateY(-100%)" : "translateY(18rem)",
                        transition: rolling ? "transform 12s linear" : "none",
                      }}
                    >
                      {credits.map((line, i) => (
                        <p
                          key={i}
                          className={`min-h-[1.5rem] ${
                            line === line.toUpperCase() && line ? "mt-2 text-xs tracking-[0.3em] text-[#E8B86A]" : "font-serif text-lg"
                          }`}
                        >
                          {line}
                        </p>
                      ))}
                    </div>
                    <button type="button" onClick={() => void finish()} className="absolute bottom-2 right-3 text-xs text-white underline">
                      Skip credits
                    </button>
                  </>
                ) : ongoing ? (
                  <ul className="flex h-full items-center justify-center gap-3 overflow-x-auto p-4">
                    {ongoing.titles.map((t) => (
                      <li key={t.id} className="shrink-0">
                        <Link href={`/cinema/title/${t.id}`} title={t.title}>
                          <BookThumb title={t.title} src={posterSrc(t, "w342")} className="h-60 w-40 rounded shadow-lg" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex h-full items-center justify-center px-6 text-center text-sm italic opacity-70">
                    The screen is dark. Click &quot;Make a marathon&quot; to put your line-up up here.
                  </p>
                )}
              </div>

              <p className="mt-3 text-center text-sm">
                {ongoing
                  ? `Now showing: ${describe(ongoing)} · ${formatDate(ongoing.marathon_date)}`
                  : "No marathon running."}
              </p>
            </div>

            <div className="mt-8 grid items-end gap-6 sm:grid-cols-2">
              <Sofa />
              <Sofa />
            </div>

            <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={startCredits}
                  disabled={!ongoing || !!credits}
                  className="rounded-full bg-[#E8B86A] px-5 py-3 text-sm font-medium text-[#2B2024] shadow disabled:opacity-40"
                >
                  🎬 Completed marathon
                </button>
                {ongoing && (
                  <>
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={markSeen} onChange={(e) => setMarkSeen(e.target.checked)} className="accent-[#E8B86A]" />
                      Also mark these as Seen in my vault
                    </label>
                    <button type="button" onClick={() => void cancelMarathon()} className="block text-xs underline opacity-80">
                      Cancel this marathon
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowLog(true)}
                aria-label="Past marathons"
                className="text-center"
              >
                <span
                  className="block animate-pulse text-6xl"
                  style={{ filter: "drop-shadow(0 0 14px rgba(255,214,120,0.95)) drop-shadow(0 0 30px rgba(255,190,90,0.6))" }}
                >
                  🍿
                </span>
                <span className="text-xs underline">Past marathons ({past.length})</span>
              </button>
            </div>
          </section>
        )}

        <p className="mt-8 text-[10px] opacity-50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>

      {showLog && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4" onClick={() => setShowLog(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Past marathons"
            onClick={(e) => e.stopPropagation()}
            className="my-8 w-full max-w-xl rounded-2xl bg-[#FFF8EC] p-6 text-[#2B2024] shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <h2 className="font-serif text-3xl">🍿 Marathon log</h2>
              <button type="button" onClick={() => setShowLog(false)} className="text-sm underline">Close</button>
            </div>

            {past.length === 0 ? (
              <p className="mt-4 text-sm italic">No finished marathons yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-[#E4D2A8]">
                {past.map((m) => (
                  <li key={m.id} className="py-3 text-sm">
                    <p className="font-medium">{formatDate(m.marathon_date)} · {describe(m)}</p>
                    <p className="text-xs text-[#786956]">
                      {m.titles.length > 0 ? m.titles.map((t) => t.title).join(", ") : "Titles removed from the vault"}
                    </p>
                                     <button type="button" onClick={() => void deletePast(m.id)} className="mt-1 text-xs text-red-700 underline">
                   Delete from log
                 </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default function MarathonsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <MarathonsContent />
    </Suspense>
  );
}