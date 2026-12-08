export const SESSION_FIELDS =
  "id, book_id, started_at, ended_at, duration_seconds, start_page, end_page";

type BookBit = { title: string; author: string };

export type Session = {
  id: string;
  book_id: string | null;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  start_page: number | null;
  end_page: number | null;
  books?: BookBit | BookBit[] | null;
};

export function bookOf(session: Session): BookBit | null {
  const value = session.books;
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

export function clock(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

export function formatDuration(seconds: number) {
  const t = Math.round(seconds);
  if (t < 60) return `${t}s`;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m} min`;
}

export function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function pagesRead(s: { start_page: number | null; end_page: number | null }) {
  return s.start_page !== null && s.end_page !== null ? s.end_page - s.start_page : null;
}