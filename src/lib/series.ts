import { supabase } from "@/lib/supabase";

export type ShelfState = "active" | "paused" | "dnf";

export type SeriesStatus =
  | "reading"
  | "caught-up"
  | "to-read"
  | "finished"
  | "paused"
  | "dnf";

export type SeriesBook = {
  id: string;
  title: string;
  author: string;
  status: string;
  cover_id: number | null;
  custom_cover_url: string | null;
  series_id: string;
  series_position: number | null;
};

export type SeriesSummary = {
  id: string;
  name: string;
  author: string | null;
  total_books: number | null;
  marked_finished: boolean;
  started_on: string | null;
  finished_on: string | null;
  books: SeriesBook[];
  readCount: number;
  goal: number;
  status: SeriesStatus;
  shelf_state: ShelfState;
  complete: boolean;
  unread: number;
  startDate: string | null;
  finishDate: string | null;
};

export function normalizeName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// Goodreads titles look like "Fourth Wing (The Empyrean, #1)"
export function parseSeriesFromTitle(
  title: string
): { name: string; position: number } | null {
  const match = title.match(/\(([^()]*?),?\s*#(\d+(?:\.\d+)?)\)\s*$/);
  if (!match) return null;

  const name = match[1].trim();
  const position = Number(match[2]);

  if (!name || !Number.isFinite(position) || position > 9999) return null;
  return { name, position };
}

export function coverSrc(book: {
  cover_id: number | null;
  custom_cover_url: string | null;
}) {
  if (book.custom_cover_url) return book.custom_cover_url;
  if (book.cover_id != null && book.cover_id > 0) {
    return `https://covers.openlibrary.org/b/id/${book.cover_id}-M.jpg`;
  }
  return null;
}

function inOrder(a: SeriesBook, b: SeriesBook) {
  if (a.series_position == null && b.series_position == null) {
    return a.title.localeCompare(b.title, undefined, { numeric: true });
  }
  if (a.series_position == null) return 1;
  if (b.series_position == null) return -1;
  return a.series_position - b.series_position;
}

type Reading = { book_id: string; start_date: string; end_date: string | null };

export async function loadSeries(): Promise<{
  userId: string | null;
  summaries: SeriesSummary[];
  error: string;
}> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { userId: null, summaries: [], error: "" };

  const { data: seriesRows, error: seriesError } = await supabase
    .from("book_series")
    .select("id, name, author, total_books, marked_finished, shelf_state, started_on, finished_on")
    .eq("owner_id", user.id)
    .order("name", { ascending: true });

  if (seriesError) {
    return { userId: user.id, summaries: [], error: seriesError.message };
  }

  const { data: bookRows, error: bookError } = await supabase
    .from("books")
    .select("id, title, author, status, cover_id, custom_cover_url, series_id, series_position")
    .eq("owner_id", user.id)
    .not("series_id", "is", null);

  if (bookError) {
    return { userId: user.id, summaries: [], error: bookError.message };
  }

  const books = (bookRows ?? []) as SeriesBook[];
  const ids = books.map((book) => book.id);
  const readings: Reading[] = [];

  for (let i = 0; i < ids.length; i += 100) {
    const { data, error: readingError } = await supabase
      .from("book_readings")
      .select("book_id, start_date, end_date")
      .in("book_id", ids.slice(i, i + 100));

    if (readingError) {
      return { userId: user.id, summaries: [], error: readingError.message };
    }

    readings.push(...((data ?? []) as Reading[]));
  }

  const summaries = (seriesRows ?? []).map((row) => {
    const own = books.filter((book) => book.series_id === row.id).sort(inOrder);
    const ownIds = new Set(own.map((book) => book.id));
    const own_readings = readings.filter((reading) => ownIds.has(reading.book_id));

        const readCount = own.filter(
      (book) => book.status === "Read" || book.status === "Rereading"
    ).length;
    const unread = own.filter(
      (book) => book.status === "Want to read" || book.status === "Reading"
    ).length;
    const started = own.some((book) => book.status !== "Want to read");
    const total = row.total_books as number | null;
    const shelf = ((row.shelf_state as string | null) ?? "active") as ShelfState;

    const complete =
      Boolean(row.marked_finished) ||
      (total != null && own.length > 0 && readCount >= total);

    let status: SeriesStatus;
    if (shelf !== "active") status = shelf;
    else if (complete) status = "finished";
    else if (!started) status = "to-read";
    else if (unread === 0 && readCount > 0) status = "caught-up";
    else status = "reading";

    const starts = own_readings.map((reading) => reading.start_date).sort();
    const ends = own_readings
      .map((reading) => reading.end_date)
      .filter((value): value is string => Boolean(value))
      .sort();

    return {
      id: row.id as string,
      name: row.name as string,
      author: row.author as string | null,
      total_books: total,
      marked_finished: Boolean(row.marked_finished),
      started_on: row.started_on as string | null,
      finished_on: row.finished_on as string | null,
      books: own,
      readCount,
      goal: total ?? own.length,
      status,
      shelf_state: shelf,
      complete,
      unread,
      startDate: (row.started_on as string | null) ?? starts[0] ?? null,
      finishDate: complete
        ? ((row.finished_on as string | null) ?? ends[ends.length - 1] ?? null)
        : null,
    } satisfies SeriesSummary;
  });

  return { userId: user.id, summaries, error: "" };
}