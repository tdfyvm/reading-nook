"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { TITLE_FIELDS, posterFilter, posterSrc, type Title } from "@/lib/cinema";

const CASES = ["#141414", "#1B2A4F", "#5C1A1A", "#12482C", "#3A2A66", "#0B3D91", "#2B2B2B"];
const SHELVES = 4;
const PER_SHELF = 10;
const PER_UNIT = SHELVES * PER_SHELF;

function hash(text: string) {
  let value = 0;
  for (let i = 0; i < text.length; i++) value = (value * 31 + text.charCodeAt(i)) >>> 0;
  return value;
}

function Spine({ t }: { t: Title }) {
  const h = hash(t.id);

  return (
    <li className="group relative">
      <Link
        href={`/cinema/title/${t.id}`}
        aria-label={t.title}
        className="relative block w-4 overflow-hidden rounded-[2px] border border-black transition group-hover:-translate-y-1"
        style={{ height: 62 + (h % 4) * 6, backgroundColor: CASES[h % CASES.length] }}
      >
        <span className="absolute inset-x-0 top-0 h-2" style={{ backgroundColor: t.media_type === "movie" ? "#FFD500" : "#BFE3FF" }} />
        <span
          className="absolute inset-x-0 bottom-1 top-3 overflow-hidden text-center text-[8px] font-bold uppercase leading-none text-white"
          style={{ writingMode: "vertical-rl", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        >
          {t.title}
        </span>
      </Link>

      <div
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden w-32 -translate-x-1/2 rounded-md border-2 border-[#FFD500] bg-[#0B3D91] p-1.5 text-center shadow-xl group-hover:block group-focus-within:block"
      >
        <span className="block" style={{ filter: posterFilter(t.status) }}>
          <BookThumb title={t.title} src={posterSrc(t, "w185")} className="aspect-[2/3] w-full rounded" />
        </span>
        <p className="mt-1 text-[11px] font-bold leading-tight text-white">{t.title}</p>
        <p className="text-[10px] text-[#FFD500]">{t.release_year ?? ""}</p>
      </div>
    </li>
  );
}

function Unit({ list }: { list: Title[] }) {
  const rows = Array.from({ length: SHELVES }, (_, i) => list.slice(i * PER_SHELF, (i + 1) * PER_SHELF));

  return (
    <div className="rounded-md border-4 border-[#06265C] bg-[#0E4BB0] p-2 shadow-xl">
      {rows.map((row, index) => (
        <div key={index} className="mb-1 last:mb-0">
          <ul className="flex items-end gap-[2px] px-1" style={{ minHeight: 78 }}>
            {row.map((t) => (
              <Spine key={t.id} t={t} />
            ))}
          </ul>
          <div className="h-2 rounded-sm bg-[#FFD500] shadow-[0_4px_6px_rgba(0,0,0,0.5)]" />
        </div>
      ))}
    </div>
  );
}

function ShopContent() {
  const router = useRouter();
  const [titles, setTitles] = useState<Title[]>([]);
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
        .from("cinema_titles")
        .select(TITLE_FIELDS)
        .eq("owned", true);

      if (cancelled) return;
      if (loadError) setError("Couldn't load your vault: " + loadError.message);
      else setTitles((data ?? []) as Title[]);
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const units = useMemo(() => {
    const byTitle = (a: Title, b: Title) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });
    const sorted = [
      ...titles.filter((t) => t.media_type === "movie").sort(byTitle),
      ...titles.filter((t) => t.media_type === "tv").sort(byTitle),
    ];

    const count = Math.max(9, Math.ceil(sorted.length / PER_UNIT));
    return Array.from({ length: count }, (_, i) => sorted.slice(i * PER_UNIT, (i + 1) * PER_UNIT));
  }, [titles]);

  const back = units.slice(0, 3);
  const left = units.slice(3, 5);
  const right = units.slice(5, 7);
  const islands = units.slice(7);

  return (
    <main className="min-h-screen bg-[#06265C] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-6 mt-4 rounded-lg bg-[#FFD500] p-5 text-center text-[#0B3D91] shadow-xl">
          <p className="text-xs font-bold uppercase tracking-[0.4em]">Be kind, rewind</p>
          <h1 className="font-serif text-4xl font-extrabold uppercase tracking-wide">Blockbuster Video</h1>
          <p className="mt-1 text-sm font-medium">
            My personal vault · {titles.length} {titles.length === 1 ? "title" : "titles"} on the shelves
          </p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-200">{error}</p>}

        {loading ? (
          <p>Unlocking the store...</p>
        ) : (
          <div
            className="rounded-3xl border-4 border-[#FFD500] p-4 sm:p-6"
            style={{
              backgroundColor: "#0A2F73",
              backgroundImage: "radial-gradient(circle, rgba(255,213,0,0.18) 2px, transparent 2px)",
              backgroundSize: "26px 26px",
            }}
          >
            <p className="mb-2 text-center text-xs uppercase tracking-[0.4em] text-[#FFD500]">
              Films first (yellow tabs), then series (blue tabs) · hover a case to see the poster
            </p>

            <div className="grid gap-3 md:grid-cols-3">
              {back.map((list, i) => (
                <Unit key={i} list={list} />
              ))}
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-[1fr_1.5fr_1fr]">
              <div className="space-y-3">
                {left.map((list, i) => (
                  <Unit key={i} list={list} />
                ))}
              </div>

              <div className="grid content-start gap-4 sm:grid-cols-2">
                {islands.map((list, i) => (
                  <Unit key={i} list={list} />
                ))}
              </div>

              <div className="space-y-3">
                {right.map((list, i) => (
                  <Unit key={i} list={list} />
                ))}
              </div>
            </div>

            <div className="mx-auto mt-8 max-w-md rounded-t-xl border-4 border-b-0 border-[#FFD500] bg-[#0B3D91] p-3 text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-[#FFD500]">Check-out counter 🎬</p>
              <p className="text-[11px] opacity-80">Open a title to see it in your vault.</p>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#06265C] p-8 text-white">Loading...</main>}>
      <ShopContent />
    </Suspense>
  );
}