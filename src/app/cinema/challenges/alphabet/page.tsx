"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import CinemaSearch from "@/components/CinemaSearch";
import Confetti from "@/components/Confetti";
import { posterFilter, posterSrc, type CinemaStatus } from "@/lib/cinema";

type VTitle = {
  id: string;
  title: string;
  poster_path: string | null;
  poster_url: string | null;
  status: CinemaStatus;
  release_year: number | null;
};
type Alphabet = { id: string; name: string };
type Entry = { alphabet_id: string; letter: string; title_id: string };

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const COLORS = ["#F7A8B8", "#FBD38D", "#FFF1A8", "#B5E3B0", "#A8DADC", "#C3B1FF", "#F9B4E3", "#FFC9A3"];
const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function firstLetter(title: string, skipArticles: boolean) {
  let t = title.trim();
  if (skipArticles) t = t.replace(/^(the|a|an)\s+/i, "");
  const c = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : "#";
}

function AlphabetContent() {
  const router = useRouter();
  const [alphabets, setAlphabets] = useState<Alphabet[]>([]);
  const [selected, setSelected] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [titles, setTitles] = useState<VTitle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [skipArticles, setSkipArticles] = useState(true);

  const [openLetter, setOpenLetter] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [pickId, setPickId] = useState("");
  const [searching, setSearching] = useState(false);
  const [celebrate, setCelebrate] = useState(false);

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data: a, error: aError } = await supabase
      .from("cinema_alphabets")
      .select("id, name")
      .order("created_at", { ascending: false });
    if (aError) setError("Couldn't load your alphabets: " + aError.message);

    const list = (a ?? []) as Alphabet[];
    setAlphabets(list);
    setSelected((current) => (list.some((x) => x.id === current) ? current : (list[0]?.id ?? "")));

    const { data: e } = await supabase.from("cinema_alphabet_entries").select("alphabet_id, letter, title_id");
    setEntries((e ?? []) as Entry[]);

    const { data: t } = await supabase
      .from("cinema_titles")
      .select("id, title, poster_path, poster_url, status, release_year")
      .eq("media_type", "movie")
      .order("title", { ascending: true });
    setTitles((t ?? []) as VTitle[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const byId = useMemo(() => new Map(titles.map((t) => [t.id, t])), [titles]);
  const mine = entries.filter((e) => e.alphabet_id === selected);
  const byLetter = new Map(mine.map((e) => [e.letter, e]));
  const filled = mine.filter((e) => byId.has(e.title_id)).length;
  const seen = mine.filter((e) => byId.get(e.title_id)?.status === "seen").length;
  const percent = Math.round((seen / 26) * 100);

  useEffect(() => {
    if (!selected || seen < 26) return;
    const key = `reading-nook-alphabet-done:${selected}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
    } catch {
      return;
    }
    setCelebrate(true);
  }, [seen, selected]);

  async function createAlphabet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    setError("");

    const { data, error: insertError } = await supabase
      .from("cinema_alphabets")
      .insert({ name: name.trim().slice(0, 80) })
      .select("id")
      .single();

    if (insertError || !data) return setError(insertError?.message ?? "Couldn't create it.");

    setName("");
    setSelected(data.id as string);
    await load();
    setSelected(data.id as string);
  }

  async function fill() {
    if (!openLetter || !pickId || !selected) return;
    setError("");

    const { error: insertError } = await supabase
      .from("cinema_alphabet_entries")
      .insert({ alphabet_id: selected, letter: openLetter, title_id: pickId });

    if (insertError) return setError(insertError.message);

    setOpenLetter(null);
    setPickId("");
    setSearching(false);
    await load();
  }

  async function clear(letter: string) {
    const { error: deleteError } = await supabase
      .from("cinema_alphabet_entries")
      .delete()
      .eq("alphabet_id", selected)
      .eq("letter", letter);
    if (deleteError) return setError(deleteError.message);
    await load();
  }

  async function removeAlphabet() {
    const current = alphabets.find((a) => a.id === selected);
    if (!current || !window.confirm(`Delete "${current.name}"? Your films stay in the vault.`)) return;

    const { error: deleteError } = await supabase.from("cinema_alphabets").delete().eq("id", selected);
    if (deleteError) return setError(deleteError.message);
    await load();
  }

  const usedIds = new Set(mine.map((e) => e.title_id));
  const options = openLetter
    ? titles.filter((t) => !usedIds.has(t.id) && (showAll || firstLetter(t.title, skipArticles) === openLetter))
    : [];

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <Confetti active={celebrate} onDone={() => setCelebrate(false)} />

      <div className="mx-auto max-w-5xl">
        <Link href="/cinema/challenges" className="text-sm underline">← Back to challenges</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">Challenge no. 5</p>
          <h1 className="font-serif text-4xl">Alphabet Challenge</h1>
          <p className="mt-1 text-sm opacity-80">One film for every letter. Seen films light up in colour.</p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        <form onSubmit={createAlphabet} className="mb-6 flex max-w-lg gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="New alphabet, e.g. Summer 2027" className={inputClass} />
          <button type="submit" disabled={!name.trim()} className="rounded-xl bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
            Create
          </button>
        </form>

        {loading ? (
          <p>Printing the letters...</p>
        ) : alphabets.length === 0 ? (
          <p className="text-sm italic opacity-70">No alphabet yet. Create one above.</p>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <select
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                aria-label="Choose an alphabet"
                className="rounded-xl border border-white/20 bg-[#2A1E24] px-4 py-2 text-sm"
              >
                {alphabets.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={skipArticles} onChange={(e) => setSkipArticles(e.target.checked)} className="accent-[#E8B86A]" />
                Ignore &quot;The&quot;, &quot;A&quot; and &quot;An&quot;
              </label>
              <button type="button" onClick={() => void removeAlphabet()} className="text-xs text-red-300 underline">
                Delete this alphabet
              </button>
            </div>

            <div className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm">
                <strong>{seen}</strong> of 26 seen · {filled} letters filled
              </p>
              <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-[#E8B86A] transition-all" style={{ width: `${percent}%` }} />
              </div>
            </div>

            <ul className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {LETTERS.map((letter, i) => {
                const entry = byLetter.get(letter);
                const t = entry ? byId.get(entry.title_id) : undefined;

                return (
                  <li key={letter} className="flex items-stretch gap-2">
                    <div
                      className="flex aspect-[2/3] w-1/2 items-center justify-center rounded-2xl border-4 border-white font-serif text-7xl font-black text-white shadow-lg"
                      style={{
                        backgroundColor: COLORS[i % COLORS.length],
                        transform: `rotate(${i % 2 === 0 ? -3 : 3}deg)`,
                        textShadow: "0 3px 0 rgba(0,0,0,0.25)",
                      }}
                      aria-hidden="true"
                    >
                      {letter}
                    </div>

                    <div className="w-1/2">
                      {t ? (
                        <>
                          <Link href={`/cinema/title/${t.id}`} title={t.title} className="relative block">
                            <span className="block overflow-hidden rounded-lg border-2 border-white/30 shadow-lg" style={{ filter: posterFilter(t.status) }}>
                              <BookThumb title={t.title} src={posterSrc(t, "w342")} className="aspect-[2/3] w-full" />
                            </span>
                            {t.status === "seen" && (
                              <span className="absolute right-1 top-1 rounded bg-[#8E1F2F] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                Seen ✓
                              </span>
                            )}
                          </Link>
                          <p className="mt-1 truncate text-xs">{t.title}</p>
                          <button type="button" onClick={() => void clear(letter)} className="text-[10px] underline opacity-70">
                            Change
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenLetter(letter);
                            setPickId("");
                            setShowAll(false);
                            setSearching(false);
                            setError("");
                          }}
                          aria-label={`Choose a film for the letter ${letter}`}
                          className="flex aspect-[2/3] w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#E8B86A] text-[#E8B86A] transition hover:bg-white/5"
                        >
                          <span className="text-3xl">＋</span>
                          <span className="text-xs">Pick a film</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <p className="mt-10 text-[10px] opacity-50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>

      {openLetter && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4" onClick={() => setOpenLetter(null)}>
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="my-8 w-full max-w-lg rounded-2xl bg-[#FFF8EC] p-6 text-[#2B2024] shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <h2 className="font-serif text-2xl">A film for the letter {openLetter}</h2>
              <button type="button" onClick={() => setOpenLetter(null)} className="text-sm underline">Close</button>
            </div>

            <select value={pickId} onChange={(e) => setPickId(e.target.value)} className={`mt-4 ${inputClass}`}>
              <option value="">
                {options.length === 0 ? "No film in your vault starts with this letter" : "Choose a film..."}
              </option>
              {options.slice(0, 400).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} {t.release_year ? `(${t.release_year})` : ""}
                </option>
              ))}
            </select>

            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="accent-[#8E1F2F]" />
              Show every film, not only the ones starting with {openLetter}
            </label>

            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" onClick={() => void fill()} disabled={!pickId} className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
                Use this film
              </button>
              <button type="button" onClick={() => setSearching((c) => !c)} className="text-sm underline">
                {searching ? "Close search" : "Search for a new film"}
              </button>
            </div>

            {searching && (
              <div className="mt-3">
                <p className="mb-2 text-xs text-[#8C7D6A]">New films go into your vault. Then pick them in the list above.</p>
                <CinemaSearch onAdded={() => void load()} />
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default function AlphabetPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <AlphabetContent />
    </Suspense>
  );
}