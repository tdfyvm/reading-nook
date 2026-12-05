"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { formatDate } from "@/lib/challenges";

type Reader = {
  user_id: string;
  username: string | null;
  is_you: boolean;
  rating: number;
  notes: string | null;
  readings: { start_date: string; end_date: string }[];
};

type ChallengeBook = {
  key: string;
  title: string;
  author: string;
  cover_id: number | null;
  custom_cover_url: string | null;
  total_pages: number | null;
  genre: string | null;
  latest_end: string;
  readers: Reader[];
};

function BookCover({ book }: { book: ChallengeBook }) {
  const [failed, setFailed] = useState(false);

  const src = book.custom_cover_url
    ? book.custom_cover_url
    : book.cover_id != null && book.cover_id > 0
      ? `https://covers.openlibrary.org/b/id/${book.cover_id}-M.jpg`
      : null;

  return (
    <div className="flex h-44 items-center justify-center overflow-hidden rounded-xl bg-[#E8DDCC]">
      {src && !failed ? (
        <img
          src={src}
          alt={`Cover of ${book.title}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="p-4 text-center font-serif text-lg text-[#554536]">
          {book.title}
        </span>
      )}
    </div>
  );
}

export default function ChallengeBooks({
  challengeId,
  refreshKey,
}: {
  challengeId: string;
  refreshKey: number;
}) {
  const [books, setBooks] = useState<ChallengeBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data, error: loadError } = await supabase.rpc(
        "get_challenge_books",
        { p_challenge_id: challengeId }
      );

      if (cancelled) return;

      if (loadError) {
        setError("Couldn't load the books: " + loadError.message);
      } else {
        setError("");
        setBooks((data ?? []) as ChallengeBook[]);
      }
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [challengeId, refreshKey]);

  return (
    <section className="mt-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
      <h2 className="font-serif text-2xl">Books read ({books.length})</h2>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="mt-4 text-sm">Loading books...</p>
      ) : books.length === 0 ? (
        <p className="mt-4 text-sm italic text-[#786956]">
          No books yet. Books with a reading end date inside these dates appear
          here, together with those other readers choose to share.
        </p>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {books.map((book) => (
            <article
              key={book.key}
              className="rounded-2xl border border-[#EBE2D5] bg-[#FAF5ED] p-4"
            >
              <BookCover book={book} />

              <h3 className="mt-3 font-serif text-lg leading-snug">{book.title}</h3>
              <p className="text-sm text-[#75634D]">{book.author}</p>

              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {book.genre && (
                  <span className="rounded-full bg-[#E8E1D4] px-3 py-1 text-[#75634D]">
                    {book.genre}
                  </span>
                )}
                {book.total_pages && (
                  <span className="rounded-full bg-[#E8E1D4] px-3 py-1 text-[#75634D]">
                    {book.total_pages} pages
                  </span>
                )}
              </div>

              <ul className="mt-4 space-y-3 border-t border-[#E9E0D2] pt-3">
                {book.readers.map((reader) => (
                  <li key={reader.user_id} className="text-sm">
                    <p className="font-medium">
                      {reader.username ?? "A reader"}
                      {reader.is_you && (
                        <span className="ml-1 text-xs font-normal text-[#8C7D6A]">
                          (you)
                        </span>
                      )}
                      {reader.rating > 0 && (
                        <span className="ml-2 text-xs font-normal text-[#AA8650]">
                          ★ {reader.rating}
                        </span>
                      )}
                    </p>

                    {reader.readings.map((reading, index) => (
                      <p key={index} className="text-xs text-[#8C7D6A]">
                        {reading.start_date === reading.end_date
                          ? formatDate(reading.end_date)
                          : `${formatDate(reading.start_date)} → ${formatDate(reading.end_date)}`}
                      </p>
                    ))}

                    {reader.notes && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs underline">
                          Notes
                        </summary>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[#756B5D]">
                          {reader.notes}
                        </p>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}