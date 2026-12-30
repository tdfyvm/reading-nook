"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { formatDate } from "@/lib/films";
import { todayKey } from "@/lib/library";
import type { Title } from "@/lib/cinema";

type Viewing = {
  id: string;
  started_on: string;
  finished_on: string | null;
};

export default function SeriesViewings({
  title,
  onChanged,
}: {
  title: Title;
  onChanged: () => void;
}) {
  const [rows, setRows] = useState<Viewing[]>([]);
  const [newStart, setNewStart] = useState("");
  const [newFinish, setNewFinish] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("cinema_series_viewings")
      .select("id, started_on, finished_on")
      .eq("title_id", title.id)
      .order("started_on", { ascending: true });

    if (loadError) {
      setError(loadError.message);
    } else {
      setRows((data ?? []) as Viewing[]);
      setError("");
    }
  }, [title.id]);

  useEffect(() => {
    setNewStart(todayKey());
    void load();
  }, [load]);

  async function syncTitleDates(): Promise<string | null> {
  const { data, error: loadError } = await supabase
    .from("cinema_series_viewings")
    .select("started_on, finished_on")
    .eq("title_id", title.id)
    .order("started_on", { ascending: false })
    .limit(1);

  if (loadError) return loadError.message;

  const latest = data?.[0];

  const { error: updateError } = await supabase
    .from("cinema_titles")
    .update({
      started_on: latest?.started_on ?? null,
      finished_on: latest?.finished_on ?? null,
    })
    .eq("id", title.id);

  return updateError?.message ?? null;
}

  async function add() {
    if (!newStart || busy) return;

    if (newFinish && newFinish < newStart) {
      setError("The finish date can't be before the start date.");
      return;
    }

    setBusy(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError(authError?.message ?? "You need to be logged in.");
      setBusy(false);
      return;
    }

    const { error: insertError } = await supabase
      .from("cinema_series_viewings")
      .insert({
        owner_id: user.id,
        title_id: title.id,
        started_on: newStart,
        finished_on: newFinish || null,
      });

    if (insertError) {
      setError(insertError.message);
      setBusy(false);
      return;
    }

    const syncError = await syncTitleDates();

setNewStart(todayKey());
setNewFinish("");
await load();

if (syncError) {
  setError("Viewing saved, but title dates couldn't be updated: " + syncError);
}
    setBusy(false);
    onChanged();
  }

  async function update(row: Viewing, patch: Partial<Pick<Viewing, "started_on" | "finished_on">>) {
    if (busy) return;

    const updated = { ...row, ...patch };

    if (
      !updated.started_on ||
      (updated.finished_on && updated.finished_on < updated.started_on)
    ) {
      setError("The finish date can't be before the start date.");
      return;
    }

    setBusy(true);
    setError("");

    const { error: updateError } = await supabase
      .from("cinema_series_viewings")
      .update({
        started_on: updated.started_on,
        finished_on: updated.finished_on,
      })
      .eq("id", row.id);

    if (updateError) {
      setError(updateError.message);
      setBusy(false);
      return;
    }

    const syncError = await syncTitleDates();

await load();
setBusy(false);

if (syncError) {
  setError("Viewing updated, but title dates couldn't be synchronized: " + syncError);
}

onChanged();
  }

  async function remove(row: Viewing) {
    if (busy || !window.confirm("Remove this viewing period?")) return;

    setBusy(true);
    setError("");

    const { error: deleteError } = await supabase
      .from("cinema_series_viewings")
      .delete()
      .eq("id", row.id);

    if (deleteError) {
      setError(deleteError.message);
      setBusy(false);
      return;
    }

    const syncError = await syncTitleDates();

await load();
setBusy(false);

if (syncError) {
  setError("Viewing removed, but title dates couldn't be synchronized: " + syncError);
}

onChanged();
  }

  return (
    <div className="mt-4">
      <p className="text-sm font-medium">Viewing periods</p>

      <div className="mt-2 space-y-3">
        {rows.map((row, index) => (
          <div
            key={row.id}
            className="rounded-xl border border-[#DCCFBD] p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-medium">
                {index === 0 ? "First viewing" : `Rewatch ${index}`}
              </span>
              <button
                type="button"
                onClick={() => void remove(row)}
                disabled={busy}
                className="text-xs text-red-600 underline disabled:opacity-50"
              >
                Remove
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                Started on
                <input
                  type="date"
                  value={row.started_on}
                  max={row.finished_on ?? undefined}
                  disabled={busy}
                  onChange={(event) =>
                    void update(row, { started_on: event.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] disabled:opacity-50"
                />
              </label>

              <label className="block text-sm">
                Finished on
                <input
                  type="date"
                  value={row.finished_on ?? ""}
                  min={row.started_on}
                  disabled={busy}
                  onChange={(event) =>
                    void update(row, {
                      finished_on: event.target.value || null,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] disabled:opacity-50"
                />
              </label>
            </div>

            <p className="mt-2 text-xs opacity-60">
              {row.finished_on
                ? `${formatDate(row.started_on)} – ${formatDate(row.finished_on)}`
                : "Currently watching"}
            </p>
          </div>
        ))}

        {rows.length === 0 && (
          <p className="text-sm italic opacity-60">
            No viewing periods yet.
          </p>
        )}
      </div>

      <div className="mt-4 rounded-xl border border-dashed border-[#DCCFBD] p-3">
        <p className="mb-2 text-sm font-medium">Add another viewing</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            Started on
            <input
              type="date"
              value={newStart}
              onChange={(event) => setNewStart(event.target.value)}
              disabled={busy}
              className="mt-1 w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] disabled:opacity-50"
            />
          </label>

          <label className="block text-sm">
            Finished on
            <input
              type="date"
              value={newFinish}
              min={newStart || undefined}
              onChange={(event) => setNewFinish(event.target.value)}
              disabled={busy}
              className="mt-1 w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] disabled:opacity-50"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => void add()}
          disabled={busy || !newStart}
          className="mt-3 rounded-full bg-[#8E1F2F] px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy ? "Saving..." : "Add viewing period"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}