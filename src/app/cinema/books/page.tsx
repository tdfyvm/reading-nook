"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { normalizeKey } from "@/lib/library";
import { posterUrl } from "@/lib/films";

type Linked = {
  book_id: string;
  films: { title: string; poster_path: string | null }[];
  title: string;
  author: string;
  status: string;
};

type Plain = { id: string; title: string; author: string; status: string };

type Candidate = {
  tmdb_id: number;
  title: string;
  year: number | null;
  poster_path: string | null;
  overview: string;
  based_on_book: boolean;
};

type Proposal = { book: Plain; film: Candidate };

const SPINES = ["#8E4B3A", "#5F7A64", "#B58A3C", "#6C5B8E", "#A85C6B", "#4F7A88", "#B0654E"];
const PER_SHELF = 14;
const SCANNED_KEY = "reading-nook-film-scanned";

function hash(text: string) {
  let value = 0;
  for (let i = 0; i < text.length; i++) value = (value * 31 + text.charCodeAt(i)) >>> 0;
  return value;
}

function cleanTitle(title: string) {
  return title.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

function BooksContent() {
  const router = useRouter();
  const [linked, setLinked] = useState<Linked[]>([]);
  const [library, setLibrary] = useState<Plain[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState("");
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const stopRef = useRef(false);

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
      .from("book_films")
      .select("book_id, title, poster_path, books(title, author, status)");

    if (loadError) setError("Couldn't load your adaptations: " + loadError.message);

    const map = new Map<string, Linked>();

    for (const row of (data ?? []) as unknown as {
      book_id: string;
      title: string;
      poster_path: string | null;
      books: { title: string; author: string; status: string } | { title: string; author: string; status: string }[] | null;
    }[]) {
      const book = Array.isArray(row.books) ? row.books[0] : row.books;
      if (!book) continue;

      const entry = map.get(row.book_id) ?? {
        book_id: row.book_id,
        films: [],
        title: book.title,
        author: book.author,
        status: book.status,
      };
      entry.films.push({ title: row.title, poster_path: row.poster_path });
      map.set(row.book_id, entry);
    }

    setLinked([...map.values()].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" })));

    const { data: books } = await supabase.from("books").select("id, title, author, status").limit(3000);
    setLibrary((books ?? []) as Plain[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const shelves = useMemo(() => {
    const out: Linked[][] = [];
    for (let i = 0; i < linked.length; i += PER_SHELF) out.push(linked.slice(i, i + PER_SHELF));
    return out;
  }, [linked]);

  async function scan(fresh: boolean) {
    stopRef.current = false;
    setScanning(true);
    setError("");
    setMessage("");
    setProposals([]);

    let scanned = new Set<string>();
    if (!fresh) {
      try {
        scanned = new Set(JSON.parse(window.localStorage.getItem(SCANNED_KEY) ?? "[]") as string[]);
      } catch {
        scanned = new Set();
      }
    }

    const linkedIds = new Set(linked.map((l) => l.book_id));
    const todo = library.filter((b) => !linkedIds.has(b.id) && !scanned.has(b.id));

    if (todo.length === 0) {
      setScanning(false);
      setMessage("Nothing new to scan. Use “Scan everything again” to start over.");
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const found: Proposal[] = [];
    let index = 0;

    for (const book of todo) {
      if (stopRef.current) break;
      index++;
      setProgress(`Checking ${index} of ${todo.length}...`);

      try {
        const response = await fetch(`/api/films?q=${encodeURIComponent(cleanTitle(book.title))}`, {
          headers: { Authorization: `Bearer ${session?.access_token ?? ""}` },
        });

        if (response.status === 429) {
          setError("The film database asked us to slow down. Wait a minute and scan again. Results so far are kept.");
          break;
        }

        if (response.ok) {
          const json: { results?: Candidate[] } = await response.json();
          const match = (json.results ?? []).find(
            (c) => c.based_on_book && normalizeKey(c.title) === normalizeKey(cleanTitle(book.title))
          );
          if (match) found.push({ book, film: match });
        }

        scanned.add(book.id);
      } catch {
        // Skip and carry on
      }

      await new Promise((resolve) => setTimeout(resolve, 350));
    }

    try {
      window.localStorage.setItem(SCANNED_KEY, JSON.stringify([...scanned]));
    } catch {
      // ignore
    }

    setScanning(false);
    setProgress("");
    setProposals(found);
    setPicked(new Set(found.map((p) => `${p.book.id}-${p.film.tmdb_id}`)));
    setMessage(
      found.length > 0
        ? `Found ${found.length} possible ${found.length === 1 ? "adaptation" : "adaptations"}. Untick any that are wrong.`
        : "No new adaptations found."
    );
  }

  async function linkPicked() {
    const rows = proposals
      .filter((p) => picked.has(`${p.book.id}-${p.film.tmdb_id}`))
      .map((p) => ({
        book_id: p.book.id,
        tmdb_id: p.film.tmdb_id,
        title: p.film.title.slice(0, 300),
        release_year: p.film.year,
        poster_path: p.film.poster_path,
        overview: p.film.overview || null,
      }));

    if (rows.length === 0) return;

    setSaving(true);
    setError("");

    const { error: saveError } = await supabase
      .from("book_films")
      .upsert(rows, { onConflict: "book_id,tmdb_id", ignoreDuplicates: true });

    setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setMessage(`${rows.length} adaptations linked.`);
    setProposals([]);
    await load();
  }

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">The Reading Nook Cinema</p>
          <h1 className="font-serif text-4xl">Book to screen</h1>
          <p className="mt-1 text-sm opacity-80">
            Books from your library that became a film. Books you&apos;ve read glow. Click a book to open it.
          </p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
        {message && <p role="status" className="mb-4 text-sm text-green-300">{message}</p>}

        {loading ? (
          <p>Dusting the shelves...</p>
        ) : linked.length === 0 ? (
          <p className="mb-8 text-sm italic opacity-70">
            No adaptations yet. Link films on your book pages, or run the scan below.
          </p>
        ) : (
          <div className="mb-8 rounded-t-[1.5rem] border-4 border-[#3A2414] bg-[#24160D] p-3 shadow-2xl">
            {shelves.map((row, index) => (
              <div key={index} className="mb-3 last:mb-0">
                <ul className="flex items-end gap-1 px-2" style={{ minHeight: 150 }}>
                  {row.map((book) => {
                    const read = book.status === "Read";
                    const height = 110 + (hash(book.book_id) % 5) * 10;

                    return (
                      <li key={book.book_id}>
                        <Link
                          href={`/books/${book.book_id}`}
                          title={`${book.title} → ${book.films.map((f) => f.title).join(", ")}`}
                          aria-label={`Open ${book.title}`}
                          className="relative flex w-9 items-center justify-center overflow-hidden rounded-sm border border-black/40 text-[11px] font-semibold text-white transition hover:-translate-y-2"
                          style={{
                            height,
                            backgroundColor: SPINES[hash(book.title) % SPINES.length],
                            opacity: read ? 1 : 0.6,
                            boxShadow: read
                              ? "0 0 14px 4px rgba(255,214,120,0.9), 0 0 0 2px #FFE9A8"
                              : "2px 2px 0 rgba(0,0,0,0.4)",
                          }}
                        >
                          <span
                            className="overflow-hidden text-ellipsis whitespace-nowrap font-serif"
                            style={{ writingMode: "vertical-rl", maxHeight: height - 14 }}
                          >
                            {book.title}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <div className="h-3 rounded-sm bg-[#6B4A2F]" />
              </div>
            ))}
          </div>
        )}

        <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
          <h2 className="font-serif text-2xl">Search for adaptations</h2>
          <p className="mt-2 text-sm opacity-80">
            Checks the books in your library that have no film yet. It only proposes films that TMDB tags as
            based on a book and whose title matches. Nothing is linked until you confirm. Books not in your
            library can&apos;t be found, so add them to your library first (as Want to read).
          </p>

          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void scan(false)}
              disabled={scanning || loading}
              className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50"
            >
              {scanning ? progress : "Scan my library"}
            </button>
            {scanning && (
              <button
                type="button"
                onClick={() => {
                  stopRef.current = true;
                }}
                className="rounded-full border border-white/20 px-5 py-2 text-sm"
              >
                Stop
              </button>
            )}
            {!scanning && (
              <button type="button" onClick={() => void scan(true)} className="text-sm underline">
                Scan everything again
              </button>
            )}
          </div>

          {proposals.length > 0 && (
            <div className="mt-5">
              <ul className="space-y-2">
                {proposals.map((p) => {
                  const id = `${p.book.id}-${p.film.tmdb_id}`;

                  return (
                    <li key={id} className="flex items-center gap-3 rounded-xl bg-white/5 p-2">
                      <input
                        type="checkbox"
                        checked={picked.has(id)}
                        onChange={() =>
                          setPicked((current) => {
                            const next = new Set(current);
                            if (next.has(id)) next.delete(id);
                            else next.add(id);
                            return next;
                          })
                        }
                        aria-label={`Link ${p.film.title}`}
                        className="h-5 w-5 accent-[#E8B86A]"
                      />
                      <BookThumb
                        title={p.film.title}
                        src={posterUrl(p.film.poster_path, "w185")}
                        className="h-16 w-11 shrink-0 rounded"
                      />
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="truncate font-medium">{p.film.title}</p>
                        <p className="truncate text-xs opacity-70">
                          {p.film.year ?? "year unknown"} · from your book “{p.book.title}” by {p.book.author}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <button
                type="button"
                onClick={() => void linkPicked()}
                disabled={saving || picked.size === 0}
                className="mt-4 rounded-full bg-[#E8B86A] px-5 py-2 text-sm font-medium text-[#2B2024] disabled:opacity-50"
              >
                {saving ? "Linking..." : `Link ${picked.size} adaptations`}
              </button>
            </div>
          )}
        </section>

        <p className="mt-10 text-[10px] opacity-50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </main>
  );
}

export default function BooksToScreenPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <BooksContent />
    </Suspense>
  );
}