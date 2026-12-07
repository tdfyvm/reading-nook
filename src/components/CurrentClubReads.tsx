"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { formatDate } from "@/lib/challenges";

type ClubRead = {
  club_book_id: string;
  club_id: string;
  club_name: string;
  title: string;
  author: string | null;
  cover_id: number | null;
  started_on: string | null;
  ends_on: string | null;
  my_book_id: string | null;
};

export default function CurrentClubReads() {
  const [reads, setReads] = useState<ClubRead[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data, error } = await supabase.rpc("get_my_current_club_reads");
      if (cancelled || error) return;
      setReads((data ?? []) as ClubRead[]);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  if (reads.length === 0) return null;

  return (
    <section className="mb-10 rounded-2xl border border-[#E4D9C8] bg-white/70 p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-serif text-2xl">Reading with my book clubs</h3>
        <Link href="/book-clubs" className="text-sm underline">
          All clubs
        </Link>
      </div>

      <div className="mt-4 flex gap-4 overflow-x-auto pb-2">
        {reads.map((read) => (
          <article
            key={read.club_book_id}
            className="flex w-72 shrink-0 gap-3 rounded-xl border border-[#EBE2D5] bg-[#FAF5ED] p-3"
          >
            <BookThumb
              title={read.title}
              src={
                read.cover_id
                  ? `https://covers.openlibrary.org/b/id/${read.cover_id}-M.jpg`
                  : null
              }
              className="h-28 w-20 shrink-0 rounded shadow"
            />

            <div className="min-w-0 flex-1">
              <Link
                href={`/book-clubs/${read.club_id}`}
                className="text-xs font-medium uppercase tracking-wider text-[#8C7D6A] hover:underline"
              >
                {read.club_name}
              </Link>
              <p className="mt-1 font-serif text-lg leading-snug">{read.title}</p>
              {read.author && (
                <p className="text-sm text-[#75634D]">{read.author}</p>
              )}

              <p className="mt-1 text-xs text-[#8C7D6A]">
                {read.started_on && `Started ${formatDate(read.started_on)}`}
                {read.started_on && read.ends_on && " · "}
                {read.ends_on && `ends ${formatDate(read.ends_on)}`}
              </p>

              <div className="mt-2 text-xs">
                {read.my_book_id ? (
                  <Link href={`/books/${read.my_book_id}`} className="underline">
                    Open in my library
                  </Link>
                ) : (
                  <Link href={`/book-clubs/${read.club_id}`} className="underline">
                    Add to my library
                  </Link>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}