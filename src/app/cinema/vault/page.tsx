"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import CinemaSearch from "@/components/CinemaSearch";
import { STATUS_OPTIONS, TITLE_FIELDS, posterFilter, posterSrc, type CinemaStatus, type Title, viewDate } from "@/lib/cinema";

type Filter = "all" | CinemaStatus;

function VaultContent() {
  const router = useRouter();
  const [titles, setTitles] = useState<Title[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<"az" | "old" | "new">("az");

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
      .from("cinema_titles")
      .select(TITLE_FIELDS)
      .order("title", { ascending: true });

    if (loadError) setError("Couldn't load your vault: " + loadError.message);
    else setTitles((data ?? []) as Title[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

    const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = titles.filter(
      (t) => (filter === "all" || t.status === filter) && t.title.toLowerCase().includes(q)
    );
    const byTitle = (a: Title, b: Title) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });

    if (sort === "az") return list.sort(byTitle);

    const dir = sort === "old" ? 1 : -1;
    return list.sort((a, b) => {
      const da = viewDate(a);
      const db = viewDate(b);
      if (!da && !db) return byTitle(a, b);
      if (!da) return 1;
      if (!db) return -1;
      return da.localeCompare(db) * dir || byTitle(a, b);
    });
  }, [titles, filter, search, sort]);

  const count = (value: Filter) =>
    value === "all" ? titles.length : titles.filter((t) => t.status === value).length;

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">The Reading Nook Cinema</p>
          <h1 className="font-serif text-4xl">The Vault</h1>
          <p className="mt-1 text-sm opacity-80">Every film and series in your cinematic library.</p>
        </header>

        <div className="mb-4 flex flex-wrap gap-2">
          {([["all", "All"], ...STATUS_OPTIONS.map((o) => [o.value, o.label])] as [Filter, string][]).map(
            ([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
                className={`rounded-full border px-4 py-2 text-sm ${
                  filter === value
                    ? "border-[#E8B86A] bg-[#E8B86A] text-[#2B2024]"
                    : "border-white/20 hover:bg-white/10"
                }`}
              >
                {label} ({count(value)})
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => setAdding((current) => !current)}
            className="rounded-full bg-[#8E1F2F] px-4 py-2 text-sm text-white hover:bg-[#A62A3C]"
          >
            {adding ? "Close" : "+ Add"}
          </button>
        </div>

        {adding && (
          <div className="mb-6">
            <CinemaSearch onAdded={() => void load()} />
          </div>
        )}

        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Find a title..."
          className="mb-6 w-full max-w-sm rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm placeholder:text-white/50"
        />
             <select
       value={sort}
       onChange={(event) => setSort(event.target.value as "az" | "old" | "new")}
       aria-label="Sort order"
       className="mb-6 ml-3 rounded-full border border-white/20 bg-[#2A1E24] px-4 py-2 text-sm"
     >
       <option value="az">A to Z</option>
       <option value="old">Date: old to new</option>
       <option value="new">Date: new to old</option>
     </select>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        {loading ? (
          <p>Threading the projector...</p>
        ) : visible.length === 0 ? (
          <p className="text-sm italic opacity-70">
            {titles.length === 0 ? "Your vault is empty. Click + Add." : "Nothing here."}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-5">
            {visible.map((t) => (
              <Link key={t.id} href={`/cinema/title/${t.id}`} className="group block text-center">
                <div className="relative overflow-hidden rounded-lg border-2 border-white/20 shadow-lg transition group-hover:-translate-y-1">
                  <div style={{ filter: posterFilter(t.status) }}>
                    <BookThumb title={t.title} src={posterSrc(t)} className="aspect-[2/3] w-full" />
                  </div>
                  {t.favorite && <span className="absolute left-1 top-1 text-lg">⭐</span>}
                  <span className="absolute right-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] uppercase">
                    {t.media_type === "movie" ? "Film" : "Series"}
                  </span>
                </div>
                <p className="mt-2 truncate font-serif text-sm">{t.title}</p>
                <p className="text-xs opacity-60">{t.release_year ?? ""}</p>
              </Link>
            ))}
          </div>
        )}

        <p className="mt-10 text-[10px] opacity-50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </main>
  );
}

export default function VaultPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <VaultContent />
    </Suspense>
  );
}