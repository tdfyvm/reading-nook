"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { normalizeKey } from "@/lib/library";

type BoostBook = {
  title: string;
  author: string | null;
  position: number | null;
  cover_id: number | null;
};

type Boost = {
  id: string;
  from_username: string;
  series_name: string;
  series_author: string | null;
  total_books: number | null;
  note: string | null;
  books: BoostBook[];
};

export default function SeriesBoosts({ onChanged }: { onChanged?: () => void }) {
  const [boosts, setBoosts] = useState<Boost[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase.rpc("get_my_series_boosts");
    if (loadError) return;
    setBoosts((data ?? []) as Boost[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function accept(boost: Boost) {
    if (busyId) return;
    setBusyId(boost.id);
    setError("");
    setMessage("");

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Please log in again.");

      const { data: allSeries, error: seriesError } = await supabase
        .from("book_series")
        .select("id, name")
        .eq("owner_id", user.id);
      if (seriesError) throw new Error(seriesError.message);

      let seriesId = (allSeries ?? []).find(
        (item) =>
          (item.name as string).toLowerCase() === boost.series_name.trim().toLowerCase()
      )?.id as string | undefined;

      if (!seriesId) {
        const { data: created, error: createError } = await supabase
          .from("book_series")
          .insert({
            owner_id: user.id,
            name: boost.series_name.slice(0, 150),
            author: boost.series_author?.slice(0, 200) ?? null,
            total_books: boost.total_books,
          })
          .select("id")
          .single();
        if (createError || !created) throw new Error(createError?.message ?? "Couldn't create the series.");
        seriesId = created.id as string;
      }

      const { data: mine, error: mineError } = await supabase
        .from("books")
        .select("id, title, author, series_id")
        .eq("owner_id", user.id);
      if (mineError) throw new Error(mineError.message);

      const toInsert: Record<string, unknown>[] = [];

      for (const book of boost.books) {
        const key = normalizeKey(book.title);
        const authorKey = normalizeKey(book.author ?? "");

        const existing = (mine ?? []).find(
          (item) =>
            normalizeKey(item.title as string) === key &&
            (!authorKey || normalizeKey(item.author as string) === authorKey)
        );

        if (existing) {
          if (!existing.series_id) {
            await supabase
              .from("books")
              .update({ series_id: seriesId, series_position: book.position })
              .eq("id", existing.id)
              .eq("owner_id", user.id);
          }
          continue;
        }

        toInsert.push({
          owner_id: user.id,
          title: book.title.slice(0, 300),
          author: (book.author || "Unknown author").slice(0, 300),
          status: "Want to read",
          rating: 0,
          cover_id: book.cover_id,
          series_id: seriesId,
          series_position: book.position,
        });
      }

      if (toInsert.length > 0) {
        const { error: insertError } = await supabase.from("books").insert(toInsert);
        if (insertError) throw new Error(insertError.message);
      }

      const { error: respondError } = await supabase.rpc("respond_series_boost", {
        p_id: boost.id,
        p_status: "accepted",
      });
      if (respondError) throw new Error(respondError.message);

      setMessage(`"${boost.series_name}" was added to your series.`);
      await load();
      onChanged?.();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  async function dismiss(boost: Boost) {
    if (busyId) return;
    setBusyId(boost.id);
    setError("");

    const { error: respondError } = await supabase.rpc("respond_series_boost", {
      p_id: boost.id,
      p_status: "dismissed",
    });

    setBusyId(null);

    if (respondError) {
      setError(respondError.message);
      return;
    }

    setBoosts((current) => current.filter((item) => item.id !== boost.id));
  }

  if (boosts.length === 0 && !message && !error) return null;

  return (
    <section className="mb-8 rounded-2xl border border-[#D9C9A8] bg-[#FFFAEE] p-5">
      <h3 className="font-serif text-xl">
        {boosts.length === 1 ? "A friend boosted a series to you" : "Series boosted to you"}
      </h3>

      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-2 text-sm text-green-800">
          {message}
        </p>
      )}

      <ul className="mt-3 space-y-4">
        {boosts.map((boost) => (
          <li key={boost.id} className="rounded-xl bg-white/70 p-4">
            <p className="text-sm text-[#8C7D6A]">
              <strong>{boost.from_username}</strong> thinks you&apos;ll love
            </p>
            <p className="font-serif text-xl">{boost.series_name}</p>
            {boost.series_author && (
              <p className="text-sm text-[#75634D]">by {boost.series_author}</p>
            )}
            <p className="mt-1 text-xs text-[#8C7D6A]">
              {boost.total_books
                ? `${boost.total_books} books`
                : `${boost.books.length} ${boost.books.length === 1 ? "book" : "books"} shared`}
              {boost.books.length > 0 &&
                ` · ${boost.books
                  .slice(0, 4)
                  .map((book) => book.title.replace(/\s*\([^)]*\)\s*$/, ""))
                  .join(", ")}${boost.books.length > 4 ? "…" : ""}`}
            </p>

            {boost.note && (
              <p className="mt-3 whitespace-pre-wrap rounded-lg bg-[#FAF5ED] p-3 text-sm italic">
                “{boost.note}”
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void accept(boost)}
                disabled={busyId !== null}
                className="rounded-full bg-[#65795A] px-4 py-2 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
              >
                Add to my to-read
              </button>
              <button
                type="button"
                onClick={() => void dismiss(boost)}
                disabled={busyId !== null}
                className="rounded-full border border-[#D8CCBA] px-4 py-2 text-sm disabled:opacity-50"
              >
                No thanks
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}