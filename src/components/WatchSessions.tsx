"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { formatDate } from "@/lib/films";
import { todayKey } from "@/lib/library";

type Session = {
  id: string;
  watched_on: string;
  season: number | null;
  episode: number | null;
  episodes: number[] | null;
  note: string | null;
};

const inputClass =
  "rounded-lg border border-[#DCCFBD] bg-white px-3 py-1.5 text-sm text-[#2B2024]";

export default function WatchSessions({ titleId }: { titleId: string }) {
  const [rows, setRows] = useState<Session[]>([]);
  const [date, setDate] = useState("");
  const [season, setSeason] = useState("");
  const [episodes, setEpisodes] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setDate(todayKey()), []);

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("cinema_watch_sessions")
      .select("id, watched_on, season, episode, episodes, note")
      .eq("title_id", titleId)
      .order("watched_on", { ascending: false });

    if (loadError) setError(loadError.message);
    else setRows((data ?? []) as Session[]);
  }, [titleId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function add() {
    const s = season.trim() === "" ? null : Number(season);

    const episodeList = episodes
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
      .map(Number);

    if (!date) return setError("Please choose a date.");

    if (
      s !== null &&
      (!Number.isInteger(s) || s < 1)
    ) {
      return setError("Season must be a positive whole number.");
    }

    if (
      episodeList.some(
        (value) => !Number.isInteger(value) || value < 1
      )
    ) {
      return setError("Episode numbers must be positive whole numbers, separated by commas.");
    }

    if (new Set(episodeList).size !== episodeList.length) {
      return setError("Please remove duplicate episode numbers.");
    }

    if (episodeList.length > 0 && s === null) {
      return setError("Please enter a season when adding episodes.");
    }

    setBusy(true);
    setError("");

    const { error: insertError } = await supabase
      .from("cinema_watch_sessions")
      .insert({
        title_id: titleId,
        watched_on: date,
        season: s,
        episode: episodeList[0] ?? null,
        episodes: episodeList.length > 0 ? episodeList : null,
        note: note.trim().slice(0, 200) || null,
      });

    if (insertError) {
      setBusy(false);
      return setError(insertError.message);
    }

    setSeason("");
    setEpisodes("");
    setNote("");
    await load();
    setBusy(false);
  }

  async function remove(id: string) {
    if (busy) return;

    if (!window.confirm("Remove this watching session?")) return;

    setBusy(true);
    setError("");

    const { error: deleteError } = await supabase
      .from("cinema_watch_sessions")
      .delete()
      .eq("id", id);

    if (deleteError) {
      setBusy(false);
      return setError(deleteError.message);
    }

    await load();
    setBusy(false);
  }

  return (
    <section className="mt-6 rounded-2xl border border-white/15 bg-white/5 p-5">
      <h2 className="font-serif text-xl">Watching sessions</h2>
      <p className="mt-1 text-xs opacity-70">
        Group multiple episodes from the same season into one session.
      </p>

      {rows.length === 0 ? (
        <p className="mt-3 text-sm italic opacity-70">
          No sessions yet.
        </p>
      ) : (
        <ul className="mt-3 space-y-3 text-sm">
          {rows.map((r) => {
            const episodeList =
              r.episodes?.length
                ? r.episodes
                : r.episode
                  ? [r.episode]
                  : [];

            return (
              <li
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/10 p-3"
              >
                <div>
                  <p>{formatDate(r.watched_on)}</p>

                  <p className="mt-1 opacity-80">
                    {r.season ? `Season ${r.season}` : "Season not specified"}
                    {episodeList.length > 0
                      ? ` · Episodes ${episodeList.join(", ")}`
                      : ""}
                    {r.note ? ` · ${r.note}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void remove(r.id)}
                  disabled={busy}
                  className="text-xs text-red-300 underline disabled:opacity-50"
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="text-xs">
          Date
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`mt-1 block ${inputClass}`}
          />
        </label>

        <label className="text-xs">
          Season
          <input
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            inputMode="numeric"
            placeholder="e.g. 2"
            className={`mt-1 block w-20 ${inputClass}`}
          />
        </label>

        <label className="text-xs">
          Episodes
          <input
            value={episodes}
            onChange={(e) => setEpisodes(e.target.value)}
            inputMode="numeric"
            placeholder="e.g. 3, 4, 5"
            className={`mt-1 block w-36 ${inputClass}`}
          />
        </label>

        <label className="text-xs">
          Note (optional)
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            className={`mt-1 block w-48 ${inputClass}`}
          />
        </label>

        <button
          type="button"
          onClick={() => void add()}
          disabled={busy}
          className="rounded-full bg-[#8E1F2F] px-4 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {busy ? "Saving..." : "Add session"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}