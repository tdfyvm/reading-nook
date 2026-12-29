"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import CinemaSpinWheel from "@/components/CinemaSpinWheel";
import { PALETTES, PALETTE_NAMES, type Palette } from "@/lib/wheelPalettes";
import { todayKey } from "@/lib/library";

type Wheel = {
  id: string;
  name: string;
  palette: Palette;
  max_items: number | null;
  items: string[];
  person_id: string | null;
  start_date: string | null;
  end_date: string | null;
  archived: boolean;
};
type Person = { id: string; role: string; tmdb_person_id: number; name: string };
type VaultTitle = { id: string; title: string; release_year: number | null };

const WHEEL_FIELDS = "id, name, palette, max_items, items, person_id, start_date, end_date, archived";
const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function parse(text: string) {
  return text.split("\n").map((l) => l.trim().slice(0, 80)).filter(Boolean);
}

function Swatches({ palette }: { palette: Palette }) {
  return (
    <span className="inline-flex gap-0.5 align-middle">
      {PALETTES[palette].slice(0, 5).map((c) => (
        <span key={c} className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: c }} />
      ))}
    </span>
  );
}

function WheelBox({
  wheel,
  people,
  titles,
  past,
  onChanged,
}: {
  wheel: Wheel;
  people: Person[];
  titles: VaultTitle[];
  past: boolean;
  onChanged: () => void;
}) {
  const [text, setText] = useState(wheel.items.join("\n"));
  const [result, setResult] = useState("");
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const items = parse(text);
  const person = people.find((p) => p.id === wheel.person_id) ?? null;

  async function patch(values: Record<string, unknown>, done = "") {
    setBusy(true);
    setError("");
    setMessage("");
    const { error: updateError } = await supabase.from("cinema_wheels").update(values).eq("id", wheel.id);
    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return false;
    }
    if (done) setMessage(done);
    return true;
  }

  function tooMany(list: string[]) {
    if (wheel.max_items && list.length > wheel.max_items) {
      setError(`This wheel holds at most ${wheel.max_items} things.`);
      return true;
    }
    return false;
  }

  async function save() {
    const list = parse(text);
    if (tooMany(list)) return;
    if (await patch({ items: list }, "Wheel saved.")) setText(list.join("\n"));
  }

  async function takeOff() {
    const list = parse(text);
    const index = list.indexOf(result);
    if (index < 0) return;
    list.splice(index, 1);
    if (await patch({ items: list }, `"${result}" is off the wheel.`)) {
      setText(list.join("\n"));
      setResult("");
    }
  }

  async function addFromVault() {
    const t = titles.find((x) => x.id === pick);
    if (!t) return;
    const label = `${t.title}${t.release_year ? ` (${t.release_year})` : ""}`.slice(0, 80);
    const list = [...parse(text), label];
    if (tooMany(list)) return;
    if (await patch({ items: list })) {
      setText(list.join("\n"));
      setPick("");
    }
  }

  async function fillFromPerson() {
    if (!person) return;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(
        `/api/cinema/people/details?id=${person.tmdb_person_id}&role=${person.role}`,
        { headers: { Authorization: `Bearer ${session?.access_token ?? ""}` } }
      );
      const json: { credits?: { media_type: string; tmdb_id: number; title: string; year: number | null }[]; error?: string } =
        await response.json();
      if (!response.ok) throw new Error(json.error ?? "Couldn't load their projects.");

      const { data: seenRows } = await supabase
        .from("cinema_titles")
        .select("media_type, tmdb_id")
        .eq("status", "seen")
        .not("tmdb_id", "is", null);

      const seen = new Set((seenRows ?? []).map((r) => `${r.media_type}-${r.tmdb_id}`));
      const current = parse(text);
      const have = new Set(current.map((l) => l.toLowerCase()));
      const room = wheel.max_items ? wheel.max_items - current.length : 500 - current.length;

      const add = (json.credits ?? [])
        .filter((c) => !seen.has(`${c.media_type}-${c.tmdb_id}`))
        .map((c) => `${c.title}${c.year ? ` (${c.year})` : ""}`.slice(0, 80))
        .filter((label) => !have.has(label.toLowerCase()))
        .slice(0, Math.max(0, room));

      const list = [...current, ...add];
      if (await patch({ items: list }, `${add.length} unseen titles added from ${person.name}.`)) {
        setText(list.join("\n"));
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong.");
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete the wheel "${wheel.name}"?`)) return;
    const { error: deleteError } = await supabase.from("cinema_wheels").delete().eq("id", wheel.id);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    onChanged();
  }

  return (
    <article className="rounded-2xl border border-white/10 bg-white/5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-serif text-2xl">🎡 {wheel.name}</h3>
          <p className="text-xs opacity-70">
            <Swatches palette={wheel.palette} /> {wheel.palette} ·{" "}
            {wheel.max_items ? `${items.length}/${wheel.max_items} things` : `${items.length} things, unlimited`}
            {wheel.start_date && ` · from ${wheel.start_date}`}
            {wheel.end_date && ` until ${wheel.end_date}`}
            {person && ` · linked to ${person.name}`}
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          <button
            type="button"
            onClick={async () => {
              if (await patch({ archived: !wheel.archived })) onChanged();
            }}
            disabled={busy}
            className="underline"
          >
            {wheel.archived ? "Bring back" : "Archive"}
          </button>
          <button type="button" onClick={() => void remove()} className="text-red-300 underline">
            Delete
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div className={past ? "opacity-70" : ""}>
          <CinemaSpinWheel items={items} palette={wheel.palette} onResult={setResult} />

          {result && (
            <div className="mt-4 rounded-xl border-2 border-dashed border-[#E8B86A] bg-white/10 p-4 text-center">
              <p className="text-xs uppercase tracking-widest text-[#E8B86A]">The wheel says</p>
              <p className="mt-1 font-serif text-2xl">{result}</p>
              <button type="button" onClick={() => void takeOff()} disabled={busy} className="mt-2 text-xs underline">
                Take it off the wheel
              </button>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <label className="block text-sm">
            Things on the wheel (one per line)
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={8}
              className={`mt-1 ${inputClass}`}
            />
          </label>

          <div className="flex gap-2">
            <select value={pick} onChange={(event) => setPick(event.target.value)} className={inputClass}>
              <option value="">Add from my vault...</option>
              {titles.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} {t.release_year ? `(${t.release_year})` : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void addFromVault()}
              disabled={busy || !pick}
              className="rounded-xl bg-[#E8B86A] px-4 py-2 text-sm text-[#2B2024] disabled:opacity-50"
            >
              Add
            </button>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy}
              className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50"
            >
              {busy ? "Working..." : "Save wheel"}
            </button>
            {person && (
              <button
                type="button"
                onClick={() => void fillFromPerson()}
                disabled={busy}
                className="rounded-full border border-white/25 px-5 py-2 text-sm disabled:opacity-50"
              >
                Fill from {person.name}&apos;s projects
              </button>
            )}
          </div>

          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          {message && <p role="status" className="text-sm text-green-300">{message}</p>}
        </div>
      </div>
    </article>
  );
}

function WheelsContent() {
  const router = useRouter();
  const [wheels, setWheels] = useState<Wheel[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [titles, setTitles] = useState<VaultTitle[]>([]);
  const [today, setToday] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [palette, setPalette] = useState<Palette>("pastel");
  const [unlimited, setUnlimited] = useState(true);
  const [maxText, setMaxText] = useState("10");
  const [personId, setPersonId] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  useEffect(() => setToday(todayKey()), []);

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
      .from("cinema_wheels")
      .select(WHEEL_FIELDS)
      .order("created_at", { ascending: false });

    if (loadError) setError("Couldn't load your wheels: " + loadError.message);
    setWheels((data ?? []) as Wheel[]);

    const { data: p } = await supabase.from("cinema_people").select("id, role, tmdb_person_id, name").order("name");
    setPeople((p ?? []) as Person[]);

    const { data: t } = await supabase
      .from("cinema_titles")
      .select("id, title, release_year")
      .order("title", { ascending: true });
    setTitles((t ?? []) as VaultTitle[]);

    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const title = name.trim();
    const max = unlimited ? null : Number(maxText);

    if (!title) return setError("Please give the wheel a name.");
    if (max !== null && (!Number.isInteger(max) || max < 1 || max > 500)) {
      return setError("The number of things must be a whole number from 1 to 500, or choose unlimited.");
    }
    if (start && end && end < start) return setError("The end date can't be before the start date.");

    setBusy(true);
    setError("");

    const { error: insertError } = await supabase.from("cinema_wheels").insert({
      name: title.slice(0, 80),
      palette,
      max_items: max,
      person_id: personId || null,
      start_date: start || null,
      end_date: end || null,
    });

    setBusy(false);

    if (insertError) return setError(insertError.message);

    setShowForm(false);
    setName("");
    await load();
  }

  const isPast = (w: Wheel) => w.archived || (w.end_date !== null && today !== "" && w.end_date < today);
  const current = wheels.filter((w) => !isPast(w));
  const finished = wheels.filter(isPast);

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema/challenges" className="text-sm underline">← Back to challenges</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">Challenge no. 1</p>
          <h1 className="font-serif text-4xl">The Wheel</h1>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        <button
          type="button"
          onClick={() => setShowForm((current) => !current)}
          className="mb-4 rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white hover:bg-[#A62A3C]"
        >
          {showForm ? "Close" : "+ New wheel"}
        </button>

        {showForm && (
          <form onSubmit={create} className="mb-8 space-y-4 rounded-2xl bg-white/95 p-5 text-[#2B2024]">
            <label className="block text-sm font-medium">
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Friday night picks" className={`mt-1 ${inputClass}`} />
            </label>

            <div>
              <p className="text-sm font-medium">Colour pattern</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {PALETTE_NAMES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPalette(p)}
                    aria-pressed={palette === p}
                    className={`rounded-full border px-3 py-1.5 text-sm capitalize ${
                      palette === p ? "border-[#8E1F2F] bg-[#FBE9EC]" : "border-[#DCCFBD] bg-white"
                    }`}
                  >
                    <Swatches palette={p} /> {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium">How many things can go on the wheel?</p>
              <label className="mt-1 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} className="accent-[#8E1F2F]" />
                Unlimited
              </label>
              {!unlimited && (
                <input type="number" min="1" max="500" value={maxText} onChange={(e) => setMaxText(e.target.value)} className={`mt-2 w-32 ${inputClass}`} />
              )}
            </div>

            <label className="block text-sm font-medium">
              Link to an actor or director (optional)
              <select value={personId} onChange={(e) => setPersonId(e.target.value)} className={`mt-1 ${inputClass}`}>
                <option value="">Not linked</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Active from (optional)
                <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={`mt-1 ${inputClass}`} />
              </label>
              <label className="block text-sm font-medium">
                Active until (optional)
                <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} className={`mt-1 ${inputClass}`} />
              </label>
            </div>

            <button type="submit" disabled={busy} className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
              {busy ? "Creating..." : "Create wheel"}
            </button>
          </form>
        )}

        {loading ? (
          <p>Oiling the wheel...</p>
        ) : (
          <div className="space-y-10">
            <section>
              <h2 className="mb-3 font-serif text-2xl">Current wheels ({current.length})</h2>
              {current.length === 0 ? (
                <p className="text-sm italic opacity-70">No active wheels. Make one above.</p>
              ) : (
                <div className="space-y-5">
                  {current.map((w) => (
                    <WheelBox key={w.id} wheel={w} people={people} titles={titles} past={false} onChanged={() => void load()} />
                  ))}
                </div>
              )}
            </section>

            {finished.length > 0 && (
              <section>
                <h2 className="mb-3 font-serif text-2xl">Finished or archived ({finished.length})</h2>
                <div className="space-y-5">
                  {finished.map((w) => (
                    <WheelBox key={w.id} wheel={w} people={people} titles={titles} past onChanged={() => void load()} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function CinemaWheelsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <WheelsContent />
    </Suspense>
  );
}