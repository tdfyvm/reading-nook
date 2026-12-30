"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import CinemaSearch from "@/components/CinemaSearch";
import { posterFilter, posterSrc, type CinemaStatus } from "@/lib/cinema";

type LinkType = "actor" | "director" | "genre" | "theme" | "location";

const TYPES: { value: LinkType; label: string; icon: string; help: string }[] = [
  { value: "actor", label: "Actor", icon: "🎭", help: "The next film shares an actor." },
  { value: "director", label: "Director", icon: "🎬", help: "The next film shares a director." },
  { value: "genre", label: "Genre", icon: "🎞️", help: "The next film shares a genre." },
  { value: "theme", label: "Main theme", icon: "💡", help: "You decide the theme, like revenge or friendship." },
  { value: "location", label: "Location", icon: "📍", help: "You decide the place, like Paris or a desert." },
];

type VTitle = {
  id: string;
  title: string;
  poster_path: string | null;
  poster_url: string | null;
  status: CinemaStatus;
  release_year: number | null;
  cast_names: string[];
  director: string | null;
  genres: string[];
};
type Chain = { id: string; name: string; link_type: LinkType; ended: boolean };
type ChainLink = { id: string; chain_id: string; title_id: string; position: number; link_value: string | null; note: string | null };

const VT_COLS = "id, title, poster_path, poster_url, status, release_year, cast_names, director, genres";
const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function values(t: VTitle, type: LinkType): string[] {
  if (type === "actor") return t.cast_names ?? [];
  if (type === "director") return (t.director ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (type === "genre") return t.genres ?? [];
  return [];
}

function shared(a: VTitle, b: VTitle, type: LinkType) {
  const other = new Set(values(b, type).map((v) => v.toLowerCase()));
  return values(a, type).filter((v) => other.has(v.toLowerCase()));
}

function NoteLine({
  index,
  title,
  note,
  onSave,
}: {
  index: number;
  title: string;
  note: string | null;
  onSave: (text: string) => Promise<string>;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    const problem = await onSave(text);
    setBusy(false);
    if (problem) setError(problem);
    else setEditing(false);
  }

  return (
    <div className="rounded-xl bg-white/5 p-3 text-sm">
      <p className="font-medium">
        {index}. {title}
      </p>

      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            rows={3}
            className="w-full rounded-lg border border-[#DCCFBD] bg-white p-2 text-sm text-[#2B2024]"
          />
          <div className="flex gap-3 text-xs">
            <button type="button" onClick={() => void save()} disabled={busy} className="rounded-full bg-[#8E1F2F] px-4 py-1.5 text-white disabled:opacity-50">
              Save note
            </button>
            <button type="button" onClick={() => setEditing(false)} className="underline">
              Cancel
            </button>
          </div>
          {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
        </div>
      ) : (
        <>
          {note ? (
            <p className="mt-1 whitespace-pre-wrap opacity-90">{note}</p>
          ) : (
            <p className="mt-1 italic opacity-60">No note yet.</p>
          )}
          <button type="button" onClick={() => setEditing(true)} className="mt-1 text-xs underline">
            {note ? "Edit note" : "Add a note"}
          </button>
        </>
      )}
    </div>
  );
}

function ChainBox({
  chain,
  links,
  titles,
  onChanged,
}: {
  chain: Chain;
  links: ChainLink[];
  titles: VTitle[];
  onChanged: () => void;
}) {
  const [pickId, setPickId] = useState("");
  const [choice, setChoice] = useState("");
  const [typed, setTyped] = useState("");
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const type = TYPES.find((t) => t.value === chain.link_type) ?? TYPES[0];
  const auto = chain.link_type === "actor" || chain.link_type === "director" || chain.link_type === "genre";

  const byId = new Map(titles.map((t) => [t.id, t]));
  const ordered = [...links].sort((a, b) => a.position - b.position);
  const items = ordered.flatMap((link) => {
    const t = byId.get(link.title_id);
    return t ? [{ link, t }] : [];
  });
  const last = items.length > 0 ? items[items.length - 1].t : null;
  const used = new Set(ordered.map((l) => l.title_id));

  const candidates = titles
    .filter((t) => !used.has(t.id))
    .map((t) => ({ t, common: last && auto ? shared(last, t, chain.link_type) : [] }))
    .sort((a, b) => b.common.length - a.common.length || a.t.title.localeCompare(b.t.title));

  const possible = last && auto ? candidates.filter((c) => c.common.length > 0).length : null;
  const picked = candidates.find((c) => c.t.id === pickId) ?? null;

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>) {
    if (busy) return false;
    setBusy(true);
    setError("");
    const { error: actionError } = await action();
    setBusy(false);
    if (actionError) {
      setError(actionError.message);
      return false;
    }
    onChanged();
    return true;
  }

    async function saveNote(linkId: string, text: string) {
    const { error: noteError } = await supabase
      .from("cinema_chain_links")
      .update({ note: text.trim().slice(0, 1000) || null })
      .eq("id", linkId);

    if (noteError) return noteError.message;
    onChanged();
    return "";
  }

  async function add() {
    if (!pickId) return;

    const first = items.length === 0;
    const value = first ? null : typed.trim() || choice || picked?.common[0] || "";

    if (!first && !value) {
      setError(
        auto
          ? `These two titles share no ${type.label.toLowerCase()} in your saved data. Type the link yourself below.`
          : `Type the ${type.label.toLowerCase()} that links the two films.`
      );
      return;
    }

    const position = ordered.length > 0 ? ordered[ordered.length - 1].position + 1 : 0;

    const ok = await run(() =>
      supabase.from("cinema_chain_links").insert({
        chain_id: chain.id,
        title_id: pickId,
        position,
        link_value: value ? value.slice(0, 100) : null,
      })
    );

    if (ok) {
      setPickId("");
      setChoice("");
      setTyped("");
      setNote("");
    }
  }

  return (
    <article className="rounded-2xl border border-white/10 bg-white/5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-serif text-2xl">⛓️ {chain.name}</h3>
          <p className="text-xs opacity-70">
            Linked by {type.icon} {type.label.toLowerCase()} · {items.length} {items.length === 1 ? "film" : "films"} long
            {chain.ended && " · ended"}
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          <button
            type="button"
            onClick={() => void run(() => supabase.from("cinema_chains").update({ ended: !chain.ended }).eq("id", chain.id))}
            className="underline"
          >
            {chain.ended ? "Continue the chain" : "End the chain"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Delete the chain "${chain.name}"?`)) {
                void run(() => supabase.from("cinema_chains").delete().eq("id", chain.id));
              }
            }}
            className="text-red-300 underline"
          >
            Delete
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-sm italic opacity-70">An empty chain. Choose your first film below.</p>
      ) : (
        <ol className="mt-6 flex flex-wrap items-center justify-center gap-y-8">
          {items.map(({ link, t }, index) => {
            const next = items[index + 1];

            return (
              <li key={link.id} className="flex items-center">
                <Link
                  href={`/cinema/title/${t.id}`}
                  title={t.title}
                  className="relative block w-24 rounded-[2.2rem] border-[9px] border-[#BFC5CE] bg-[#1A1216] p-0.5 shadow-lg transition hover:-translate-y-1 sm:w-28"
                  style={{ boxShadow: "inset 0 0 0 2px #7C838F, 0 6px 14px rgba(0,0,0,0.5)" }}
                >
                  <span className="block overflow-hidden rounded-[1.5rem]" style={{ filter: posterFilter(t.status) }}>
                    <BookThumb title={t.title} src={posterSrc(t, "w185")} className="aspect-[2/3] w-full" />
                  </span>
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#E8B86A] px-2 text-[10px] font-bold text-[#2B2024]">
                    {index + 1}
                  </span>
                </Link>

                {next && (
                  <div className="relative z-10 mx-[-12px] flex flex-col items-center">
                    <div className="flex">
                      <span className="h-9 w-6 rounded-full border-[6px] border-[#BFC5CE]" />
                      <span className="-ml-3 h-9 w-6 rounded-full border-[6px] border-[#8E95A1]" />
                    </div>
                    <span className="mt-1 max-w-[6.5rem] truncate rounded bg-[#E8B86A] px-2 py-0.5 text-[10px] font-medium text-[#2B2024]" title={next.link.link_value ?? ""}>
                      {next.link.link_value}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {items.length > 0 && (
        <div className="mt-6 space-y-2">
          <h4 className="font-serif text-lg">Chain notes</h4>
          {items.map(({ link, t }, index) => (
            <NoteLine
              key={`${link.id}-${link.note ?? ""}`}
              index={index + 1}
              title={t.title}
              note={link.note}
              onSave={(text) => saveNote(link.id, text)}
            />
          ))}
        </div>
      )}

      {possible !== null && !chain.ended && (
        <p className="mt-4 text-center text-xs text-[#E8B86A]">
          {possible === 0
            ? `No title in your vault shares a ${type.label.toLowerCase()} with "${last?.title}". Add more films to keep going.`
            : `${possible} ${possible === 1 ? "title" : "titles"} in your vault could come next.`}
        </p>
      )}

      {!chain.ended && (
        <div className="mt-5 space-y-3 rounded-xl bg-white/95 p-4 text-[#2B2024]">
          <p className="text-sm font-medium">
            {items.length === 0 ? "Choose the first film" : `Choose the next film (linked by ${type.label.toLowerCase()})`}
          </p>

          <select
            value={pickId}
            onChange={(e) => {
              setPickId(e.target.value);
              setChoice("");
              setTyped("");
            }}
            className={inputClass}
          >
            <option value="">Pick from my vault...</option>
            {candidates.slice(0, 400).map(({ t, common }) => (
              <option key={t.id} value={t.id}>
                {t.title} {t.release_year ? `(${t.release_year})` : ""}
                {common.length > 0 ? ` · shares ${common.slice(0, 2).join(", ")}` : ""}
              </option>
            ))}
          </select>

          {pickId && items.length > 0 && (
            <div className="space-y-2">
              {auto && picked && picked.common.length > 0 && (
                <label className="block text-sm">
                  The link
                  <select value={choice} onChange={(e) => setChoice(e.target.value)} className={`mt-1 ${inputClass}`}>
                    <option value="">{picked.common[0]} (suggested)</option>
                    {picked.common.map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block text-sm">
                {auto && picked && picked.common.length > 0 ? "Or type a different link" : `Type the ${type.label.toLowerCase()} that links them`}
                <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={100} placeholder={type.help} className={`mt-1 ${inputClass}`} />
              </label>
            </div>
          )}

            {pickId && (
            <label className="block text-sm">
              {items.length === 0 ? "Why did you start here? (optional)" : "Notes on this link (optional)"}
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={1000}
                rows={2}
                placeholder="What did you notice that led to the next film?"
                className={`mt-1 ${inputClass}`}
              />
            </label>
          )}

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => void add()} disabled={busy || !pickId} className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
              {busy ? "Adding..." : "Add to the chain"}
            </button>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const lastLink = ordered[ordered.length - 1];
                  if (lastLink && window.confirm("Remove the last film from the chain?")) {
                    void run(() => supabase.from("cinema_chain_links").delete().eq("id", lastLink.id));
                  }
                }}
                className="text-sm underline"
              >
                Undo the last link
              </button>
            )}
            <button type="button" onClick={() => setSearching((c) => !c)} className="text-sm underline">
              {searching ? "Close search" : "Search for a new film"}
            </button>
          </div>

          {searching && (
            <div>
              <p className="mb-2 text-xs text-[#8C7D6A]">New titles go into your vault first. Then pick them above.</p>
              <CinemaSearch onAdded={onChanged} />
            </div>
          )}
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    </article>
  );
}

function ChainsContent() {
  const router = useRouter();
  const [chains, setChains] = useState<Chain[]>([]);
  const [links, setLinks] = useState<ChainLink[]>([]);
  const [titles, setTitles] = useState<VTitle[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<LinkType>("actor");

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data: c, error: chainError } = await supabase
      .from("cinema_chains")
      .select("id, name, link_type, ended")
      .order("created_at", { ascending: false });
    if (chainError) setError("Couldn't load your chains: " + chainError.message);
    setChains((c ?? []) as Chain[]);

    const { data: l } = await supabase.from("cinema_chain_links").select("id, chain_id, title_id, position, link_value, note");
    setLinks((l ?? []) as ChainLink[]);

    const { data: t } = await supabase.from("cinema_titles").select(VT_COLS).order("title", { ascending: true });
    setTitles((t ?? []) as VTitle[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) return setError("Please give the chain a name.");

    setBusy(true);
    setError("");

    const { error: insertError } = await supabase
      .from("cinema_chains")
      .insert({ name: name.trim().slice(0, 80), link_type: type });

    setBusy(false);
    if (insertError) return setError(insertError.message);

    setName("");
    await load();
  }

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema/challenges" className="text-sm underline">← Back to challenges</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">Challenge no. 4</p>
          <h1 className="font-serif text-4xl">Chain Link</h1>
          <p className="mt-1 text-sm opacity-80">
            Each film leads to the next through something they share. How long can your chain get?
          </p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        <form onSubmit={create} className="mb-8 space-y-3 rounded-2xl bg-white/95 p-5 text-[#2B2024]">
          <h2 className="font-serif text-xl">New chain</h2>
          <label className="block text-sm font-medium">
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Six degrees of Tom Hanks" className={`mt-1 ${inputClass}`} />
          </label>

          <fieldset>
            <legend className="text-sm font-medium">What links the films?</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-5">
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value)}
                  aria-pressed={type === t.value}
                  className={`rounded-xl border p-3 text-center text-sm ${
                    type === t.value ? "border-[#8E1F2F] bg-[#FBE9EC]" : "border-[#DCCFBD] bg-white"
                  }`}
                >
                  <span className="block text-2xl">{t.icon}</span>
                  {t.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-[#8C7D6A]">{TYPES.find((t) => t.value === type)?.help}</p>
          </fieldset>

          <button type="submit" disabled={busy} className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
            {busy ? "Creating..." : "Start the chain"}
          </button>
        </form>

        {loading ? (
          <p>Forging the links...</p>
        ) : chains.length === 0 ? (
          <p className="text-sm italic opacity-70">No chains yet. Start one above.</p>
        ) : (
          <div className="space-y-6">
            {chains.map((chain) => (
              <ChainBox
                key={chain.id}
                chain={chain}
                links={links.filter((l) => l.chain_id === chain.id)}
                titles={titles}
                onChanged={() => void load()}
              />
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

export default function ChainsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <ChainsContent />
    </Suspense>
  );
}