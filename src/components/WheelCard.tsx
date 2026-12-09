"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import SpinWheel from "@/components/SpinWheel";
import ChallengeLinkSelect from "@/components/ChallengeLinkSelect";

function parse(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 100);
}

export default function WheelCard({
  id,
  embedded = false,
  onDeleted,
}: {
  id: string;
  embedded?: boolean;
  onDeleted?: () => void;
}) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [found, setFound] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("challenge_wheels")
      .select("name, items, challenge_id")
      .eq("id", id)
      .maybeSingle();

    if (loadError) setError(loadError.message);

    if (!data) {
      setFound(false);
    } else {
      setName(data.name as string);
      setText(((data.items ?? []) as string[]).join("\n"));
      setChallengeId((data.challenge_id as string | null) ?? "");
    }
    setLoaded(true);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function persist(patch: Record<string, unknown>, done: string) {
    setBusy(true);
    setError("");
    setMessage("");

    const { error: updateError } = await supabase
      .from("challenge_wheels")
      .update(patch)
      .eq("id", id);

    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return false;
    }

    setMessage(done);
    return true;
  }

  async function saveItems() {
    const list = parse(text);
    const patch: Record<string, unknown> = { items: list };

    if (!embedded) {
      if (!name.trim()) {
        setError("Please give the wheel a name.");
        return;
      }
      patch.name = name.trim().slice(0, 80);
    }

    if (await persist(patch, "Wheel saved.")) setText(list.join("\n"));
  }

  async function takeOff() {
    const list = parse(text);
    const index = list.indexOf(result);
    if (index < 0) return;

    list.splice(index, 1);
    if (await persist({ items: list }, `"${result}" is off the wheel.`)) {
      setText(list.join("\n"));
      setResult("");
    }
  }

  async function changeLink(value: string) {
    const previous = challengeId;
    setChallengeId(value);

    const ok = await persist(
      { challenge_id: value || null },
      value ? "Linked. It now shows on that challenge's page." : "Unlinked."
    );

    if (!ok) setChallengeId(previous);
  }

  async function remove() {
    if (!window.confirm(`Delete the wheel "${name}"?`)) return;

    const { error: deleteError } = await supabase
      .from("challenge_wheels")
      .delete()
      .eq("id", id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    onDeleted?.();
  }

  if (!loaded) return <p className="text-sm">Loading the wheel...</p>;
  if (!found) return <p role="alert" className="text-sm text-red-700">Wheel not found.</p>;

  const items = parse(text);

  return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-[#FFFBF3] p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-serif text-2xl">🎡 {name}</h2>
        {embedded && (
          <Link href={`/challenges/ideas/wheel/${id}`} className="text-xs underline">
            Open full page
          </Link>
        )}
      </div>

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          <SpinWheel items={items} onResult={setResult} />

          {result && (
            <div className="mt-4 rounded-xl border-2 border-dashed border-[#B3402F] bg-white p-4 text-center">
              <p className="text-xs uppercase tracking-widest text-[#B3402F]">The wheel says</p>
              <p className="mt-1 font-serif text-2xl">{result}</p>
              <button
                type="button"
                onClick={() => void takeOff()}
                disabled={busy}
                className="mt-2 text-xs underline disabled:opacity-50"
              >
                Take it off the wheel
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {!embedded && (
            <label className="block text-sm font-medium">
              Name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                className="mt-1 w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm font-normal"
              />
            </label>
          )}

          <label className="block text-sm font-medium">
            Things on the wheel (one per line, up to 100)
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={8}
              placeholder={"A book with a green cover\nA book under 200 pages\nA friend's pick"}
              className="mt-1 w-full rounded-xl border border-[#DCCFBD] bg-white p-3 text-sm font-normal"
            />
          </label>
          <p className="text-xs text-[#8C7D6A]">
            {items.length} on the wheel. Changes show straight away, and Save
            keeps them.
          </p>

          <button
            type="button"
            onClick={() => void saveItems()}
            disabled={busy}
            className="rounded-full bg-[#75634D] px-5 py-2 text-sm text-white hover:bg-[#5D4C39] disabled:opacity-50"
          >
            {busy ? "Saving..." : "Save wheel"}
          </button>

          {!embedded && (
            <>
              <ChallengeLinkSelect
                value={challengeId}
                onChange={(value) => void changeLink(value)}
                disabled={busy}
              />
              <button
                type="button"
                onClick={() => void remove()}
                className="block text-sm text-red-700 underline"
              >
                Delete this wheel
              </button>
            </>
          )}

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {message && <p role="status" className="text-sm text-green-800">{message}</p>}
        </div>
      </div>
    </section>
  );
}