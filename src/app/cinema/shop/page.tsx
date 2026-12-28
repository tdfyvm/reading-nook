"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { TITLE_FIELDS, posterFilter, posterSrc, type Title } from "@/lib/cinema";

const PER_SHELF = 7;

function chunk<T>(list: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function Aisle({ label, list }: { label: string; list: Title[] }) {
  if (list.length === 0) return null;

  return (
    <section className="mb-10">
      <div className="mb-3 inline-block -rotate-1 rounded bg-[#FFD500] px-5 py-1 font-serif text-lg font-bold uppercase tracking-wider text-[#0B3D91] shadow-md">
        {label} ({list.length})
      </div>

      <div className="space-y-5 rounded-lg border-4 border-[#06265C] bg-[#0E4BB0] p-4 shadow-xl">
        {chunk(list, PER_SHELF).map((row, index) => (
          <div key={index}>
            <ul className="grid grid-cols-7 items-end gap-2 px-1">
              {row.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/cinema/title/${t.id}`}
                    title={t.title}
                    className="block rounded-sm border-2 border-black bg-black p-[2px] shadow-md transition hover:-translate-y-2"
                  >
                    <span className="mb-[2px] block h-1.5 bg-[#222]" aria-hidden="true" />
                    <span className="block" style={{ filter: posterFilter(t.status) }}>
                      <BookThumb title={t.title} src={posterSrc(t, "w185")} className="aspect-[2/3] w-full" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-1 h-3 rounded-sm bg-[#FFD500] shadow-[0_6px_8px_rgba(0,0,0,0.5)]" />
          </div>
        ))}
      </div>
    </section>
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
        .eq("owned", true)
        .order("title", { ascending: true });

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

  return (
    <main className="min-h-screen bg-[#082A66] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-8 mt-4 rounded-lg bg-[#FFD500] p-5 text-center text-[#0B3D91] shadow-xl">
          <p className="text-xs font-bold uppercase tracking-[0.4em]">Be kind, rewind</p>
          <h1 className="font-serif text-4xl font-extrabold uppercase tracking-wide">Video Club</h1>
          <p className="mt-1 text-sm font-medium">
            My personal vault · {titles.length} {titles.length === 1 ? "title" : "titles"} on the shelves
          </p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-200">{error}</p>}

        {loading ? (
          <p>Unlocking the shop...</p>
        ) : titles.length === 0 ? (
          <p className="text-sm italic opacity-80">
            The shelves are empty. Open a film or series in the vault and tick &quot;I own this physically&quot;.
          </p>
        ) : (
          <>
            <Aisle label="Films" list={titles.filter((t) => t.media_type === "movie")} />
            <Aisle label="Series" list={titles.filter((t) => t.media_type === "tv")} />
          </>
        )}
      </div>
    </main>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#082A66] p-8 text-white">Loading...</main>}>
      <ShopContent />
    </Suspense>
  );
}