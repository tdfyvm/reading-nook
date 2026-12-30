import { todayKey } from "@/lib/library";

export type MediaType = "movie" | "tv";
export type CinemaStatus = "watchlist" | "watching" | "seen" | "stopped";

export type Title = {
  id: string;
  media_type: MediaType;
  tmdb_id: number | null;
  title: string;
  release_year: number | null;
  poster_path: string | null;
  poster_url: string | null;
  overview: string | null;
  director: string | null;
  cast_names: string[];
  runtime_minutes: number | null;
  season_episodes: number[] | null;
  status: CinemaStatus;
  rating: number | null;
  watched_on: string | null;
  started_on: string | null;
  finished_on: string | null;
  favorite: boolean;
  owned: boolean;
  favorited_at: string | null;
  genres: string[];
  tmdb_rating: number | null;
};

export const TITLE_FIELDS =
  "id, media_type, tmdb_id, title, release_year, poster_path, poster_url, overview, director, cast_names, runtime_minutes, season_episodes, status, rating, watched_on, started_on, finished_on, favorite, owned, favorited_at, genres, tmdb_rating";

export const STATUS_OPTIONS: { value: CinemaStatus; label: string }[] = [
  { value: "seen", label: "Seen" },
  { value: "watching", label: "Currently watching" },
  { value: "watchlist", label: "Watchlist" },
  { value: "stopped", label: "Stopped watching" },
];

export function posterSrc(
  t: { poster_url: string | null; poster_path: string | null },
  size: "w185" | "w342" | "w500" = "w342"
) {
  if (t.poster_url && /^https:\/\//i.test(t.poster_url)) return t.poster_url;
  if (t.poster_path && /^\/[A-Za-z0-9_.-]+$/.test(t.poster_path)) {
    return `https://image.tmdb.org/t/p/${size}${t.poster_path}`;
  }
  return null;
}

// seen and stopped: colour, watching: half grey, watchlist: black and white
export function posterFilter(status: CinemaStatus) {
  if (status === "watchlist") return "grayscale(1) contrast(1.1) brightness(0.8)";
  if (status === "watching") return "grayscale(0.6)";
  if (status === "stopped") return "sepia(1) saturate(4) hue-rotate(-50deg) brightness(0.85)";
  return "none";
}

/** Dates to fill in automatically when the status changes (never overwrites). */
export function statusDates(
  type: MediaType,
  status: CinemaStatus,
  current: { watched_on: string | null; started_on: string | null; finished_on: string | null }
): Record<string, string> {
  const today = todayKey();
  const patch: Record<string, string> = {};

  if (type === "movie") {
    if (status === "seen" && !current.watched_on) patch.watched_on = today;
  } else {
    if (status === "watching" && !current.started_on) patch.started_on = today;
    if (status === "seen" && !current.finished_on) {
      patch.finished_on = current.started_on && current.started_on > today ? current.started_on : today;
    }
  }

  return patch;
}

export function seriesSummary(t: Title) {
  const eps = t.season_episodes ?? [];
  if (t.media_type !== "tv" || eps.length === 0) return "";
  const total = eps.reduce((sum, n) => sum + n, 0);
  return `${eps.length} ${eps.length === 1 ? "season" : "seasons"} · episodes per season: ${eps.join(", ")} (${total} in total)`;
}

/** The date you watched it (films) or finished it (series). */
export function viewDate(
  t: Pick<Title, "media_type" | "watched_on" | "finished_on" | "started_on">
) {
  return (t.media_type === "movie" ? t.watched_on : t.finished_on) ?? t.started_on ?? t.watched_on ?? null;
}