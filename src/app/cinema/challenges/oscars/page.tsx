"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import StarRating from "@/components/StarRating";
import { posterUrl } from "@/lib/films";
import { daysBetween, formatDate, todayKey } from "@/lib/library";

type Race = { id: string; year: number; ceremony_date: string };
type OFilm = {
  id: string;
  race_id: string;
  tmdb_id: number;
  title: string;
  release_year: number | null;
  poster_path: string | null;
  title_id: string | null;
  seen: boolean;
  watched_on: string | null;
  place: string | null;
  rating: number | null;
};
type Hit = { tmdb_id: number; media_type: "movie" | "tv"; title: string; year: number | null; poster_path: string | null; overview: string };
type Proposal = { line: string; hit: Hit | null };
type TicketPatch = { seen: boolean; watched_on: string | null; place: string | null; rating: number | null };

const FILM_COLS = "id, race_id, tmdb_id, title, release_year, poster_path, title_id, seen, watched_on, place, rating";
const MAX_FILMS = 120;
const inputClass =
  "w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function defaultYear(today: string) {
  const [y, m] = today.split("-").map(Number);
  return m >= 4 ? y + 1 : y;
}

function Ticket({ film, onSave }: { film: OFilm; onSave: (patch: TicketPatch) => Promise<string> }) {
  const [seen, setSeen] = useState(film.seen);
  const [date, setDate] = useState(film.watched_on ?? "");
  const [place, setPlace] = useState(film.place ?? "");
  const [rating, setRating] = useState(film.rating ?? 0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function save() {
    if (seen && !date) return setNote("Please choose the date you watched it.");

    setBusy(true);
    const problem = await onSave({
      seen,
      watched_on: seen ? date : null,
      place: place.trim().slice(0, 120) || null,
      rating: rating > 0 ? rating : null,
    });
    setBusy(false);
    setNote(problem || "Ticket saved.");
  }

  return (
    <div className="relative rounded-xl border-2 border-dashed border-[#C65A4A] bg-[#FFF4E8] p-4 text-[#2B2024]">
      <span aria-hidden="true" className="absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-[#1A1216]" />
      <span aria-hidden="true" className="absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-[#1A1216]" />

      <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#B3402F]">🎟️ Oscar night · admit one</p>

      <label className="mt-2 flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={seen}
          onChange={(e) => {
            setSeen(e.target.checked);
            if (e.target.checked && !date) setDate(todayKey());
          }}
          className="h-4 w-4 accent-[#B3402F]"
        />
        I&apos;ve seen it
      </label>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="block text-xs">
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`mt-1 ${inputClass}`} />
        </label>
        <label className="block text-xs">
          Where
          <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={120} placeholder="Cinema, home, streaming..." className={`mt-1 ${inputClass}`} />
        </label>
      </div>

      <div className="mt-2">
        <p className="mb-1 text-xs">My rating</p>
        <StarRating value={rating} onChange={setRating} />
      </div>

      <button type="button" onClick={() => void save()} disabled={busy} className="mt-3 rounded-full bg-[#B3402F] px-4 py-1.5 text-sm text-white disabled:opacity-50">
        {busy ? "Saving..." : "Save ticket"}
      </button>
      {note && <p role="status" className="mt-1 text-xs">{note}</p>}
    </div>
  );
}

function OscarsContent() {
  const router = useRouter();
  const [today, setToday] = useState("");
  const [races, setRaces] = useState<Race[]>([]);
  const [selected, setSelected] = useState("");
  const [films, setFilms] = useState<OFilm[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [newYear, setNewYear] = useState("");
  const [newDate, setNewDate] = useState("");

  const [pasted, setPasted] = useState("");
  const [matching, setMatching] = useState(false);
  const [progress, setProgress] = useState("");
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());

  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const t = todayKey();
    setToday(t);
    setNewYear(String(defaultYear(t)));
  }, []);

  const loadFilms = useCallback(async (raceId: string) => {
    if (!raceId) return setFilms([]);
    const { data, error: loadError } = await supabase
      .from("cinema_oscar_films")
      .select(FILM_COLS)
      .eq("race_id", raceId)
      .order("title", { ascending: true });
    if (loadError) setError("Couldn't load the films: " + loadError.message);
    setFilms((data ?? []) as OFilm[]);
  }, []);

  const loadRaces = useCallback(
    async (prefer?: string) => {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error: loadError } = await supabase
        .from("cinema_oscar_races")
        .select("id, year, ceremony_date")
        .order("year", { ascending: false });
      if (loadError) setError("Couldn't load your races: " + loadError.message);

      const list = (data ?? []) as Race[];
      setRaces(list);
      setSelected((current) => prefer ?? (list.some((r) => r.id === current) ? current : (list[0]?.id ?? "")));
      setLoading(false);
    },
    [router]
  );

  useEffect(() => {
    void loadRaces();
  }, [loadRaces]);

  useEffect(() => {
    void loadFilms(selected);
  }, [selected, loadFilms]);

  const race = races.find((r) => r.id === selected) ?? null;

  async function token() {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? "";
  }

  async function startRace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const year = Number(newYear);
    if (!Number.isInteger(year) || year < 1929 || year > 2200) return setError("Please enter a valid year.");
    if (!newDate) return setError("Please enter the date of the ceremony. It's the deadline.");

    setBusy(true);
    setError("");

    const { data, error: insertError } = await supabase
      .from("cinema_oscar_races")
      .insert({ year, ceremony_date: newDate })
      .select("id")
      .single();

    setBusy(false);

    if (insertError || !data) {
      return setError(
        insertError?.code === "23505" ? `You already have a ${year} race.` : (insertError?.message ?? "Couldn't start the race.")
      );
    }

    setNewDate("");
    await loadRaces(data.id as string);
  }

  async function addFilms(list: Hit[]) {
    if (!race) return 0;

    const existing = new Set(films.map((f) => f.tmdb_id));
    const fresh = list.filter((h) => !existing.has(h.tmdb_id)).slice(0, Math.max(0, MAX_FILMS - films.length));
    if (fresh.length === 0) return 0;

    const { data: vault } = await supabase
      .from("cinema_titles")
      .select("id, tmdb_id, status, watched_on, rating")
      .eq("media_type", "movie")
      .not("tmdb_id", "is", null);

    const known = new Map((vault ?? []).map((v) => [v.tmdb_id as number, v]));

    const rows = fresh.map((h) => {
      const v = known.get(h.tmdb_id);
      const isSeen = v?.status === "seen";
      return {
        race_id: race.id,
        tmdb_id: h.tmdb_id,
        title: h.title.slice(0, 300),
        release_year: h.year,
        poster_path: h.poster_path,
        title_id: (v?.id as string | undefined) ?? null,
        seen: isSeen,
        watched_on: isSeen ? ((v?.watched_on as string | null) ?? null) : null,
        rating: isSeen ? ((v?.rating as number | null) ?? null) : null,
      };
    });

    const { error: insertError } = await supabase
      .from("cinema_oscar_films")
      .upsert(rows, { onConflict: "race_id,tmdb_id", ignoreDuplicates: true });

    if (insertError) {
      setError(insertError.message);
      return 0;
    }

    await loadFilms(race.id);
    return rows.length;
  }

  async function search(text: string): Promise<Hit[]> {
    const response = await fetch(`/api/cinema/search?q=${encodeURIComponent(text)}`, {
      headers: { Authorization: `Bearer ${await token()}` },
    });
    const json: { results?: Hit[]; error?: string } = await response.json();
    if (!response.ok) throw new Error(json.error ?? "Search failed");
    return (json.results ?? []).filter((h) => h.media_type === "movie");
  }

  async function matchPasted() {
    if (!race) return;

    const seenLines = new Set<string>();
    const lines = pasted
      .split("\n")
      .map((l) => l.split(/\s+[-–—]\s+/)[0].trim())
      .filter((l) => l && !seenLines.has(l.toLowerCase()) && seenLines.add(l.toLowerCase()))
      .slice(0, 60);

    if (lines.length === 0) return;

    setMatching(true);
    setError("");
    setMessage("");
    setProposals([]);

    const out: Proposal[] = [];

    try {
      for (let i = 0; i < lines.length; i++) {
        setProgress(`Matching ${i + 1} of ${lines.length}...`);
        const results = await search(lines[i]);
        const hit =
          results.find((h) => h.year === race.year || h.year === race.year - 1) ?? results[0] ?? null;
        out.push({ line: lines[i], hit });
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Couldn't match the titles.");
    }

    setMatching(false);
    setProgress("");
    setProposals(out);
    setPicked(new Set(out.flatMap((p) => (p.hit ? [p.hit.tmdb_id] : []))));
  }

  async function addProposals() {
    setBusy(true);
    const chosen = proposals.flatMap((p) => (p.hit && picked.has(p.hit.tmdb_id) ? [p.hit] : []));
    const count = await addFilms(chosen);
    setBusy(false);
    setProposals([]);
    setPasted("");
    setMessage(`${count} films added to the race.`);
  }

  async function runSearch() {
    const text = query.trim();
    if (!text) return;
    setSearching(true);
    setError("");
    try {
      setHits(await search(text));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Couldn't search right now.");
    } finally {
      setSearching(false);
    }
  }

  async function ensureInVault(f: OFilm, status: "watchlist" | "seen", extra: Record<string, unknown>) {
    if (f.title_id) return { id: f.title_id, error: "" };

    const { data, error: insertError } = await supabase
      .from("cinema_titles")
      .insert({
        media_type: "movie",
        tmdb_id: f.tmdb_id,
        title: f.title,
        release_year: f.release_year,
        poster_path: f.poster_path,
        status,
        ...extra,
      })
      .select("id")
      .single();

    let id = (data?.id as string | undefined) ?? null;

    if (insertError?.code === "23505") {
      const { data: found } = await supabase
        .from("cinema_titles")
        .select("id")
        .eq("media_type", "movie")
        .eq("tmdb_id", f.tmdb_id)
        .maybeSingle();
      id = (found?.id as string | undefined) ?? null;
    } else if (insertError) {
      return { id: null, error: insertError.message };
    }

    if (!id) return { id: null, error: "Couldn't add it to your vault." };

    await supabase.from("cinema_oscar_films").update({ title_id: id }).eq("id", f.id);
    return { id, error: "" };
  }

  async function addToVault(f: OFilm) {
    setError("");
    const result = await ensureInVault(f, "watchlist", {});
    if (result.error) return setError(result.error);
    setMessage(`"${f.title}" is in your vault.`);
    await loadFilms(f.race_id);
  }

  async function saveTicket(f: OFilm, patch: TicketPatch) {
    const { error: updateError } = await supabase.from("cinema_oscar_films").update(patch).eq("id", f.id);
    if (updateError) return updateError.message;

    if (patch.seen) {
      const vaultPatch = {
        status: "seen",
        watched_on: patch.watched_on,
        ...(patch.rating ? { rating: patch.rating } : {}),
      };

      const result = await ensureInVault(f, "seen", vaultPatch);
      if (result.error) return result.error;

      if (f.title_id) {
        const { error: vaultError } = await supabase.from("cinema_titles").update(vaultPatch).eq("id", f.title_id);
        if (vaultError) return vaultError.message;
      }
    }

    await loadFilms(f.race_id);
    return "";
  }

  async function removeFilm(f: OFilm) {
    if (!window.confirm(`Remove "${f.title}" from this race? Your vault is not changed.`)) return;
    const { error: deleteError } = await supabase.from("cinema_oscar_films").delete().eq("id", f.id);
    if (deleteError) return setError(deleteError.message);
    await loadFilms(f.race_id);
  }

  async function removeRace() {
    if (!race || !window.confirm(`Delete the ${race.year} race and its tickets? Your vault is not changed.`)) return;
    const { error: deleteError } = await supabase.from("cinema_oscar_races").delete().eq("id", race.id);
    if (deleteError) return setError(deleteError.message);
    await loadRaces();
  }

  const seenCount = films.filter((f) => f.seen).length;
  const percent = films.length > 0 ? Math.round((seenCount / films.length) * 100) : 0;
  const left = race && today ? daysBetween(today, race.ceremony_date) : null;

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema/challenges" className="text-sm underline">← Back to challenges</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">Challenge no. 6</p>
          <h1 className="font-serif text-4xl">🏆 Oscars Death Race</h1>
          <p className="mt-1 text-sm opacity-80">Watch every nominee before the ceremony.</p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
        {message && <p role="status" className="mb-4 text-sm text-green-300">{message}</p>}

        {loading ? (
          <p>Rolling out the red carpet...</p>
        ) : (
          <>
            {races.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <select value={selected} onChange={(e) => setSelected(e.target.value)} aria-label="Choose a year" className="rounded-xl border border-white/20 bg-[#2A1E24] px-4 py-2 text-sm">
                  {races.map((r) => (
                    <option key={r.id} value={r.id}>{r.year} Oscars</option>
                  ))}
                </select>
                <button type="button" onClick={() => void removeRace()} className="text-xs text-red-300 underline">
                  Delete this race
                </button>
              </div>
            )}

            <form onSubmit={startRace} className="mb-8 flex flex-wrap items-end gap-3 rounded-2xl bg-white/95 p-4 text-[#2B2024]">
              <label className="text-xs font-medium">
                Ceremony year
                <input type="number" value={newYear} onChange={(e) => setNewYear(e.target.value)} className={`mt-1 block w-28 ${inputClass}`} />
              </label>
              <label className="text-xs font-medium">
                Date of the ceremony
                <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={`mt-1 block ${inputClass}`} />
              </label>
              <button type="submit" disabled={busy} className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
                Start {newYear} Oscars Death Race
              </button>
            </form>

            {race && (
              <>
                <section className="mb-6 rounded-2xl border border-[#E8B86A]/50 bg-[#E8B86A]/10 p-5">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-widest text-[#E8B86A]">Deadline: the ceremony</p>
                      <p className="font-serif text-3xl">{formatDate(race.ceremony_date)}</p>
                    </div>
                    <p className="font-serif text-2xl">
                      {left === null ? "" : left > 0 ? `${left} ${left === 1 ? "day" : "days"} left` : left === 0 ? "It's tonight!" : "The ceremony has passed"}
                    </p>
                  </div>

                  <p className="mt-4 text-sm">
                    <strong>{seenCount}</strong> of {films.length} nominees seen · {percent}%
                  </p>
                  <div className="mt-1 h-4 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#C98F2E] to-[#F3D27A] transition-all" style={{ width: `${percent}%` }} />
                  </div>
                  {films.length > 0 && seenCount === films.length && (
                    <p className="mt-2 text-sm text-[#F3D27A]">You watched them all. 🎉</p>
                  )}
                </section>

                <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-5">
                  <h2 className="font-serif text-2xl">Add the nominees</h2>
                  <p className="mt-1 text-xs opacity-70">
                    Copy the film titles from oscars.org and paste them here, one per line (a trailing &quot; - category&quot; is ignored).
                    Each title is matched on TMDB and you confirm the matches. Up to 60 lines at a time, {MAX_FILMS} films per race.
                  </p>

                  <textarea
                    value={pasted}
                    onChange={(e) => setPasted(e.target.value)}
                    rows={5}
                    placeholder={"Oppenheimer\nPoor Things - Best Picture"}
                    className="mt-3 w-full rounded-xl border border-[#DCCFBD] bg-white p-3 text-sm text-[#2B2024]"
                  />
                  <button
                    type="button"
                    onClick={() => void matchPasted()}
                    disabled={matching || !pasted.trim()}
                    className="mt-2 rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50"
                  >
                    {matching ? progress : "Find these films"}
                  </button>

                  {proposals.length > 0 && (
                    <div className="mt-4">
                      <ul className="space-y-2">
                        {proposals.map((p) => (
                          <li key={p.line} className="flex items-center gap-3 rounded-xl bg-white/5 p-2 text-sm">
                            {p.hit ? (
                              <>
                                <input
                                  type="checkbox"
                                  checked={picked.has(p.hit.tmdb_id)}
                                  onChange={() =>
                                    setPicked((current) => {
                                      const next = new Set(current);
                                      const id = (p.hit as Hit).tmdb_id;
                                      if (next.has(id)) next.delete(id);
                                      else next.add(id);
                                      return next;
                                    })
                                  }
                                  aria-label={`Add ${p.hit.title}`}
                                  className="h-5 w-5 accent-[#E8B86A]"
                                />
                                <BookThumb title={p.hit.title} src={posterUrl(p.hit.poster_path, "w185")} className="h-14 w-10 shrink-0 rounded" />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-medium">{p.hit.title} ({p.hit.year ?? "?"})</span>
                                  <span className="block truncate text-xs opacity-60">You pasted: {p.line}</span>
                                </span>
                              </>
                            ) : (
                              <span className="text-xs opacity-70">No film found for &quot;{p.line}&quot;. Try the search below.</span>
                            )}
                          </li>
                        ))}
                      </ul>
                      <button type="button" onClick={() => void addProposals()} disabled={busy || picked.size === 0} className="mt-3 rounded-full bg-[#E8B86A] px-5 py-2 text-sm font-medium text-[#2B2024] disabled:opacity-50">
                        Add {picked.size} films to the race
                      </button>
                    </div>
                  )}

                  <div className="mt-6 rounded-xl bg-white/95 p-4 text-[#2B2024]">
                    <p className="mb-2 text-sm font-medium">Or add one film by searching</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void runSearch();
                          }
                        }}
                        placeholder="Search a film..."
                        className={inputClass}
                      />
                      <button type="button" onClick={() => void runSearch()} disabled={searching || !query.trim()} className="rounded-xl bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
                        {searching ? "Searching..." : "Search"}
                      </button>
                    </div>
                    {hits.length > 0 && (
                      <ul className="mt-3 space-y-2">
                        {hits.map((h) => (
                          <li key={h.tmdb_id} className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-2">
                            <BookThumb title={h.title} src={posterUrl(h.poster_path, "w185")} className="h-14 w-10 shrink-0 rounded" />
                            <span className="min-w-0 flex-1 truncate text-sm">{h.title} ({h.year ?? "?"})</span>
                            <button
                              type="button"
                              onClick={async () => {
                                const count = await addFilms([h]);
                                setMessage(count > 0 ? `"${h.title}" added.` : `"${h.title}" is already in the race.`);
                              }}
                              className="rounded-lg border border-[#DCCFBD] px-3 py-1 text-sm"
                            >
                              Add
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>

                {films.length === 0 ? (
                  <p className="text-sm italic opacity-70">No nominees yet. Paste the list above.</p>
                ) : (
                  <ul className="space-y-5">
                    {films.map((f) => {
                      const poster = (
                        <span className="relative block overflow-hidden rounded-lg border-2 border-white/25 shadow-lg" style={{ filter: f.seen ? "none" : "grayscale(1) brightness(0.8)" }}>
                          <BookThumb title={f.title} src={posterUrl(f.poster_path, "w342")} className="aspect-[2/3] w-full" />
                        </span>
                      );

                      return (
                        <li key={f.id} className="grid grid-cols-[7rem_1fr] gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 sm:grid-cols-[9rem_1fr]">
                          <div className="relative">
                            {f.title_id ? (
                              <Link href={`/cinema/title/${f.title_id}`} title="Open in my vault">{poster}</Link>
                            ) : (
                              <button type="button" onClick={() => void addToVault(f)} title="Click to add to my vault" className="block w-full text-left">
                                {poster}
                              </button>
                            )}
                            {f.seen && (
                              <span aria-label="Seen" className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 whitespace-nowrap rounded-md border-4 border-[#B3402F] bg-white/75 px-2 py-0.5 text-sm font-extrabold uppercase tracking-widest text-[#B3402F]">
                                Seen ✓
                              </span>
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="font-serif text-xl">{f.title}</p>
                            <p className="text-xs opacity-70">
                              {f.release_year ?? ""} ·{" "}
                              {f.title_id ? "In my vault ✓" : "Click the poster to add it to my vault"}
                            </p>
                            <div className="mt-3">
                              <Ticket key={`${f.id}-${f.seen}-${f.watched_on}-${f.rating}`} film={f} onSave={(patch) => saveTicket(f, patch)} />
                            </div>
                            <button type="button" onClick={() => void removeFilm(f)} className="mt-2 text-xs text-red-300 underline">
                              Remove from this race
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </>
        )}

        <p className="mt-10 text-[10px] opacity-50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </main>
  );
}

export default function OscarsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <OscarsContent />
    </Suspense>
  );
}