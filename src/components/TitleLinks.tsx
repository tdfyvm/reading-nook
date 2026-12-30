"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { formatDate } from "@/lib/films";

type Row = {
  key: string;
  icon: string;
  heading: string;
  detail: string;
  href: string;
  note?: string | null;
};

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

export default function TitleLinks({
  titleId,
  tmdbId,
  title,
  mediaType,
}: {
  titleId: string;
  tmdbId: number | null;
  title: string;
  mediaType: "movie" | "tv";
}) {
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const out: Row[] = [];

      // Chain Link
      const { data: chains } = await supabase
        .from("cinema_chain_links")
        .select("position, link_value, note, cinema_chains(name, link_type)")
        .eq("title_id", titleId);

      for (const r of (chains ?? []) as unknown as {
        position: number;
        link_value: string | null;
        note: string | null;
        cinema_chains: { name: string; link_type: string } | { name: string; link_type: string }[] | null;
      }[]) {
        const c = one(r.cinema_chains);
        if (!c) continue;
        out.push({
          key: `chain-${c.name}-${r.position}`,
          icon: "⛓️",
          heading: `Chain Link: ${c.name}`,
          detail: `Film ${r.position + 1} in the chain${
            r.link_value ? ` · reached through ${c.link_type}: ${r.link_value}` : ""
          }`,
          href: "/cinema/challenges/chains",
          note: r.note,
        });
      }

      // Alphabet
      const { data: letters } = await supabase
        .from("cinema_alphabet_entries")
        .select("letter, cinema_alphabets(name)")
        .eq("title_id", titleId);

      for (const r of (letters ?? []) as unknown as {
        letter: string;
        cinema_alphabets: { name: string } | { name: string }[] | null;
      }[]) {
        const a = one(r.cinema_alphabets);
        if (!a) continue;
        out.push({
          key: `alpha-${a.name}-${r.letter}`,
          icon: "🔤",
          heading: `Alphabet Challenge: ${a.name}`,
          detail: `Your film for the letter ${r.letter}`,
          href: "/cinema/challenges/alphabet",
        });
      }

      // Genre lists
      const { data: lists } = await supabase
        .from("cinema_genre_list_items")
        .select("cinema_genre_lists(genre)")
        .eq("title_id", titleId);

      for (const r of (lists ?? []) as unknown as {
        cinema_genre_lists: { genre: string } | { genre: string }[] | null;
      }[]) {
        const g = one(r.cinema_genre_lists);
        if (!g) continue;
        out.push({
          key: `genre-${g.genre}`,
          icon: "🗂️",
          heading: `Genre list: ${g.genre}`,
          detail: "On this genre list",
          href: "/cinema/challenges/genres",
        });
      }

      // Marathons
      const { data: marathons } = await supabase
        .from("cinema_marathon_titles")
        .select("cinema_marathons(marathon_date, status)")
        .eq("title_id", titleId);

      for (const r of (marathons ?? []) as unknown as {
        cinema_marathons:
          | { marathon_date: string; status: string }
          | { marathon_date: string; status: string }[]
          | null;
      }[]) {
        const m = one(r.cinema_marathons);
        if (!m) continue;
        out.push({
          key: `marathon-${m.marathon_date}`,
          icon: "🛋️",
          heading: `Marathon on ${formatDate(m.marathon_date)}`,
          detail: m.status === "ongoing" ? "Marathon running now" : "Completed marathon",
          href: "/cinema/challenges/marathons",
        });
      }

      // Oscars Death Race
      const { data: oscars } = await supabase
        .from("cinema_oscar_films")
        .select("seen, cinema_oscar_races(year, ceremony_date)")
        .or(tmdbId ? `title_id.eq.${titleId},tmdb_id.eq.${tmdbId}` : `title_id.eq.${titleId}`);

      for (const r of (oscars ?? []) as unknown as {
        seen: boolean;
        cinema_oscar_races:
          | { year: number; ceremony_date: string }
          | { year: number; ceremony_date: string }[]
          | null;
      }[]) {
        const race = one(r.cinema_oscar_races);
        if (!race) continue;
        out.push({
          key: `oscar-${race.year}`,
          icon: "🏆",
          heading: `${race.year} Oscars Death Race`,
          detail: `${r.seen ? "Ticked off" : "Still to watch"} · ceremony ${formatDate(race.ceremony_date)}`,
          href: "/cinema/challenges/oscars",
        });
      }

      // Wheels (matched by name)
      const { data: wheels } = await supabase.from("cinema_wheels").select("id, name, items");
      const lower = title.toLowerCase();

      for (const w of (wheels ?? []) as { id: string; name: string; items: string[] }[]) {
        const on = (w.items ?? []).some((item) => {
          const x = item.toLowerCase();
          return x === lower || x.startsWith(`${lower} (`);
        });
        if (on) {
          out.push({
            key: `wheel-${w.id}`,
            icon: "🎡",
            heading: `Wheel: ${w.name}`,
            detail: "On this wheel",
            href: "/cinema/challenges/wheels",
          });
        }
      }

      // Film clubs
      if (tmdbId) {
        const { data: clubs } = await supabase.rpc("get_film_club_links", {
          p_type: mediaType,
          p_tmdb: tmdbId,
        });

        for (const c of (clubs ?? []) as {
          club_id: string;
          club_name: string;
          status: string;
          watched_on: string | null;
          votes: number;
        }[]) {
          out.push({
            key: `club-${c.club_id}`,
            icon: "🍿",
            heading: `Film club: ${c.club_name}`,
            detail:
              c.status === "watchlist"
                ? `On the watchlist · ${c.votes} ${c.votes === 1 ? "vote" : "votes"}`
                : c.status === "current"
                  ? "The club's current watch"
                  : `Watched together${c.watched_on ? ` on ${formatDate(c.watched_on)}` : ""}`,
            href: `/cinema/clubs/${c.club_id}`,
          });
        }
      }

      // Book to screen
      if (tmdbId && mediaType === "movie") {
        const { data: adaptations } = await supabase
          .from("book_films")
          .select("book_id, books(title, author, status)")
          .eq("tmdb_id", tmdbId);

        for (const r of (adaptations ?? []) as unknown as {
          book_id: string;
          books:
            | { title: string; author: string; status: string }
            | { title: string; author: string; status: string }[]
            | null;
        }[]) {
          const b = one(r.books);
          if (!b) continue;
          out.push({
            key: `book-${r.book_id}`,
            icon: "📚",
            heading: `Based on the book “${b.title}”`,
            detail: `By ${b.author} · in your library as ${b.status}`,
            href: `/books/${r.book_id}`,
          });
        }
      }

      if (!cancelled) setRows(out);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [titleId, tmdbId, title, mediaType]);

  if (rows.length === 0) return null;

  return (
    <section className="mt-6 rounded-2xl border border-white/15 bg-white/5 p-5">
      <h2 className="font-serif text-xl">Linked to this title</h2>
      <ul className="mt-3 space-y-2">
        {rows.map((row) => (
          <li key={row.key}>
            <Link
              href={row.href}
              className="block rounded-xl bg-white/5 p-3 text-sm transition hover:bg-white/10"
            >
              <p className="font-medium">
                {row.icon} {row.heading}
              </p>
              <p className="text-xs opacity-70">{row.detail}</p>
              {row.note && (
                <p className="mt-2 whitespace-pre-wrap rounded-lg bg-black/20 p-2 text-xs italic opacity-90">
                  “{row.note}”
                </p>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}