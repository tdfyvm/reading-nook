"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export default function LinkedTbrCard({ challengeId }: { challengeId: string }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      const { data: settings } = await supabase
        .from("library_settings")
        .select("tbr_challenge_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (cancelled) return;

      if ((settings?.tbr_challenge_id as string | null) !== challengeId) {
        setCount(null);
        return;
      }

      const { count: total, error: countError } = await supabase
        .from("books")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .eq("ownership", "owned")
        .eq("status", "Want to read");

      if (cancelled) return;

      if (countError) {
        setError(countError.message);
        return;
      }

      setUserId(user.id);
      setCount(total ?? 0);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [challengeId]);

  async function unlink() {
    if (!userId) return;

    const { error: saveError } = await supabase
      .from("library_settings")
      .upsert({ user_id: userId, tbr_challenge_id: null }, { onConflict: "user_id" });

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setCount(null);
  }

  if (count === null && !error) return null;

  return (
    <section className="mt-6 rounded-2xl border border-[#E8D9A8] bg-[#FFF8E0] p-6">
      <p className="text-xs uppercase tracking-[0.2em] text-[#9B866A]">
        My physical TBR
      </p>
      <p className="mt-1 font-serif text-3xl">
        {count} {count === 1 ? "book" : "books"} to read
      </p>
      <p className="mt-1 text-sm text-[#786956]">
        Unread books on my bookcase, linked to this challenge. Only you see
        this card.
      </p>

      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <Link href="/dream-library/bookcase" className="underline">
          Open my bookcase
        </Link>
        <button type="button" onClick={() => void unlink()} className="underline">
          Unlink
        </button>
      </div>
    </section>
  );
}