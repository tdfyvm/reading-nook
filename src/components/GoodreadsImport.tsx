"use client";

import { useState, type ChangeEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Status = "Read" | "Reading" | "Want to read";

type ParsedBook = {
  key: string;
  title: string;
  author: string;
  status: Status;
  rating: number;
  notes: string | null;
  totalPages: number | null;
  version: string | null;
  dateRead: string | null;
  readCount: number;
};

const MAX_ROWS = 3000;
const CHUNK = 100;

export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];

    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

export function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function mapStatus(shelf: string): Status {
  if (shelf === "read") return "Read";
  if (shelf === "currently-reading") return "Reading";
  return "Want to read";
}

function mapVersion(binding: string): string | null {
  const value = binding.toLowerCase();
  if (!value) return null;
  if (/kindle|ebook|e-book|nook/.test(value)) return "Ebook";
  if (/audio/.test(value)) return "Audiobook";
  if (/paperback|hardcover|mass market|board|library binding|spiral/.test(value)) {
    return "Physical copy";
  }
  return null;
}

function mapDate(value: string): string | null {
  const match = value.trim().match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function convert(rows: string[][]): ParsedBook[] | null {
  const header = rows[0]?.map((name) => name.trim());
  if (!header || !header.includes("Title") || !header.includes("Exclusive Shelf")) {
    return null;
  }

  const index = (name: string) => header.indexOf(name);
  const get = (row: string[], name: string) => {
    const i = index(name);
    return i >= 0 ? (row[i] ?? "").trim() : "";
  };

  const books: ParsedBook[] = [];

  for (const row of rows.slice(1)) {
    const title = get(row, "Title");
    if (!title) continue;

    const author = get(row, "Author") || "Unknown author";
    const rating = Math.min(5, Math.max(0, Math.round(Number(get(row, "My Rating")) || 0)));
    const pages = Number(get(row, "Number of Pages"));
    const review = get(row, "My Review")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .trim();

    books.push({
      key: `${normalize(title)}|${normalize(author)}`,
      title: title.slice(0, 300),
      author: author.slice(0, 300),
      status: mapStatus(get(row, "Exclusive Shelf")),
      rating,
      notes: review ? review.slice(0, 5000) : null,
      totalPages: Number.isInteger(pages) && pages > 0 ? pages : null,
      version: mapVersion(get(row, "Binding")),
      dateRead: mapDate(get(row, "Date Read")),
      readCount: Math.max(
        1,
        Math.floor(Number(get(row, "Read Count")) || 1)
      )
    });
  }

  return books;
}

export default function GoodreadsImport() {
  const [books, setBooks] = useState<ParsedBook[] | null>(null);
  const [existingBooks, setExistingBooks] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setResult("");
    setBooks(null);

    if (file.size > 10 * 1024 * 1024) {
      setError("That file is too large. A Goodreads export is normally well under 10 MB.");
      return;
    }

    const rows = parseCsv(await file.text());
    const parsed = convert(rows);

    if (!parsed) {
      setError(
        "This doesn't look like a Goodreads export. Use the CSV from My Books → Import and export → Export Library."
      );
      return;
    }

    if (parsed.length === 0) {
      setError("No books were found in that file.");
      return;
    }

    if (parsed.length > MAX_ROWS) {
      setError(`That file has more than ${MAX_ROWS} books. Please contact me to import it in parts.`);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please log in again.");
      return;
    }

    const { data: mine, error: mineError } = await supabase
      .from("books")
      .select("id, title, author")
      .eq("owner_id", user.id);

    if (mineError) {
      setError("Couldn't check your library: " + mineError.message);
      return;
    }

    setExistingBooks(
  new Map<string, string>(
    (mine ?? []).map((book) => [
      `${normalize(book.title)}|${normalize(book.author)}`,
      book.id,
    ])
  )
);
  setBooks(parsed);
}

  const uniqueBooks = Array.from(
  (books ?? []).reduce((map, book) => {
    const existing = map.get(book.key);

    if (!existing || book.readCount > existing.readCount) {
      map.set(book.key, book);
    }

    return map;
  }, new Map<string, ParsedBook>()).values()
);

const fresh = uniqueBooks.filter(
  (book) => !existingBooks.has(book.key)
);

const skipped = uniqueBooks.length - fresh.length;

  
  async function runImport() {
    if (busy || !books?.length) return;

    setBusy(true);
    setError("");
    setResult("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please log in again.");
      setBusy(false);
      return;
    }

    let imported = 0;
    let readingsAdded = 0;

    // Start with the IDs of books already in the library.
    const bookIds = new Map(existingBooks);

    // Update Goodreads read counts for books already in the library.
for (const book of uniqueBooks) {
  const existingId = existingBooks.get(book.key);

  if (!existingId) continue;

  const { error: updateError } = await supabase
    .from("books")
    .update({ goodreads_read_count: book.readCount })
    .eq("id", existingId)
    .eq("owner_id", user.id);

  if (updateError) {
    setError(
      `Couldn't update Goodreads read count for ${book.title}: ${updateError.message}`
    );
    setBusy(false);
    setProgress("");
    return;
  }
}

    // Add only genuinely new books.
    for (let start = 0; start < fresh.length; start += CHUNK) {
      const chunk = fresh.slice(start, start + CHUNK);

      setProgress(
        `Adding books ${Math.min(start + CHUNK, fresh.length)} of ${fresh.length}...`
      );

      const withIds = chunk.map((book) => ({
        book,
        id: crypto.randomUUID(),
      }));

      const { error: bookError } = await supabase.from("books").insert(
        withIds.map(({ book, id }) => ({
          id,
          owner_id: user.id,
          title: book.title,
          author: book.author,
          status: book.status,
          rating: book.rating,
          notes: book.notes,
          total_pages: book.totalPages,
          current_page:
            book.status === "Read" && book.totalPages
              ? book.totalPages
              : 0,
          reading_version: book.version,
          goodreads_read_count: book.readCount,
        }))
      );

      if (bookError) {
        setError(
          `Stopped after ${imported} books: ${bookError.message}. You can select the file again to continue safely.`
        );
        setBusy(false);
        setProgress("");
        return;
      }

      for (const { book, id } of withIds) {
        bookIds.set(book.key, id);
      }

      imported += chunk.length;
    }

    // Collect every finished reading date from the original CSV,
    // including multiple rows for the same book.
    const candidates = new Map<
      string,
      {
        book_id: string;
        owner_id: string;
        start_date: string;
        end_date: string;
      }
    >();

    for (const book of books) {
      if (book.status !== "Read" || !book.dateRead) continue;

      const bookId = bookIds.get(book.key);
      if (!bookId) continue;

      const key = `${bookId}|${book.dateRead}`;

      candidates.set(key, {
        book_id: bookId,
        owner_id: user.id,
        start_date: book.dateRead,
        end_date: book.dateRead,
      });
    }

    const candidateReadings = Array.from(candidates.values());
    const bookIdList = Array.from(
      new Set(candidateReadings.map((reading) => reading.book_id))
    );

    // Find reading dates that are already saved.
    const existingReadingKeys = new Set<string>();

    for (let start = 0; start < bookIdList.length; start += CHUNK) {
      const idChunk = bookIdList.slice(start, start + CHUNK);

      setProgress(
        `Checking reading dates ${Math.min(start + CHUNK, bookIdList.length)} of ${bookIdList.length} books...`
      );

      const { data: savedReadings, error: savedError } = await supabase
        .from("book_readings")
        .select("book_id, start_date, end_date")
        .eq("owner_id", user.id)
        .in("book_id", idChunk);

      if (savedError) {
        setError("Couldn't check existing reading dates: " + savedError.message);
        setBusy(false);
        setProgress("");
        return;
      }

      for (const reading of savedReadings ?? []) {
        existingReadingKeys.add(
          `${reading.book_id}|${reading.start_date}`
        );
      }
    }

    // Insert only reading dates that aren't already registered.
    const missingReadings = candidateReadings.filter(
      (reading) =>
        !existingReadingKeys.has(
          `${reading.book_id}|${reading.start_date}`
        )
    );

    for (let start = 0; start < missingReadings.length; start += CHUNK) {
      const chunk = missingReadings.slice(start, start + CHUNK);

      setProgress(
        `Adding reading dates ${Math.min(start + CHUNK, missingReadings.length)} of ${missingReadings.length}...`
      );

      const { error: readingError } = await supabase
        .from("book_readings")
        .insert(chunk);

      if (readingError) {
        setError(
          `Books added: ${imported}. Reading dates added: ${readingsAdded}. Couldn't save more reading dates: ${readingError.message}. You can import the file again safely.`
        );
        setBusy(false);
        setProgress("");
        return;
      }

      readingsAdded += chunk.length;
    }

    setBusy(false);
    setProgress("");
    setBooks(null);
    setResult(
      `Done! ${imported} new books and ${readingsAdded} new reading periods were added.`
    );
  }


  const counts = {
    Read: fresh.filter((b) => b.status === "Read").length,
    Reading: fresh.filter((b) => b.status === "Reading").length,
    "Want to read": fresh.filter((b) => b.status === "Want to read").length,
  };
  const withDates = (books ?? []).filter(
    (b) => b.status === "Read" && b.dateRead
  ).length;

  return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
      <h2 className="font-serif text-2xl">Import from Goodreads</h2>
      <p className="mt-2 text-sm text-[#786956]">
        On goodreads.com, open <strong>My Books → Import and export → Export
        Library</strong>, then choose the downloaded CSV file here. The file is
        read in your browser and nothing is uploaded until you confirm.
      </p>

      <input
        type="file"
        accept=".csv,text/csv"
        onChange={(event) => void onFile(event)}
        disabled={busy}
        className="mt-4 block w-full text-sm"
      />

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {books && (
        <div className="mt-5 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-4 text-sm">
          <p>
            Found <strong>{books.length}</strong> books.{" "}
            <strong>{fresh.length}</strong> will be added
            {skipped > 0 && `, ${skipped} skipped (already in your library or repeated in the file)`}.
          </p>

          {books.length > 0 && (
            <>
              <ul className="mt-3 space-y-1 text-[#756B5D]">
                <li>Read: {counts.Read}</li>
                <li>Currently reading: {counts.Reading}</li>
                <li>Want to read: {counts["Want to read"]}</li>
              </ul>
              <p className="mt-3 text-xs text-[#8C7D6A]">
                {withDates} finished books have a read date and will appear on
                your calendar. Reviews are saved as your notes. Covers are
                looked up automatically on your homepage afterwards.
              </p>

              <button
                type="button"
                onClick={() => void runImport()}
                disabled={busy}
                className="mt-4 rounded-full bg-[#65795A] px-5 py-3 text-white hover:bg-[#536849] disabled:opacity-50"
              >
                {busy 
                ? progress || "Importing..." 
                : `Import ${fresh.length} new books and update ${skipped} existing books`}
              </button>
            </>
          )}
        </div>
      )}

      {result && (
        <p role="status" className="mt-4 text-sm text-green-800">
          {result}{" "}
          <Link href="/" className="underline">
            Go to my bookshelf
          </Link>
        </p>
      )}
    </section>
  );
}