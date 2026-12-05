"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { banStatus, formatMoney, type Ownership } from "@/lib/library";

type Summary = {
  owned: number;
  yeeted: number;
  goal: number | null;
  wishCount: number;
  wishTotal: number;
  left: number | null;
  ban: "none" | "upcoming" | "active" | "ended";
};

function HubContent() {
  const router = useRouter();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const year = new Date().getFullYear();

      const { data: books, error: booksError } = await supabase
        .from("books")
        .select("ownership, price, purchased_on")
        .eq("owner_id", user.id)
        .not("ownership", "is", null);

      const { data: settings } = await supabase
        .from("library_settings")
        .select("owned_goal")
        .eq("user_id", user.id)
        .maybeSingle();

      const { data: budget } = await supabase
        .from("library_budgets")
        .select("budget, ban_start, ban_end")
        .eq("user_id", user.id)
        .eq("year", year)
        .maybeSingle();

      if (cancelled) return;

      if (booksError) {
        setError("Couldn't load your library: " + booksError.message);
        return;
      }

      const rows = (books ?? []) as {
        ownership: Ownership;
        price: number | null;
        purchased_on: string | null;
      }[];

      const wished = rows.filter((row) => row.ownership === "wishlist");
      const spent = rows
        .filter(
          (row) =>
            row.ownership === "owned" && row.purchased_on?.startsWith(`${year}-`)
        )
        .reduce((sum, row) => sum + (row.price ?? 0), 0);

      setSummary({
        owned: rows.filter((row) => row.ownership === "owned").length,
        yeeted: rows.filter((row) => row.ownership === "yeeted").length,
        goal: (settings?.owned_goal as number | null) ?? null,
        wishCount: wished.length,
        wishTotal: wished.reduce((sum, row) => sum + (row.price ?? 0), 0),
        left:
          budget?.budget != null ? (budget.budget as number) - spent : null,
        ban: banStatus(
          budget?.ban_start as string | null,
          budget?.ban_end as string | null
        ),
      });
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-6 py-10 text-[#453B32]">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="text-sm text-[#806b55] transition hover:text-[#4b3828]"
        >
          ← Back to my bookshelf
        </Link>

        <header className="mb-8 mt-6">
          <p className="mb-2 text-sm uppercase tracking-[0.2em] text-[#9B866A]">
            The Reading Nook
          </p>
          <h1 className="font-serif text-4xl">Dream library</h1>
          <p className="mt-3 max-w-xl text-[#786956]">
            The books on your shelves at home, and the ones you&apos;d love to
            bring home next.
          </p>
        </header>

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <Link
            href="/dream-library/bookcase"
            className="block rounded-2xl border border-[#E5D8C5] bg-white/80 p-6 transition hover:border-[#8B6F47] hover:shadow-md"
          >
            <p className="text-3xl">📚</p>
            <h2 className="mt-3 font-serif text-2xl">My bookcase</h2>
            <p className="mt-2 text-sm text-[#786956]">
              {summary
                ? `${summary.owned} ${summary.owned === 1 ? "book" : "books"} owned${
                    summary.goal != null ? ` of ${summary.goal}` : ""
                  }`
                : "Loading..."}
            </p>
            {summary && summary.yeeted > 0 && (
              <p className="text-xs text-[#8C7D6A]">
                {summary.yeeted} yeeted so far
              </p>
            )}
          </Link>

          <Link
            href="/dream-library/wishlist"
            className="block rounded-2xl border border-[#E5D8C5] bg-white/80 p-6 transition hover:border-[#8B6F47] hover:shadow-md"
          >
            <p className="text-3xl">🛒</p>
            <h2 className="mt-3 font-serif text-2xl">Wishlist and budget</h2>
            <p className="mt-2 text-sm text-[#786956]">
              {summary
                ? `${summary.wishCount} ${summary.wishCount === 1 ? "book" : "books"} · ${formatMoney(summary.wishTotal)}`
                : "Loading..."}
            </p>
            {summary && summary.left != null && (
              <p className="text-xs text-[#8C7D6A]">
                {formatMoney(summary.left)} left in this year&apos;s budget
              </p>
            )}
            {summary?.ban === "active" && (
              <p className="mt-1 text-xs text-[#B46D51]">
                Book-buying ban active
              </p>
            )}
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function DreamLibraryPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Opening your dream library...
        </main>
      }
    >
      <HubContent />
    </Suspense>
  );
}