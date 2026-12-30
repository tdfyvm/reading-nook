"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { STATUS_OPTIONS, posterSrc, statusDates, type CinemaStatus, type MediaType } from "@/lib/cinema";
import { isHttpsUrl } from "@/lib/library";

type Hit = {
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  year: number | null;
  poster_path: string | null;
  overview: string;
};

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

export default function CinemaSearch({ onAdded }: { onAdded: () => void }) {
  const [mode, setMode] = useState<"search" | "manual">("search");
  const [status, setStatus] = useState<CinemaStatus>("watchlist");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [mType, setMType] = useState<MediaType>("movie");
  const [mTitle, setMTitle] = useState("");
  const [mYear, setMYear] = useState("");
  const [mPoster, setMPoster] = useState("");

  async function token() {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? "";
  }

  async function search() {
    const text = query.trim();
    if (!text) return;

    setSearching(true);
    setSearched(false);
    setError("");

    try {
      const response = await fetch(`/api/cinema/search?q=${encodeURIComponent(text)}`, {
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

  async function add(hit: Hit) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");

    let details: {
      title?: string | null;
      year?: number | null;
      poster_path?: string | null;
      overview?: string;
      director?: string | null;
      cast?: string[];
      runtime?: number | null;
      season_episodes?: number[] | null;
      genres?: string[];
      vote?: number | null;
    } = {};

    try {
      const response = await fetch(
        `/api/cinema/details?type=${hit.media_type}&id=${hit.tmdb_id}`,
        { headers: { Authorization: `Bearer ${await token()}` } }
      );
      if (response.ok) details = await response.json();
    } catch {
      // The basics from the search result are enough
    }

    const { error: insertError } = await supabase.from("cinema_titles").insert({
      media_type: hit.media_type,
      tmdb_id: hit.tmdb_id,
      title: (details.title || hit.title).slice(0, 300),
      release_year: details.year ?? hit.year,
      poster_path: details.poster_path ?? hit.poster_path,
      overview: (details.overview || hit.overview || null)?.slice(0, 3000) ?? null,
      director: details.director ?? null,
      cast_names: details.cast ?? [],
      runtime_minutes: details.runtime ?? null,
      season_episodes: details.season_episodes ?? null,
      genres: details.genres ?? [],
      tmdb_rating: details.vote ?? null,
      status,
      ...statusDates(hit.media_type, status, { watched_on: null, started_on: null, finished_on: null }),
    });

    setBusy(false);

    if (insertError) {
      setError(
        insertError.code === "23505" ? "That one is already in your vault." : insertError.message
      );
      return;
    }

    setMessage(`"${hit.title}" was added. You can search for another.`);
    onAdded();
  }

  async function addManual() {
    if (busy) return;

    const title = mTitle.trim();
    const year = mYear.trim() === "" ? null : Number(mYear);
    const poster = mPoster.trim();

    if (!title) {
      setError("Please enter a title.");
      return;
    }
    if (year !== null && (!Number.isInteger(year) || year < 1880 || year > 2200)) {
      setError("The year must be a whole number like 1999.");
      return;
    }
    if (poster && !isHttpsUrl(poster)) {
      setError("The poster link must start with https://");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    const { error: insertError } = await supabase.from("cinema_titles").insert({
      media_type: mType,
      title: title.slice(0, 300),
      release_year: year,
      poster_url: poster || null,
      status,
      ...statusDates(mType, status, { watched_on: null, started_on: null, finished_on: null }),
    });

    setBusy(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setMessage(`"${title}" was added. Open it to fill in the details.`);
    setMTitle("");
    setMYear("");
    setMPoster("");
    onAdded();
  }

  return (
    <div className="rounded-2xl bg-white/95 p-5 text-[#2B2024]">
      <label className="block text-sm font-medium">
        Add it as
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as CinemaStatus)}
          className={`mt-1 sm:max-w-xs ${inputClass}`}
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {mode === "search" ? (
        <div className="mt-4">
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
              placeholder="Search a film or series..."
              className={inputClass}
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

          {searched && hits.length === 0 && (
            <p className="mt-3 text-sm text-[#786956]">Nothing found. Try a shorter title.</p>
          )}

          {hits.length > 0 && (
            <ul className="mt-3 space-y-2">
              {hits.map((hit) => (
                <li
                  key={`${hit.media_type}-${hit.tmdb_id}`}
                  className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-2"
                >
                  <BookThumb
                    title={hit.title}
                    src={posterSrc({ poster_url: null, poster_path: hit.poster_path }, "w185")}
                    className="h-20 w-14 shrink-0 rounded"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{hit.title}</p>
                    <p className="text-xs text-[#8C7D6A]">
                      {hit.media_type === "movie" ? "Film" : "Series"} · {hit.year ?? "year unknown"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void add(hit)}
                    disabled={busy}
                    className="rounded-lg border border-[#DCCFBD] px-3 py-1 text-sm hover:bg-[#F0E8DB] disabled:opacity-50"
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() => setMode("manual")}
            className="mt-4 rounded-full border border-[#D8CCBA] px-5 py-2 text-sm"
          >
            Can&apos;t find it? Add it manually
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <button type="button" onClick={() => setMode("search")} className="text-sm underline">
            ← Back to search
          </button>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              Type
              <select
                value={mType}
                onChange={(event) => setMType(event.target.value as MediaType)}
                className={`mt-1 ${inputClass}`}
              >
                <option value="movie">Film</option>
                <option value="tv">Series</option>
              </select>
            </label>
            <label className="block text-sm">
              Year (optional)
              <input value={mYear} onChange={(event) => setMYear(event.target.value)} inputMode="numeric" className={`mt-1 ${inputClass}`} />
            </label>
          </div>
          <label className="block text-sm">
            Title
            <input value={mTitle} onChange={(event) => setMTitle(event.target.value)} maxLength={300} className={`mt-1 ${inputClass}`} />
          </label>
          <label className="block text-sm">
            Poster link (optional, https)
            <input type="url" value={mPoster} onChange={(event) => setMPoster(event.target.value)} className={`mt-1 ${inputClass}`} />
          </label>
          <button
            type="button"
            onClick={() => void addManual()}
            disabled={busy}
            className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50"
          >
            Add to my vault
          </button>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mt-3 text-sm text-green-800">{message}</p>}
    </div>
  );
}