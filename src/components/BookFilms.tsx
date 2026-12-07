"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import StarRating from "@/components/StarRating";
import BookThumb from "@/components/BookThumb";
import {
  FILM_FIELDS,
  formatDate,
  letterboxdUrl,
  posterUrl,
  type Film,
} from "@/lib/films";

type Candidate = {
  tmdb_id: number;
  title: string;
  year: number | null;
  poster_path: string | null;
  overview: string;
  based_on_book: boolean;
};

const inputClass =
  "w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm outline-none focus:border-[#8B6F47]";

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function FilmCard({
  film,
  onSaved,
  onRemove,
}: {
  film: Film;
  onSaved: (film: Film) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(film.watched_on ?? todayKey());
  const [place, setPlace] = useState(film.place ?? "");
  const [rating, setRating] = useState(film.rating ?? 0);
  const [notes, setNotes] = useState(film.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(patch: Partial<Film>) {
    setBusy(true);
    setError("");

    const { data, error: updateError } = await supabase
      .from("book_films")
      .update(patch)
      .eq("id", film.id)
      .select(FILM_FIELDS)
      .single();

    setBusy(false);

    if (updateError || !data) {
      setError(updateError?.message ?? "Couldn't save.");
      return false;
    }

    onSaved(data as Film);
    return true;
  }

  async function saveTicket() {
    if (!date) {
      setError("Please choose the date you watched it.");
      return;
    }

    const ok = await save({
      watched: true,
      watched_on: date,
      place: place.trim().slice(0, 120) || null,
      rating: rating > 0 ? rating : null,
      notes: notes.trim().slice(0, 1000) || null,
    });

    if (ok) setEditing(false);
  }

  const poster = posterUrl(film.poster_path);

  return (
    <article className="rounded-2xl border border-[#E5D8C5] bg-white p-4">
      <div className="flex gap-4">
        <div className="relative shrink-0">
          <BookThumb
            title={film.title}
            src={poster}
            className={`h-44 w-28 rounded-lg shadow ${film.watched ? "" : "grayscale"}`}
          />
          {film.watched && (
            <span
              aria-label="Seen"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 whitespace-nowrap rounded-md border-4 border-[#B3402F] bg-white/70 px-2 py-1 text-sm font-extrabold uppercase tracking-widest text-[#B3402F]"
            >
              Seen ✓
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-wider text-[#9B866A]">
            Film version
          </p>
          <h3 className="font-serif text-xl leading-snug">{film.title}</h3>
          <p className="text-sm text-[#75634D]">
            {film.release_year ?? "Year unknown"}
          </p>
          {film.overview && (
            <p className="mt-2 line-clamp-4 text-xs leading-5 text-[#786956]">
              {film.overview}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-3 text-xs">
            <a
              href={letterboxdUrl(film.tmdb_id)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-[#2C3440] px-3 py-1 text-white hover:bg-[#1B222B]"
            >
              Letterboxd ↗
            </a>
            <button
              type="button"
              onClick={onRemove}
              className="text-red-700 underline"
            >
              Remove
            </button>
          </div>
        </div>
      </div>

      <div className="relative mt-4 rounded-xl border-2 border-dashed border-[#C65A4A] bg-[#FFF4E8] p-4">
        <span aria-hidden="true" className="absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white" />
        <span aria-hidden="true" className="absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white" />

        <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#B3402F]">
          🎟️ Admit one
        </p>

        {!editing && !film.watched && (
          <div className="mt-2">
            <p className="text-sm text-[#786956]">Not seen yet.</p>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mt-2 rounded-full bg-[#B3402F] px-4 py-2 text-sm text-white hover:bg-[#8F3326]"
            >
              I watched it
            </button>
          </div>
        )}

        {!editing && film.watched && (
          <div className="mt-2 space-y-1 text-sm">
            <p>
              <strong>{film.watched_on ? formatDate(film.watched_on) : "Date unknown"}</strong>
              {film.place && ` · ${film.place}`}
            </p>
            {film.rating != null && film.rating > 0 && (
              <p className="text-[#AA8650]">★ {film.rating} / 5</p>
            )}
            {film.notes && (
              <p className="whitespace-pre-wrap text-xs text-[#786956]">{film.notes}</p>
            )}
            <div className="flex gap-4 pt-1 text-xs">
              <button type="button" onClick={() => setEditing(true)} className="underline">
                Edit ticket
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Mark this film as not seen? The ticket details are kept.")) {
                    void save({ watched: false });
                  }
                }}
                className="underline disabled:opacity-50"
              >
                Mark as not seen
              </button>
            </div>
          </div>
        )}

        {editing && (
          <div className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs">
                Date
                <input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
              <label className="block text-xs">
                Where (cinema, home, streaming...)
                <input
                  value={place}
                  onChange={(event) => setPlace(event.target.value)}
                  maxLength={120}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
            </div>

            <div>
              <p className="mb-1 text-xs">My rating</p>
              <StarRating value={rating} onChange={setRating} />
            </div>

            <label className="block text-xs">
              Notes (optional)
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={1000}
                rows={2}
                className={`mt-1 ${inputClass}`}
              />
            </label>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => void saveTicket()}
                disabled={busy}
                className="rounded-full bg-[#B3402F] px-4 py-2 text-sm text-white hover:bg-[#8F3326] disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save my ticket"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-full border border-[#D8CCBA] px-4 py-2 text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}

export default function BookFilms({
  bookId,
  bookTitle,
}: {
  bookId: string;
  bookTitle: string;
}) {
  const [films, setFilms] = useState<Film[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState(bookTitle.replace(/\s*\([^)]*\)\s*$/, "").trim());
  const [results, setResults] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("book_films")
      .select(FILM_FIELDS)
      .eq("book_id", bookId)
      .order("release_year", { ascending: true });

    if (loadError) setError("Couldn't load the films: " + loadError.message);
    else setFilms((data ?? []) as Film[]);
    setLoaded(true);
  }, [bookId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function search() {
    const text = query.trim();
    if (!text) return;

    setSearching(true);
    setSearched(false);
    setError("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(`/api/films?q=${encodeURIComponent(text)}`, {
        headers: { Authorization: `Bearer ${session?.access_token ?? ""}` },
      });

      const json: { results?: Candidate[]; error?: string } = await response.json();

      if (!response.ok) throw new Error(json.error ?? "Search failed");

      setResults(json.results ?? []);
      setSearched(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Couldn't search right now.");
    } finally {
      setSearching(false);
    }
  }

  async function add(candidate: Candidate) {
    setError("");

    const { data, error: insertError } = await supabase
      .from("book_films")
      .insert({
        book_id: bookId,
        tmdb_id: candidate.tmdb_id,
        title: candidate.title.slice(0, 300),
        release_year: candidate.year,
        poster_path: candidate.poster_path,
        overview: candidate.overview || null,
      })
      .select(FILM_FIELDS)
      .single();

    if (insertError || !data) {
      setError(
        insertError?.code === "23505"
          ? "That film is already linked to this book."
          : (insertError?.message ?? "Couldn't add the film.")
      );
      return;
    }

    setFilms((current) => [...current, data as Film]);
    setResults([]);
    setSearched(false);
    setShowSearch(false);
  }

  async function remove(film: Film) {
    if (!window.confirm(`Remove "${film.title}" from this book? Your ticket details are deleted too.`)) {
      return;
    }

    const { error: deleteError } = await supabase
      .from("book_films")
      .delete()
      .eq("id", film.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setFilms((current) => current.filter((item) => item.id !== film.id));
  }

  if (!loaded) return null;

  return (
    <section className="mt-8 rounded-2xl border border-[#E5D8C5] bg-[#fffdf8] p-6">
      <h2 className="font-serif text-xl">🎬 Film version</h2>

      {films.length === 0 && !showSearch && (
        <p className="mt-2 text-sm text-[#806b55]">
          No film linked yet. Search to see if this book has a film version.
        </p>
      )}

      <div className="mt-4 space-y-4">
        {films.map((film) => (
          <FilmCard
            key={film.id}
            film={film}
            onSaved={(next) =>
              setFilms((current) => current.map((item) => (item.id === next.id ? next : item)))
            }
            onRemove={() => void remove(film)}
          />
        ))}
      </div>

      <div className="mt-4">
        {!showSearch ? (
          <button
            type="button"
            onClick={() => {
              setShowSearch(true);
              void search();
            }}
            className="rounded-full bg-[#725640] px-5 py-2 text-sm text-white hover:bg-[#5b4432]"
          >
            {films.length === 0 ? "Look for a film version" : "Look for another film"}
          </button>
        ) : (
          <div className="space-y-3 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-4">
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
                placeholder="Film title..."
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => void search()}
                disabled={searching || !query.trim()}
                className="rounded-xl bg-[#65795A] px-5 py-2 text-sm text-white disabled:opacity-50"
              >
                {searching ? "Searching..." : "Search"}
              </button>
            </div>

            {searched && results.length === 0 && (
              <p className="text-sm text-[#786956]">
                No films found. Try a shorter title.
              </p>
            )}

            {results.length > 0 && (
              <ul className="space-y-2">
                {results.map((candidate) => (
                  <li
                    key={candidate.tmdb_id}
                    className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-white p-2"
                  >
                    <BookThumb
                      title={candidate.title}
                      src={posterUrl(candidate.poster_path, "w185")}
                      className="h-20 w-14 shrink-0 rounded"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{candidate.title}</p>
                      <p className="text-xs text-[#8C7D6A]">
                        {candidate.year ?? "Year unknown"}
                        {candidate.based_on_book && (
                          <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-green-800">
                            based on a book
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void add(candidate)}
                      className="rounded-lg border border-[#DCCFBD] px-3 py-1 text-sm hover:bg-[#F0E8DB]"
                    >
                      This one
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <button type="button" onClick={() => setShowSearch(false)} className="text-sm underline">
              Close
            </button>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <p className="mt-4 text-[10px] text-[#9B8B78]">
        Film data from TMDB. This product uses the TMDB API but is not
        endorsed or certified by TMDB.
      </p>
    </section>
  );
}