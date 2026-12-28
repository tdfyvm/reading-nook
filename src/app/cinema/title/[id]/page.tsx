"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import StarRating from "@/components/StarRating";
import {
  STATUS_OPTIONS,
  TITLE_FIELDS,
  posterFilter,
  posterSrc,
  seriesSummary,
  statusDates,
  type CinemaStatus,
  type Title,
} from "@/lib/cinema";
import { letterboxdUrl } from "@/lib/films";
import { isHttpsUrl } from "@/lib/library";

const inputClass =
  "w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function TitleContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const [t, setT] = useState<Title | null>(null);
  const [rating, setRating] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);

  const [eTitle, setETitle] = useState("");
  const [eYear, setEYear] = useState("");
  const [eDirector, setEDirector] = useState("");
  const [eCast, setECast] = useState("");
  const [eRuntime, setERuntime] = useState("");
  const [eEpisodes, setEEpisodes] = useState("");
  const [ePlot, setEPlot] = useState("");
  const [ePoster, setEPoster] = useState("");

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data } = await supabase.from("cinema_titles").select(TITLE_FIELDS).eq("id", id).maybeSingle();

    if (data) {
      setT(data as Title);
      setRating((data.rating as number | null) ?? 0);
    }
    setLoading(false);
  }, [id, router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(patch: Record<string, unknown>, done = "") {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");

    const { data, error: updateError } = await supabase
      .from("cinema_titles")
      .update(patch)
      .eq("id", id)
      .select(TITLE_FIELDS)
      .single();

    setBusy(false);

    if (updateError || !data) {
      setError(updateError?.message ?? "Couldn't save.");
      return false;
    }

    setT(data as Title);
    if (done) setMessage(done);
    return true;
  }

  function startEdit() {
    if (!t) return;
    setETitle(t.title);
    setEYear(t.release_year == null ? "" : String(t.release_year));
    setEDirector(t.director ?? "");
    setECast(t.cast_names.join(", "));
    setERuntime(t.runtime_minutes == null ? "" : String(t.runtime_minutes));
    setEEpisodes((t.season_episodes ?? []).join(", "));
    setEPlot(t.overview ?? "");
    setEPoster(t.poster_url ?? "");
    setError("");
    setMessage("");
    setEditing(true);
  }

  async function saveDetails() {
    const title = eTitle.trim();
    const year = eYear.trim() === "" ? null : Number(eYear);
    const runtime = eRuntime.trim() === "" ? null : Number(eRuntime);
    const poster = ePoster.trim();
    const cast = eCast.split(",").map((n) => n.trim()).filter(Boolean).slice(0, 12);
    const episodes = eEpisodes.split(",").map((n) => n.trim()).filter(Boolean).map(Number);

    if (!title) return setError("Please enter a title.");
    if (year !== null && (!Number.isInteger(year) || year < 1880 || year > 2200)) {
      return setError("The year must be a whole number like 1999.");
    }
    if (runtime !== null && (!Number.isInteger(runtime) || runtime < 1 || runtime > 2000)) {
      return setError("The length must be a whole number of minutes.");
    }
    if (episodes.some((n) => !Number.isInteger(n) || n < 1 || n > 1000) || episodes.length > 100) {
      return setError("Episodes per season must be whole numbers separated by commas, like 8, 10, 10.");
    }
    if (poster && !isHttpsUrl(poster)) return setError("The poster link must start with https://");

    const ok = await save(
      {
        title: title.slice(0, 300),
        release_year: year,
        director: eDirector.trim().slice(0, 300) || null,
        cast_names: cast,
        runtime_minutes: runtime,
        season_episodes: t?.media_type === "tv" && episodes.length > 0 ? episodes : null,
        overview: ePlot.trim().slice(0, 3000) || null,
        poster_url: poster || null,
      },
      "Details saved."
    );

    if (ok) setEditing(false);
  }

  async function changeStatus(next: CinemaStatus) {
    if (!t) return;
    await save({ status: next, ...statusDates(t.media_type, next, t) });
  }

  async function remove() {
    if (!t || !window.confirm(`Remove "${t.title}" from your vault?`)) return;

    const { error: deleteError } = await supabase.from("cinema_titles").delete().eq("id", id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    router.push("/cinema/vault");
  }

  if (loading) return <main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>;

  if (!t) {
    return (
      <main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">
        <p>We couldn&apos;t find this title.</p>
        <Link href="/cinema/vault" className="mt-4 inline-block underline">Back to the vault</Link>
      </main>
    );
  }

  const isTv = t.media_type === "tv";

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema/vault" className="text-sm underline">← Back to the vault</Link>

        <div className="mt-6 grid gap-8 md:grid-cols-[20rem_1fr]">
          <div>
            <div
              className="overflow-hidden rounded-xl border-4 border-white/20 shadow-2xl transition duration-700"
              style={{ filter: posterFilter(t.status) }}
            >
              <BookThumb title={t.title} src={posterSrc(t, "w500")} className="aspect-[2/3] w-full" />
            </div>
            <p className="mt-2 text-center text-xs opacity-70">
              {t.status === "watchlist" && "Black and white until you start watching"}
              {t.status === "watching" && "Grey while you're watching"}
              {(t.status === "seen" || t.status === "stopped") && "In full colour"}
            </p>
          </div>

          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#E8B86A]">{isTv ? "Series" : "Film"}</p>
                <h1 className="font-serif text-4xl leading-tight">{t.title}</h1>
                <p className="mt-1 text-sm opacity-80">{t.release_year ?? "Year unknown"}</p>
              </div>
                  {t.owned && <p className="mt-1 text-xs text-[#E8B86A]">📀 I own this physically</p>}
              <button
                type="button"
                onClick={() => void save({ favorite: !t.favorite }, t.favorite ? "Removed from the big screen." : "On the big screen! If you already had 5, the oldest one made room.")}
                disabled={busy}
                aria-pressed={t.favorite}
                aria-label={t.favorite ? "Remove from favourites" : "Add to favourites"}
                className={`text-4xl transition hover:scale-110 disabled:opacity-50 ${t.favorite ? "" : "opacity-40 grayscale"}`}
              >
                ⭐
              </button>
            </div>

            {error && <p role="alert" className="mt-3 rounded-lg bg-red-100 p-2 text-sm text-red-800">{error}</p>}
            {message && <p role="status" className="mt-3 rounded-lg bg-green-100 p-2 text-sm text-green-800">{message}</p>}

            <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="opacity-60">{isTv ? "Created by" : "Director"}</dt>
                <dd>{t.director || "Not filled in"}</dd>
              </div>
              <div>
                <dt className="opacity-60">Main cast</dt>
                <dd>{t.cast_names.length > 0 ? t.cast_names.join(", ") : "Not filled in"}</dd>
              </div>
              <div>
                <dt className="opacity-60">{isTv ? "Seasons and episodes" : "Length"}</dt>
                <dd>
                  {isTv
                    ? seriesSummary(t) || "Not filled in"
                    : t.runtime_minutes
                      ? `${Math.floor(t.runtime_minutes / 60)}h ${String(t.runtime_minutes % 60).padStart(2, "0")}m`
                      : "Not filled in"}
                  {isTv && t.runtime_minutes ? ` · ${t.runtime_minutes} min per episode` : ""}
                </dd>
              </div>
            </dl>

            <h2 className="mt-5 font-serif text-xl">Storyline</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 opacity-90">
              {t.overview || "No summary yet."}
            </p>

            <section className="mt-6 rounded-2xl border border-white/15 bg-white/5 p-5">
              <h2 className="font-serif text-xl">My viewing</h2>

              <label className="mt-3 block text-sm">
                Status
                <select
                  value={t.status}
                  onChange={(event) => void changeStatus(event.target.value as CinemaStatus)}
                  disabled={busy}
                  className={`mt-1 sm:max-w-xs ${inputClass}`}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>

                            <label className="mt-4 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={t.owned}
                  onChange={(event) =>
                    void save(
                      { owned: event.target.checked },
                      event.target.checked ? "Marked as owned." : "Marked as not owned."
                    )
                  }
                  disabled={busy}
                  className="accent-[#E8B86A]"
                />
                I own this physically (DVD, Blu-ray...)
              </label>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {!isTv ? (
                  <label className="block text-sm">
                    Watched on
                    <input
                      type="date"
                      value={t.watched_on ?? ""}
                      onChange={(event) => void save({ watched_on: event.target.value || null })}
                      className={`mt-1 ${inputClass}`}
                    />
                  </label>
                ) : (
                  <>
                    <label className="block text-sm">
                      Started on
                      <input
                        type="date"
                        value={t.started_on ?? ""}
                        onChange={(event) => void save({ started_on: event.target.value || null })}
                        className={`mt-1 ${inputClass}`}
                      />
                    </label>
                    <label className="block text-sm">
                      Finished on
                      <input
                        type="date"
                        value={t.finished_on ?? ""}
                        min={t.started_on ?? undefined}
                        onChange={(event) => void save({ finished_on: event.target.value || null })}
                        className={`mt-1 ${inputClass}`}
                      />
                    </label>
                  </>
                )}
              </div>

              <div className="mt-4">
                <p className="mb-1 text-sm">My rating</p>
                <div className="rounded-xl bg-[#FBF3DF] p-3 text-[#2B2024]">
                  <StarRating value={rating} onChange={setRating} />
                </div>
                {rating !== (t.rating ?? 0) && (
                  <button
                    type="button"
                    onClick={() => void save({ rating: rating > 0 ? rating : null }, "Rating saved.")}
                    disabled={busy}
                    className="mt-2 rounded-full bg-[#8E1F2F] px-4 py-2 text-sm text-white disabled:opacity-50"
                  >
                    Save rating
                  </button>
                )}
              </div>
            </section>

            <div className="mt-5 flex flex-wrap gap-4 text-sm">
              {!isTv && t.tmdb_id && (
                <a href={letterboxdUrl(t.tmdb_id)} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#2C3440] px-4 py-2 text-white">
                  Letterboxd ↗
                </a>
              )}
              <button type="button" onClick={startEdit} className="underline">Edit details</button>
              <button type="button" onClick={() => void remove()} className="text-red-300 underline">Remove</button>
            </div>

            {editing && (
              <div className="mt-5 space-y-3 rounded-2xl bg-white/95 p-5 text-[#2B2024]">
                <h2 className="font-serif text-xl">Edit details</h2>
                <label className="block text-sm">Title<input value={eTitle} onChange={(e) => setETitle(e.target.value)} className={`mt-1 ${inputClass}`} /></label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">Year<input value={eYear} onChange={(e) => setEYear(e.target.value)} className={`mt-1 ${inputClass}`} /></label>
                  <label className="block text-sm">{isTv ? "Minutes per episode" : "Length in minutes"}<input value={eRuntime} onChange={(e) => setERuntime(e.target.value)} className={`mt-1 ${inputClass}`} /></label>
                </div>
                <label className="block text-sm">{isTv ? "Created by" : "Director"}<input value={eDirector} onChange={(e) => setEDirector(e.target.value)} className={`mt-1 ${inputClass}`} /></label>
                <label className="block text-sm">Main cast (comma separated)<input value={eCast} onChange={(e) => setECast(e.target.value)} className={`mt-1 ${inputClass}`} /></label>
                {isTv && (
                  <label className="block text-sm">Episodes per season (comma separated, like 8, 10, 10)<input value={eEpisodes} onChange={(e) => setEEpisodes(e.target.value)} className={`mt-1 ${inputClass}`} /></label>
                )}
                <label className="block text-sm">Storyline<textarea value={ePlot} onChange={(e) => setEPlot(e.target.value)} rows={4} className={`mt-1 ${inputClass}`} /></label>
                <label className="block text-sm">Poster link (https, optional)<input type="url" value={ePoster} onChange={(e) => setEPoster(e.target.value)} className={`mt-1 ${inputClass}`} /></label>
                <div className="flex gap-3">
                  <button type="button" onClick={() => void saveDetails()} disabled={busy} className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">Save</button>
                  <button type="button" onClick={() => setEditing(false)} className="rounded-full border border-[#D8CCBA] px-5 py-2 text-sm">Cancel</button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="mt-10 text-[10px] opacity-50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </main>
  );
}

export default function TitlePage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <TitleContent />
    </Suspense>
  );
}