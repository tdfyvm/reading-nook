"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import ChallengeLinkSelect from "@/components/ChallengeLinkSelect";
import { loadChallengeOptions } from "@/lib/ideas";

type Kind = "wheel" | "readathon" | "marathon";
type Wheel = { id: string; name: string; items: string[]; challenge_id: string | null };
type Readathon = { id: string; name: string; hours: number; started_at: string | null; challenge_id: string | null };
type Marathon = { id: string; name: string; goal_hours: number | null; ended_at: string | null; running_since: string | null; challenge_id: string | null };

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm outline-none focus:border-[#8B6F47]";

function IdeasContent() {
  const router = useRouter();

  const [wheels, setWheels] = useState<Wheel[]>([]);
  const [readathons, setReadathons] = useState<Readathon[]>([]);
  const [marathons, setMarathons] = useState<Marathon[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<Kind | null>(null);

  const [name, setName] = useState("");
  const [items, setItems] = useState("");
  const [hours, setHours] = useState("24");
  const [goal, setGoal] = useState("");
  const [linkId, setLinkId] = useState("");

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data: w, error: wError } = await supabase
      .from("challenge_wheels")
      .select("id, name, items, challenge_id")
      .order("created_at", { ascending: false });

    const { data: r, error: rError } = await supabase
      .from("readathons")
      .select("id, name, hours, started_at, challenge_id")
      .order("created_at", { ascending: false });

    const { data: m, error: mError } = await supabase
      .from("reading_marathons")
      .select("id, name, goal_hours, ended_at, running_since, challenge_id")
      .order("created_at", { ascending: false });

    const firstError = wError ?? rError ?? mError;
    if (firstError) setError(firstError.message);

    setWheels((w ?? []) as Wheel[]);
    setReadathons((r ?? []) as Readathon[]);
    setMarathons((m ?? []) as Marathon[]);

    const { options } = await loadChallengeOptions();
    setTitles(Object.fromEntries(options.map((item) => [item.id, item.title])));
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  function openForm(kind: Kind) {
    setForm(kind);
    setName("");
    setItems("");
    setHours("24");
    setGoal("");
    setLinkId("");
    setError("");
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !form) return;

    const title = name.trim();

    if (!title) {
      setError("Please give it a name.");
      return;
    }

    setBusy(true);
    setError("");

    if (form === "wheel") {
      const list = items
        .split("\n")
        .map((line) => line.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 200);

      const { data, error: insertError } = await supabase
        .from("challenge_wheels")
        .insert({ name: title.slice(0, 80), items: list, challenge_id: linkId || null })
        .select("id")
        .single();

      setBusy(false);

      if (insertError || !data) {
        setError(insertError?.message ?? "Couldn't create the wheel.");
        return;
      }

      router.push(`/challenges/ideas/wheel/${data.id as string}`);
      return;
    }

    if (form === "marathon") {
      const text = goal.trim().replace(",", ".");
      const value = text === "" ? null : Number(text);

      if (value !== null && (!Number.isFinite(value) || value <= 0 || value > 168)) {
        setBusy(false);
        setError("The goal must be between 0 and 168 hours, or empty.");
        return;
      }

      const { data, error: insertError } = await supabase
        .from("reading_marathons")
        .insert({ name: title.slice(0, 80), goal_hours: value, challenge_id: linkId || null })
        .select("id")
        .single();

      setBusy(false);

      if (insertError || !data) {
        setError(insertError?.message ?? "Couldn't create the marathon.");
        return;
      }

      router.push(`/challenges/ideas/marathon/${data.id as string}`);
      return;
    }

    const count = Number(hours);

    if (!Number.isInteger(count) || count < 1 || count > 168) {
      setBusy(false);
      setError("Hours must be a whole number between 1 and 168.");
      return;
    }

    const { data, error: insertError } = await supabase
      .from("readathons")
      .insert({ name: title.slice(0, 80), hours: count, challenge_id: linkId || null })
      .select("id")
      .single();

    setBusy(false);

    if (insertError || !data) {
      setError(insertError?.message ?? "Couldn't create the readathon.");
      return;
    }

    router.push(`/challenges/ideas/readathon/${data.id as string}`);
  }

  const linked = (id: string | null) =>
    id && titles[id] ? <p className="text-xs text-[#65795A]">Linked to {titles[id]}</p> : null;

  const formTitle =
    form === "wheel" ? "New wheel" : form === "marathon" ? "New reading marathon" : "New readathon";

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-6 py-10 text-[#453B32]">
      <div className="mx-auto max-w-4xl">
        <Link href="/challenges" className="text-sm text-[#806b55] hover:text-[#4b3828]">
          ← Back to my challenges
        </Link>

        <header className="mb-8 mt-6">
          <p className="mb-2 text-sm uppercase tracking-[0.2em] text-[#9B866A]">The Reading Nook</p>
          <h1 className="font-serif text-4xl">Challenge ideas</h1>
          <p className="mt-3 max-w-xl text-[#786956]">
            Playful extras for your reading challenges. Link one to a challenge
            and it shows up on that challenge&apos;s page.
          </p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}

        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <button type="button" onClick={() => openForm("wheel")} className="rounded-2xl border border-[#E5D8C5] bg-[#FFF1F3] p-5 text-left transition hover:shadow-md">
            <p className="text-3xl">🎡</p>
            <h2 className="mt-2 font-serif text-xl">Spinning wheel</h2>
            <p className="mt-1 text-sm text-[#786956]">Let a pastel wheel pick your next prompt or book.</p>
          </button>

          <button type="button" onClick={() => openForm("readathon")} className="rounded-2xl border border-[#E5D8C5] bg-[#EEF4FF] p-5 text-left transition hover:shadow-md">
            <p className="text-3xl">⏳</p>
            <h2 className="mt-2 font-serif text-xl">Readathon</h2>
            <p className="mt-1 text-sm text-[#786956]">A countdown with a TBR stack for it.</p>
          </button>

          <button type="button" onClick={() => openForm("marathon")} className="rounded-2xl border border-[#E5D8C5] bg-[#FFF3E6] p-5 text-left transition hover:shadow-md">
            <p className="text-3xl">🏃</p>
            <h2 className="mt-2 font-serif text-xl">Reading marathon</h2>
            <p className="mt-1 text-sm text-[#786956]">A stopwatch you can pause and end whenever you like.</p>
          </button>

          <div className="rounded-2xl border-2 border-dashed border-[#DCCFBD] p-5">
            <p className="text-3xl">✨</p>
            <h2 className="mt-2 font-serif text-xl">More coming</h2>
            <p className="mt-1 text-sm text-[#8C7D6A]">New challenge ideas will land here.</p>
          </div>
        </div>

        {form && (
          <form onSubmit={create} className="mt-6 space-y-4 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
            <h2 className="font-serif text-2xl">{formTitle}</h2>

            <label className="block text-sm font-medium">
              Name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                placeholder={
                  form === "wheel"
                    ? "e.g. Summer prompts"
                    : form === "marathon"
                      ? "e.g. Rainy Sunday marathon"
                      : "e.g. Dewey's 24-hour readathon"
                }
                className={`mt-1 ${inputClass}`}
              />
            </label>

            {form === "wheel" && (
              <label className="block text-sm font-medium">
                Things on the wheel (one per line, optional for now)
                <textarea value={items} onChange={(event) => setItems(event.target.value)} rows={5} className={`mt-1 ${inputClass}`} />
              </label>
            )}

            {form === "readathon" && (
              <label className="block text-sm font-medium">
                Length in hours
                <input type="number" min="1" max="168" value={hours} onChange={(event) => setHours(event.target.value)} className={`mt-1 ${inputClass}`} />
              </label>
            )}

            {form === "marathon" && (
              <label className="block text-sm font-medium">
                Goal in hours (optional)
                <input value={goal} onChange={(event) => setGoal(event.target.value)} inputMode="decimal" placeholder="Leave empty to just count up" className={`mt-1 ${inputClass}`} />
              </label>
            )}

            <ChallengeLinkSelect value={linkId} onChange={setLinkId} />

            <div className="flex gap-3">
              <button type="submit" disabled={busy} className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white disabled:opacity-50">
                {busy ? "Creating..." : "Create"}
              </button>
              <button type="button" onClick={() => setForm(null)} className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm">
                Cancel
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="mt-8">Loading...</p>
        ) : (
          <div className="mt-10 space-y-8">
            <section>
              <h2 className="mb-3 font-serif text-2xl">My wheels ({wheels.length})</h2>
              {wheels.length === 0 ? (
                <p className="text-sm italic text-[#786956]">No wheels yet.</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {wheels.map((wheel) => (
                    <Link key={wheel.id} href={`/challenges/ideas/wheel/${wheel.id}`} className="block rounded-2xl border border-[#E5D8C5] bg-white/80 p-4 hover:border-[#8B6F47]">
                      <p className="font-serif text-lg">🎡 {wheel.name}</p>
                      <p className="text-xs text-[#8C7D6A]">{wheel.items.length} things</p>
                      {linked(wheel.challenge_id)}
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="mb-3 font-serif text-2xl">My readathons ({readathons.length})</h2>
              {readathons.length === 0 ? (
                <p className="text-sm italic text-[#786956]">No readathons yet.</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {readathons.map((item) => (
                    <Link key={item.id} href={`/challenges/ideas/readathon/${item.id}`} className="block rounded-2xl border border-[#E5D8C5] bg-white/80 p-4 hover:border-[#8B6F47]">
                      <p className="font-serif text-lg">⏳ {item.name}</p>
                      <p className="text-xs text-[#8C7D6A]">{item.hours} hours · {item.started_at ? "started" : "not started"}</p>
                      {linked(item.challenge_id)}
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="mb-3 font-serif text-2xl">My reading marathons ({marathons.length})</h2>
              {marathons.length === 0 ? (
                <p className="text-sm italic text-[#786956]">No marathons yet.</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {marathons.map((item) => (
                    <Link key={item.id} href={`/challenges/ideas/marathon/${item.id}`} className="block rounded-2xl border border-[#E5D8C5] bg-white/80 p-4 hover:border-[#8B6F47]">
                      <p className="font-serif text-lg">🏃 {item.name}</p>
                      <p className="text-xs text-[#8C7D6A]">
                        {item.goal_hours ? `${item.goal_hours} h goal` : "No goal"} ·{" "}
                        {item.ended_at ? "finished" : item.running_since ? "running" : "not running"}
                      </p>
                      {linked(item.challenge_id)}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

export default function IdeasPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">Loading...</main>}>
      <IdeasContent />
    </Suspense>
  );
}