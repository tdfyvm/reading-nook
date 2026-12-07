"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Confetti from "@/components/Confetti";
import { loadSeries } from "@/lib/series";

const KEY = "reading-nook-series-state";

export default function SeriesCelebration({ refreshKey = 0 }: { refreshKey?: number }) {
  const [done, setDone] = useState<{ id: string; name: string }[]>([]);
  const [confetti, setConfetti] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      const { summaries, userId, error } = await loadSeries();
      if (cancelled || !userId || error) return;

      try {
        const stored: Record<string, string> = JSON.parse(
          window.localStorage.getItem(KEY) ?? "{}"
        );

        // Only a series seen as unfinished that is now finished is celebrated
        const fresh = summaries.filter(
          (series) => series.status === "finished" && stored[series.id] === "o"
        );

        const next: Record<string, string> = { ...stored };
        summaries.forEach((series) => {
          next[series.id] = series.complete ? "f" : "o";
        });
        window.localStorage.setItem(KEY, JSON.stringify(next));

        if (fresh.length > 0) {
          setDone(fresh.map((series) => ({ id: series.id, name: series.name })));
          setConfetti(true);
        }
      } catch {
        // Storage unavailable: skip the celebration
      }
    }

    void check();

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <>
      <Confetti active={confetti} onDone={() => setConfetti(false)} />

      {done.length > 0 && (
        <section className="mb-8 rounded-2xl border border-[#CFDCC4] bg-[#F0F6EA] p-6 text-center">
          <p className="text-4xl">🎉</p>
          <h3 className="mt-2 font-serif text-2xl">
            {done.length === 1 ? "Series finished!" : "Series finished!"}
          </h3>
          <p className="mt-2 text-[#556B4A]">
            You finished{" "}
            {done.map((series, index) => (
              <span key={series.id}>
                {index > 0 && ", "}
                <Link href={`/series/${series.id}`} className="font-semibold underline">
                  {series.name}
                </Link>
              </span>
            ))}
            . What a journey. Well done!
          </p>
          <button
            type="button"
            onClick={() => setDone([])}
            className="mt-4 rounded-full border border-[#B9CBAB] px-5 py-2 text-sm hover:bg-white"
          >
            Thanks!
          </button>
        </section>
      )}
    </>
  );
}