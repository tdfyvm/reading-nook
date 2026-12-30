"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { formatDate } from "@/lib/films";
import { todayKey } from "@/lib/library";
import type { Title } from "@/lib/cinema";

type Viewing = { id: string; viewed_on: string; manual_rewatch: boolean };

export default function FilmViewings({ title, onChanged }: { title: Title; onChanged: () => void }) {
  const [rows, setRows] = useState<Viewing[]>([]);
  const [date, setDate] = useState("");
  const [rewatch, setRewatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setDate(todayKey()), []);

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("cinema_viewings")
      .select("id, viewed_on, manual_rewatch")
      .eq("title_id", title.id)
      .order("viewed_on", { ascending: true });

    if (loadError) setError(loadError.message);
    else setRows((data ?? []) as Viewing[]);
  }, [title.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function sync(list: { viewed_on: string; manual_rewatch: boolean }[]) {
    if (list.length === 0) return;
    const firsts = list.filter((v) => !v.manual_rewatch);
    const pool = (firsts.length > 0 ? firsts : list).map((v) => v.viewed_on).sort();
    const patch: Record<string, unknown> = { watched_on: pool[0] };
    if (title.status === "watchlist" || title.status === "watching") patch.status = "seen";
    await supabase.from("cinema_titles").update(patch).eq("id", title.id);
  }

  async function add() {
    if (!date || busy) return;
    setBusy(true);
    setError("");

    const toInsert: { title_id: string; viewed_on: string; manual_rewatch: boolean }[] = [];
    if (rows.length === 0 && title.watched_on && title.watched_on !== date) {
      toInsert.push({ title_id: title.id, viewed_on: title.watched_on, manual_rewatch: false });
    }
    toInsert.push({ title_id: title.id, viewed_on: date, manual_rewatch: rewatch });

    const { error: insertError } = await supabase.from("cinema_viewings").insert(toInsert);

    if (insertError) {
      setBusy(false);
      return setError(insertError.message);
    }

    await sync([...rows, ...toInsert]);
    setRewatch(false);
    await load();
    setBusy(false);
    onChanged();
  }

  async function remove(row: Viewing) {
    if (!window.confirm("Remove this viewing?")) return;
    setBusy(true);

    const { error: deleteError } = await supabase.from("cinema_viewings").delete().eq("id", row.id);

    if (deleteError) {
      setBusy(false);
      return setError(deleteError.message);
    }

    await sync(rows.filter((r) => r.id !== row.id));
    await load();
    setBusy(false);
    onChanged();
  }

  const showVirtual = rows.length === 0 && !!title.watched_on;

  return (
    <div className="mt-4">
      <p className="text-sm">Viewings</p>

      <ul className="mt-1 space-y-1 text-sm">
        {showVirtual && <li>{formatDate(title.watched_on as string)} · first watch</li>}
        {rows.map((r, i) => (
          <li key={r.id} className="flex items-center gap-3">
            <span>{formatDate(r.viewed_on)}</span>
            <span className="rounded-full bg-[#E8B86A] px-2 py-0.5 text-[10px] uppercase text-[#2B2024]">
              {r.manual_rewatch || i > 0 ? "Rewatch" : "First watch"}
            </span>
            <button type="button" onClick={() => void remove(r)} disabled={busy} className="text-xs text-red-300 underline">
              Remove
            </button>
          </li>
        ))}
        {!showVirtual && rows.length === 0 && <li className="italic opacity-60">No viewings yet.</li>}
      </ul>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-[#DCCFBD] bg-white px-3 py-1.5 text-sm text-[#2B2024]"
        />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={rewatch} onChange={(e) => setRewatch(e.target.checked)} className="accent-[#E8B86A]" />
          Rewatch
        </label>
        <button type="button" onClick={() => void add()} disabled={busy || !date} className="rounded-full bg-[#8E1F2F] px-4 py-1.5 text-sm text-white disabled:opacity-50">
          Add viewing
        </button>
      </div>

      {error && <p role="alert" className="mt-1 text-xs text-red-300">{error}</p>}
    </div>
  );
}