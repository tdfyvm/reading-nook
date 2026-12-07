"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { FILM_FIELDS, formatDate, letterboxdUrl, posterUrl, type Film } from "@/lib/films";

type Row = Film & { books: { title: string; author: string } | { title: string; author: string }[] | null };

type Filter = "all" | "seen" | "unseen";

function bookOf(row: Row) {
  return Array.isArray(row.books) ? row.books[0] : row.books;
}

function FilmsContent() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error: loadError } = await supabase
        .from("book_films")
        .select(`${FILM_FIELDS}, books(title, author)`)
        .eq("owner_id", user.id)
        .order("title", { ascending: true });

      if (cancelled) return;

      if (loadError) setError("Couldn't load your films: " + loadError.message);
      else setRows((data ?? []) as unknown as Row[]);
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const seen = rows.filter((row) => row.watched).length;

  const visible = useMemo(
    () =>
      rows.filter((row) =>
        filter === "all" ? true : filter === "seen" ? row.watched : !row.watched
      ),
    [rows, filter]
  );

  return (
    <main className="min-h-screen bg-[#2A1E1A] px-4 py-10 text-[#453B32] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-sm text-[#E8D9C0] hover:underline">
          ← Back to my bookshelf
        </Link>

        <div className="relative mt-6 overflow-hidden rounded-3xl bg-[#FBEFD9] shadow-2xl">
          <span aria-hidden="true" className="absolute -left-4 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full bg-[#2A1E1A]" />
          <span aria-hidden="true" className="absolute -right-4 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full bg-[#2A1E1A]" />
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-2 bg-[repeating-linear-gradient(90deg,#B3402F_0_16px,#FBEFD9_16px_32px)]" />
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2 bg-[repeating-linear-gradient(90deg,#B3402F_0_16px,#FBEFD9_16px_32px)]" />

          <div className="px-6 pb-10 pt-12 sm:px-12">
            <p className="text-center text-2xl tracking-[0.5em]" aria-hidden="true">
              🎬 🍿 🎟️ 🎞️ 🎭
            </p>

            <header className="mt-4 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.4em] text-[#B3402F]">
                The Reading Nook Cinema
              </p>
              <h1 className="mt-2 font-serif text-4xl sm:text-5xl">Book to screen</h1>
              <p className="mt-2 text-sm text-[#786956]">
                Films based on the books in your library. Seen films are in
                colour, the rest wait in black and white.
              </p>
              <p className="mt-3 inline-block rounded-full border-2 border-dashed border-[#B3402F] px-4 py-1 text-sm font-bold uppercase tracking-widest text-[#B3402F]">
                Admit one · {seen} of {rows.length} seen
              </p>
            </header>

            <div className="my-8 border-t-4 border-dotted border-[#D8B98F]" />

            <div className="mb-6 flex flex-wrap justify-center gap-2">
              {(
                [
                  ["all", `All (${rows.length})`],
                  ["seen", `Seen (${seen})`],
                  ["unseen", `Not seen (${rows.length - seen})`],
                ] as [Filter, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  aria-pressed={filter === value}
                  className={`rounded-full border px-4 py-2 text-sm ${
                    filter === value
                      ? "border-[#B3402F] bg-[#B3402F] text-white"
                      : "border-[#D8B98F] bg-white/60 hover:bg-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {error && (
              <p role="alert" className="mb-4 text-center text-sm text-red-700">
                {error}
              </p>
            )}

            {loading ? (
              <p className="text-center">Dimming the lights...</p>
            ) : visible.length === 0 ? (
              <p className="text-center text-sm italic text-[#786956]">
                {rows.length === 0
                  ? "No films yet. Open a book and click “Look for a film version”."
                  : "Nothing here."}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
                {visible.map((row) => {
                  const book = bookOf(row);

                  return (
                    <article key={row.id} className="text-center">
                      <Link href={`/books/${row.book_id}`} className="block">
                        <div className="relative">
                          <BookThumb
                            title={row.title}
                            src={posterUrl(row.poster_path)}
                            className={`aspect-[2/3] w-full rounded-lg border-4 border-white shadow-lg ${
                              row.watched ? "" : "grayscale"
                            }`}
                          />
                          {row.watched ? (
                            <span className="absolute right-1 top-1 rounded-md bg-[#B3402F] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                              Seen ✓
                            </span>
                          ) : (
                            <span className="absolute right-1 top-1 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                              🎟️ To see
                            </span>
                          )}
                        </div>
                      </Link>

                      <p className="mt-2 font-serif text-base leading-snug">{row.title}</p>
                      <p className="text-xs text-[#786956]">
                        {row.release_year ?? ""}
                        {book && ` · from “${book.title}”`}
                      </p>
                      {row.watched && row.watched_on && (
                        <p className="text-xs text-[#B3402F]">
                          Watched {formatDate(row.watched_on)}
                        </p>
                      )}
                      <a
                        href={letterboxdUrl(row.tmdb_id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs underline"
                      >
                        Letterboxd ↗
                      </a>
                    </article>
                  );
                })}
              </div>
            )}

            <p className="mt-10 text-center text-[10px] text-[#9B8B78]">
              This product uses the TMDB API but is not endorsed or certified
              by TMDB.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function FilmsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#2A1E1A] p-8 text-[#E8D9C0]">
          Dimming the lights...
        </main>
      }
    >
      <FilmsContent />
    </Suspense>
  );
}