export type Film = {
  id: string;
  book_id: string;
  tmdb_id: number;
  title: string;
  release_year: number | null;
  poster_path: string | null;
  overview: string | null;
  watched: boolean;
  watched_on: string | null;
  place: string | null;
  rating: number | null;
  notes: string | null;
};

export const FILM_FIELDS =
  "id, book_id, tmdb_id, title, release_year, poster_path, overview, watched, watched_on, place, rating, notes";

export function posterUrl(path: string | null, size: "w185" | "w342" = "w342") {
  return path && /^\/[A-Za-z0-9_.-]+$/.test(path)
    ? `https://image.tmdb.org/t/p/${size}${path}`
    : null;
}

export function letterboxdUrl(tmdbId: number) {
  return `https://letterboxd.com/tmdb/${tmdbId}`;
}

export function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}