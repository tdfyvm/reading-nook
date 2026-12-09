"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import ChallengeLinkSelect from "@/components/ChallengeLinkSelect";
import { clock } from "@/lib/sessions";

type Row = {
  name: string;
  goal_hours: number | null;
  elapsed_seconds: number;
  running_since: string | null;
  ended_at: string | null;
  challenge_id: string | null;
};

export default function MarathonCard({
  id,
  embedded = false,
  onDeleted,
}: {
  id: string;
  embedded?: boolean;
  onDeleted?: () => void;
}) {
  const [row, setRow] = useState<Row | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [goalDraft, setGoalDraft] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("reading_marathons")
      .select("name, goal_hours, elapsed_seconds, running_since, ended_at, challenge_id")
      .eq("id", id)
      .maybeSingle();

    if (loadError) setError(loadError.message);

    const loadedRow = (data as Row | null) ?? null;
    setRow(loadedRow);
    setGoalDraft(loadedRow?.goal_hours != null ? String(loadedRow.goal_hours) : "");
    setLoaded(true);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const since = row?.running_since ?? null;

  useEffect(() => {
    setNow(Date.now());
    if (!since) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [since]);

  async function patch(values: Record<string, unknown>, done: string) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");

    const { error: updateError } = await supabase
      .from("reading_marathons")
      .update(values)
      .eq("id", id);

    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return false;
    }

    if (done) setMessage(done);
    await load();
    return true;
  }

  async function remove() {
    if (!row || !window.confirm(`Delete the marathon "${row.name}"?`)) return;

    const { error: deleteError } = await supabase
      .from("reading_marathons")
      .delete()
      .eq("id", id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    onDeleted?.();
  }

  if (!loaded) return <p className="text-sm">Loading the marathon...</p>;
  if (!row) return <p role="alert" className="text-sm text-red-700">Marathon not found.</p>;

  const sinceMs = row.running_since ? new Date(row.running_since).getTime() : null;
  const liveMs = sinceMs ? Math.max(0, now - sinceMs) : 0;
  const elapsedMs = row.elapsed_seconds * 1000 + liveMs;

  function bankedSeconds() {
    const extra = sinceMs ? Math.max(0, Math.floor((Date.now() - sinceMs) / 1000)) : 0;
    return (row as Row).elapsed_seconds + extra;
  }

  const phase = row.ended_at
    ? "ended"
    : row.running_since
      ? "running"
      : row.elapsed_seconds > 0
        ? "paused"
        : "idle";

  const goalMs = row.goal_hours ? row.goal_hours * 3600000 : null;
  const percent = goalMs ? Math.min(100, Math.round((elapsedMs / goalMs) * 100)) : 0;
  const reached = goalMs !== null && elapsedMs >= goalMs;

  function saveGoal() {
    const text = goalDraft.trim().replace(",", ".");
    const value = text === "" ? null : Number(text);

    if (value !== null && (!Number.isFinite(value) || value <= 0 || value > 168)) {
      setError("The goal must be a number of hours between 0 and 168, or empty.");
      return;
    }

    if (value === row?.goal_hours) return;
    void patch({ goal_hours: value }, value ? "Goal updated." : "Goal removed.");
  }

  return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-[#FFF8F0] p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-serif text-2xl">🏃 {row.name}</h2>
        {embedded && (
          <Link href={`/challenges/ideas/marathon/${id}`} className="text-xs underline">
            Open full page
          </Link>
        )}
      </div>

      <div className="mt-4 rounded-2xl bg-white p-5 text-center shadow-sm">
        <p className="text-xs uppercase tracking-widest text-[#8C7D6A]">
          {phase === "idle" && "Ready when you are"}
          {phase === "running" && "Reading..."}
          {phase === "paused" && "Paused"}
          {phase === "ended" && "Marathon finished"}
        </p>
        <p className={`mt-1 font-mono text-5xl tabular-nums ${phase === "running" ? "text-[#B3402F]" : ""}`}>
          {clock(elapsedMs)}
        </p>

        {goalMs && (
          <>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-[#F1E6D6]">
              <div
                className={`h-full rounded-full transition-all ${reached ? "bg-[#65795A]" : "bg-[#E8B58A]"}`}
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-[#8C7D6A]">
              Goal: {row.goal_hours} {row.goal_hours === 1 ? "hour" : "hours"} ({percent}%)
              {reached && " · goal reached 🎉"}
            </p>
          </>
        )}

        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {(phase === "idle" || phase === "paused") && (
            <button
              type="button"
              onClick={() => void patch({ running_since: new Date().toISOString() }, "")}
              disabled={busy}
              className="rounded-full bg-[#65795A] px-6 py-3 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
            >
              {phase === "idle" ? "▶ Start" : "▶ Resume"}
            </button>
          )}
          {phase === "running" && (
            <button
              type="button"
              onClick={() => void patch({ elapsed_seconds: bankedSeconds(), running_since: null }, "Paused.")}
              disabled={busy}
              className="rounded-full border border-[#D8CCBA] px-6 py-3 text-sm hover:bg-[#EEE6D9] disabled:opacity-50"
            >
              ⏸ Pause
            </button>
          )}
          {(phase === "running" || phase === "paused") && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("End the marathon here? The time is kept.")) {
                  void patch(
                    {
                      elapsed_seconds: bankedSeconds(),
                      running_since: null,
                      ended_at: new Date().toISOString(),
                    },
                    "Marathon finished. Well read!"
                  );
                }
              }}
              disabled={busy}
              className="rounded-full bg-[#B3402F] px-6 py-3 text-sm text-white hover:bg-[#8F3326] disabled:opacity-50"
            >
              ■ End marathon
            </button>
          )}
          {phase === "ended" && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Start over from 00:00:00? The finished time is lost.")) {
                  void patch({ elapsed_seconds: 0, running_since: null, ended_at: null }, "Reset.");
                }
              }}
              disabled={busy}
              className="rounded-full border border-[#D8CCBA] px-6 py-3 text-sm hover:bg-[#EEE6D9] disabled:opacity-50"
            >
              Start over
            </button>
          )}
        </div>
      </div>

      {phase !== "ended" && (
        <label className="mt-4 block text-sm">
          Goal in hours (optional, leave empty for no goal)
          <input
            value={goalDraft}
            onChange={(event) => setGoalDraft(event.target.value)}
            onBlur={saveGoal}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            inputMode="decimal"
            placeholder="e.g. 24"
            className="mt-1 w-32 rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
          />
        </label>
      )}

      {!embedded && (
        <div className="mt-6 space-y-4 border-t border-[#EEDFCB] pt-5">
          <ChallengeLinkSelect
            value={row.challenge_id ?? ""}
            onChange={(value) =>
              void patch(
                { challenge_id: value || null },
                value ? "Linked. It now shows on that challenge's page." : "Unlinked."
              )
            }
            disabled={busy}
          />
          <button type="button" onClick={() => void remove()} className="text-sm text-red-700 underline">
            Delete this marathon
          </button>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mt-3 text-sm text-green-800">{message}</p>}
    </section>
  );
}