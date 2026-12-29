"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import CinemaSearch from "@/components/CinemaSearch";
import { posterFilter, posterSrc, type CinemaStatus } from "@/lib/cinema";

type VaultTitle = {
  id: string;
  title: string;
  poster_path: string | null;
  poster_url: string | null;
  status: CinemaStatus;
  genres: string[];
};
type GenreList = { id: string; genre: string; titleIds: string[] };

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function ListBox({
  list,
  titles,
  onChanged,
}: {
  list: GenreList;
  titles: VaultTitle[];
  onChanged: () => void;
}) {
  const [pick, setPick] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  const inList = new Set(list.titleIds);
  const members = list.titleIds.flatMap((id) => titles.find((t) => t.id === id) ?? []);
  const options = titles
    .filter((t) => !inList.has(t.id))
    .sort((a, b) => {
      const ma = a.genres.some((g) => g.toLowerCase() === list.genre.toLowerCase()) ? 0 : 1;
      const mb = b.genres.some((g) => g.toLowerCase() === list.genre.toLowerCase()) ? 0 : 1;
      return ma - mb || a.title.localeCompare(b.title);
    });

  async function add() {
    if (!pick) return;
    setError("");
    const { error: insertError } = await supabase
      .from("cinema_genre_list_items")
      .insert({ list_id: list.id, title_id: pick });
    if (insertError) return setError(insertError.message);
    setPick("");
    onChanged();
  }

  async function removeItem(titleId: string) {
    const { error: deleteError } = await supabase
      .from("cinema_genre_list_items")
      .delete()
      .eq("list_id", list.id)
      .eq("title_id", titleId);
    if (deleteError) return setError(deleteError.message);
    onChanged();
  }

  async function removeList() {
    if (!window.confirm(`Delete the "${list.genre}" list? Your titles stay in the vault.`)) return;
    const { error: deleteError } = await supabase.from("cinema_genre_lists").delete().eq("id", list.id);
    if (deleteError) return setError(deleteError.message);
    onChanged();
  }

  const seen = members.filter((t) => t.status === "seen").length;

  return (
    <article className="rounded-2xl border border-white/10 bg-white/5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl capitalize">{list.genre}</h3>
          <p className="text-xs opacity-70">
            {members.length} {members.length === 1 ? "title" : "titles"} · {seen} seen
          </p>
        </div>
        <button type="button" onClick={() => void removeList()} className="text-xs text-red-300 underline">
          Delete list
        </button>
      </div>

      {members.length === 0 ? (
        <p className="mt-3 text-sm italic opacity-70">Empty. Add something below.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
          {members.map((t) => (
            <li key={t.id} className="text-center">
              <Link href={`/cinema/title/${t.id}`} title={t.title}>
                <span className="block" style={{ filter: posterFilter(t.status) }}>
                  <BookThumb title={t.title} src={posterSrc(t, "w185")} className="aspect-[2/3] w-full rounded-md shadow" />
                </span>
              </Link>
              <button type="button" onClick={() => void removeItem(t.id)} className="mt-1 text-[10px] underline opacity-70">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex gap-2">
        <select value={pick} onChange={(e) => setPick(e.target.value)} className={inputClass}>
          <option value="">Add from my vault (matching genre first)...</option>
          {options.slice(0, 400).map((t) => (
            <option key={t.id} value={t.id}>{t.title}</option>
          ))}
        </select>
        <button type="button" onClick={() => void add()} disabled={!pick} className="rounded-xl bg-[#E8B86A] px-4 py-2 text-sm text-[#2B2024] disabled:opacity-50">
          Add
        </button>
      </div>

      <button type="button" onClick={() => setSearching((c) => !c)} className="mt-3 text-sm underline">
        {searching ? "Close search" : "Search for a new title"}
      </button>

      {searching && (
        <div className="mt-3">
          <p className="mb-2 text-xs opacity-70">
            New titles go into your vault first. Then pick them in the dropdown above.
          </p>
          <CinemaSearch onAdded={onChanged} />
        </div>
      )}

      {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
    </article>
  );
}

function GenresContent() {
  const router = useRouter();
  const [lists, setLists] = useState<GenreList[]>([]);
  const [titles, setTitles] = useState<VaultTitle[]>([]);
  const [genre, setGenre] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data: t } = await supabase
      .from("cinema_titles")
      .select("id, title, poster_path, poster_url, status, genres")
      .order("title", { ascending: true });
    setTitles((t ?? []) as VaultTitle[]);

    const { data: l, error: listError } = await supabase
      .from("cinema_genre_lists")
      .select("id, genre")
      .order("genre", { ascending: true });
    if (listError) setError("Couldn't load your lists: " + listError.message);

    const { data: items } = await supabase.from("cinema_genre_list_items").select("list_id, title_id");

    setLists(
      (l ?? []).map((row) => ({
        id: row.id as string,
        genre: row.genre as string,
        titleIds: (items ?? []).filter((i) => i.list_id === row.id).map((i) => i.title_id as string),
      }))
    );
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = genre.trim();
    if (!name) return;

    setError("");
    const { error: insertError } = await supabase.from("cinema_genre_lists").insert({ genre: name.slice(0, 60) });

    if (insertError) {
      setError(insertError.code === "23505" ? "You already have a list for that genre." : insertError.message);
      return;
    }

    setGenre("");
    await load();
  }

  const suggestions = [...new Set(titles.flatMap((t) => t.genres))].sort();

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema/challenges" className="text-sm underline">← Back to challenges</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">Challenge no. 2</p>
          <h1 className="font-serif text-4xl">Genre Lists</h1>
          <p className="mt-1 text-sm opacity-80">One list per genre. Seen titles are in colour, the rest in black and white.</p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        <form onSubmit={create} className="mb-8 flex max-w-lg gap-2">
          <input
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            list="cinema-genres"
            maxLength={60}
            placeholder="New genre list, e.g. Horror"
            className={inputClass}
          />
          <button type="submit" disabled={!genre.trim()} className="rounded-xl bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
            Add list
          </button>
          <datalist id="cinema-genres">
            {suggestions.map((g) => <option key={g} value={g} />)}
          </datalist>
        </form>

        {loading ? (
          <p>Sorting the shelves...</p>
        ) : lists.length === 0 ? (
          <p className="text-sm italic opacity-70">No lists yet. Start with a genre you love.</p>
        ) : (
          <div className="space-y-5">
            {lists.map((l) => (
              <ListBox key={l.id} list={l} titles={titles} onChanged={() => void load()} />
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

export default function CinemaGenreListsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <GenresContent />
    </Suspense>
  );
}