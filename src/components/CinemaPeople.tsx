"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";

type Role = "actor" | "director";
type Person = { id: string; tmdb_person_id: number; name: string; profile_path: string | null };
type Hit = {
  tmdb_id: number;
  name: string;
  profile_path: string | null;
  department: string | null;
  known_for: string[];
};
type Credit = {
  media_type: "movie" | "tv";
  tmdb_id: number;
  title: string;
  year: number | null;
  poster_path: string | null;
  overview: string;
  role: string | null;
};
type Details = {
  name: string;
  profile_path: string | null;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  biography: string;
  credits: Credit[];
};
type Mine = Map<string, { id: string; status: string }>;

function img(path: string | null, size: "w185" | "w342") {
  return path && /^\/[A-Za-z0-9_.-]+$/.test(path)
    ? `https://image.tmdb.org/t/p/${size}${path}`
    : null;
}

function ageOf(birth: string, death: string | null) {
  const [y, m, d] = birth.split("-").map(Number);
  const end = death ? new Date(`${death}T12:00:00`) : new Date();
  let age = end.getFullYear() - y;
  if (end.getMonth() + 1 < m || (end.getMonth() + 1 === m && end.getDate() < d)) age--;
  return age;
}

function niceDate(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function CinemaPeople({ role }: { role: Role }) {
  const router = useRouter();
  const plural = role === "actor" ? "Actors" : "Directors";
  const singular = role === "actor" ? "actor or actress" : "director";

  const [people, setPeople] = useState<Person[]>([]);
  const [mine, setMine] = useState<Mine>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  const [open, setOpen] = useState<Person | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [detailsError, setDetailsError] = useState("");

  const token = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? "";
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

    const { data, error: loadError } = await supabase
      .from("cinema_people")
      .select("id, tmdb_person_id, name, profile_path")
      .eq("role", role);

    if (loadError) setError("Couldn't load the page: " + loadError.message);

    setPeople(
      ((data ?? []) as Person[]).sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
      )
    );

    const { data: titles } = await supabase
      .from("cinema_titles")
      .select("id, media_type, tmdb_id, status")
      .not("tmdb_id", "is", null);

    setMine(
      new Map(
        (titles ?? []).map((t) => [
          `${t.media_type}-${t.tmdb_id}`,
          { id: t.id as string, status: t.status as string },
        ])
      )
    );
    setLoading(false);
  }, [role, router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function search() {
    const text = query.trim();
    if (!text) return;

    setSearching(true);
    setSearched(false);
    setError("");

    try {
      const response = await fetch(`/api/cinema/people/search?q=${encodeURIComponent(text)}`, {
        headers: { Authorization: `Bearer ${await token()}` },
      });
      const json: { results?: Hit[]; error?: string } = await response.json();
      if (!response.ok) throw new Error(json.error ?? "Search failed");
      setHits(json.results ?? []);
      setSearched(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Couldn't search right now.");
    } finally {
      setSearching(false);
    }
  }

  async function addPerson(hit: Hit) {
    setError("");
    setMessage("");

    const { error: insertError } = await supabase.from("cinema_people").insert({
      role,
      tmdb_person_id: hit.tmdb_id,
      name: hit.name.slice(0, 200),
      profile_path: hit.profile_path,
    });

    if (insertError) {
      setError(insertError.code === "23505" ? `${hit.name} is already on this page.` : insertError.message);
      return;
    }

    setMessage(`${hit.name} was added.`);
    setHits([]);
    setSearched(false);
    setQuery("");
    await load();
  }

  async function openPerson(person: Person) {
    setOpen(person);
    setDetails(null);
    setDetailsError("");

    try {
      const response = await fetch(
        `/api/cinema/people/details?id=${person.tmdb_person_id}&role=${role}`,
        { headers: { Authorization: `Bearer ${await token()}` } }
      );
      const json: Details & { error?: string } = await response.json();
      if (!response.ok) throw new Error(json.error ?? "Couldn't load their details.");
      setDetails(json);
    } catch (problem) {
      setDetailsError(problem instanceof Error ? problem.message : "Something went wrong.");
    }
  }

  async function removePerson(person: Person) {
    if (!window.confirm(`Remove ${person.name} from this page?`)) return;

    const { error: deleteError } = await supabase.from("cinema_people").delete().eq("id", person.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setOpen(null);
    await load();
  }

  async function addToWatchlist(credit: Credit) {
    const { error: insertError } = await supabase.from("cinema_titles").insert({
      media_type: credit.media_type,
      tmdb_id: credit.tmdb_id,
      title: credit.title.slice(0, 300),
      release_year: credit.year,
      poster_path: credit.poster_path,
      overview: credit.overview || null,
      status: "watchlist",
    });

    if (insertError && insertError.code !== "23505") {
      setDetailsError(insertError.message);
      return;
    }

    await load();
  }

  const stats = useMemo(() => {
    const credits = details?.credits ?? [];
    const seen = credits.filter(
      (c) => mine.get(`${c.media_type}-${c.tmdb_id}`)?.status === "seen"
    ).length;
    return {
      total: credits.length,
      seen,
      percent: credits.length > 0 ? Math.round((seen / credits.length) * 100) : 0,
    };
  }, [details, mine]);

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">The Reading Nook Cinema</p>
          <h1 className="font-serif text-4xl">{plural}</h1>
          <p className="mt-1 text-sm opacity-80">
            Your favourite {role === "actor" ? "actors and actresses" : "directors"}. Click one for their
            details and projects.
          </p>
        </header>

        <button
          type="button"
          onClick={() => setAdding((current) => !current)}
          className="mb-4 rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white hover:bg-[#A62A3C]"
        >
          {adding ? "Close" : `+ Add ${role === "actor" ? "an actor" : "a director"}`}
        </button>

        {adding && (
          <div className="mb-6 rounded-2xl bg-white/95 p-5 text-[#2B2024]">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void search();
                  }
                }}
                placeholder={`Search for ${singular}...`}
                className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => void search()}
                disabled={searching || !query.trim()}
                className="rounded-xl bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50"
              >
                {searching ? "Searching..." : "Search"}
              </button>
            </div>

            {searched && hits.length === 0 && <p className="mt-3 text-sm">No one found.</p>}

            {hits.length > 0 && (
              <ul className="mt-3 space-y-2">
                {hits.map((hit) => (
                  <li
                    key={hit.tmdb_id}
                    className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-2"
                  >
                    <BookThumb
                      title={hit.name}
                      src={img(hit.profile_path, "w185")}
                      className="h-16 w-12 shrink-0 rounded"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{hit.name}</p>
                      <p className="truncate text-xs text-[#8C7D6A]">
                        {hit.department ?? "Cinema"}
                        {hit.known_for.length > 0 && ` · known for ${hit.known_for.join(", ")}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void addPerson(hit)}
                      className="rounded-lg border border-[#DCCFBD] px-3 py-1 text-sm hover:bg-[#F0E8DB]"
                    >
                      Add
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
        {message && <p role="status" className="mb-4 text-sm text-green-300">{message}</p>}

        {loading ? (
          <p>Opening the page...</p>
        ) : people.length === 0 ? (
          <p className="text-sm italic opacity-70">Nobody here yet. Click Add to search.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-5 sm:grid-cols-4 md:grid-cols-6">
            {people.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => void openPerson(person)}
                  className="group block w-full text-center"
                >
                  <BookThumb
                    title={person.name}
                    src={img(person.profile_path, "w185")}
                    className="aspect-[2/3] w-full rounded-lg border-2 border-white/20 shadow-lg transition group-hover:-translate-y-1"
                  />
                  <span className="mt-2 block truncate font-serif text-sm">{person.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-10 text-[10px] opacity-50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4"
          onClick={() => setOpen(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={open.name}
            onClick={(event) => event.stopPropagation()}
            className="my-8 w-full max-w-3xl rounded-2xl border border-white/15 bg-[#241A1F] p-6 text-[#F3E6D0] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex gap-4">
                <BookThumb
                  title={open.name}
                  src={img(details?.profile_path ?? open.profile_path, "w342")}
                  className="h-44 w-32 shrink-0 rounded-lg"
                />
                <div>
                  <h2 className="font-serif text-3xl">{open.name}</h2>

                  {details && (
                    <dl className="mt-2 space-y-1 text-sm">
                      {details.birthday && (
                        <div>
                          <dt className="inline opacity-60">Born: </dt>
                          <dd className="inline">{niceDate(details.birthday)}</dd>
                        </div>
                      )}
                      {details.birthday && (
                        <div>
                          <dt className="inline opacity-60">{details.deathday ? "Died at age: " : "Age: "}</dt>
                          <dd className="inline">{ageOf(details.birthday, details.deathday)}</dd>
                        </div>
                      )}
                      {details.deathday && (
                        <div>
                          <dt className="inline opacity-60">Died: </dt>
                          <dd className="inline">{niceDate(details.deathday)}</dd>
                        </div>
                      )}
                      {details.place_of_birth && (
                        <div>
                          <dt className="inline opacity-60">Birthplace: </dt>
                          <dd className="inline">{details.place_of_birth}</dd>
                        </div>
                      )}
                    </dl>
                  )}
                </div>
              </div>
              <button type="button" onClick={() => setOpen(null)} className="text-sm underline">
                Close
              </button>
            </div>

            {detailsError && <p role="alert" className="mt-4 text-sm text-red-300">{detailsError}</p>}
            {!details && !detailsError && <p className="mt-4 text-sm">Loading...</p>}

            {details && (
              <>
                {details.biography && (
                  <p className="mt-4 line-clamp-5 whitespace-pre-wrap text-sm leading-6 opacity-80">
                    {details.biography}
                  </p>
                )}

                <div className="mt-6 rounded-xl bg-white/5 p-4">
                  <h3 className="font-serif text-xl">Projects</h3>
                  <p className="mt-1 text-sm">
                    You&apos;ve seen <strong>{stats.seen}</strong> of {stats.total} ·{" "}
                    <strong>{stats.percent}%</strong>
                  </p>
                  <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#E8B86A]"
                      style={{ width: `${stats.percent}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] opacity-60">
                    Counts titles with the status Seen in your vault. Unreleased projects and talk-show
                    appearances are left out.
                  </p>
                </div>

                <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
                  {details.credits.map((credit) => {
                    const entry = mine.get(`${credit.media_type}-${credit.tmdb_id}`);
                    const seen = entry?.status === "seen";
                    const poster = (
                      <BookThumb
                        title={credit.title}
                        src={img(credit.poster_path, "w185")}
                        className="aspect-[2/3] w-full rounded-md"
                      />
                    );

                    return (
                      <li key={`${credit.media_type}-${credit.tmdb_id}`} className="text-center">
                        <div style={{ filter: seen ? "none" : "grayscale(1) brightness(0.8)" }}>
                          {entry ? <Link href={`/cinema/title/${entry.id}`}>{poster}</Link> : poster}
                        </div>
                        <p className="mt-1 truncate text-xs">{credit.title}</p>
                        <p className="text-[10px] opacity-60">
                          {credit.year} · {credit.media_type === "movie" ? "Film" : "Series"}
                        </p>
                        {!entry && (
                          <button
                            type="button"
                            onClick={() => void addToWatchlist(credit)}
                            className="mt-1 text-[10px] underline"
                          >
                            + Watchlist
                          </button>
                        )}
                        {entry && !seen && (
                          <p className="text-[10px] text-[#E8B86A]">In your vault</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            <div className="mt-6 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => void removePerson(open)}
                className="text-sm text-red-300 underline"
              >
                Remove from this page
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}