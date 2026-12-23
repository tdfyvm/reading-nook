"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { formatDate, formatsLabel, unit, genresLabel } from "@/lib/challenges";

type Preview = {
  id: string;
  title: string;
  description: string | null;
  goal_type: "books" | "pages";
  goal_amount: number;
  start_date: string;
  end_date: string;
  owner_username: string | null;
  participants: number;
  already_joined: boolean;
  formats: string[] | null;
  genres_include: string[] | null;
  genres_exclude: string[] | null;
};

function JoinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [usePersonalGoal, setUserPersonalGoal] = useState(false);
  const [personalGoalAmount, setPersonalGoalAmount] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!token) {
        setError("This link is missing its code.");
        setLoading(false);
        return;
      }

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error: previewError } = await supabase.rpc(
        "get_challenge_by_token",
        { p_token: token }
      );

      if (cancelled) return;

      if (previewError || !data) {
        setError("This link isn't valid, or the challenge is no longer shared.");
      } else {
        setPreview(data as Preview);
      }

      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [token, router]);

  async function join() {
    if (busy) return;
        if (
      usePersonalGoal &&
      (!Number.isInteger(Number(personalGoalAmount)) ||
        Number(personalGoalAmount) < 1 ||
        Number(personalGoalAmount) > 100000)
    ) {
      setError("Enter a whole number between 1 and 100000 for your personal goal.");
      return;
    }
    setBusy(true);
    setError("");

    const { data, error: joinError } = await supabase.rpc(
  "join_reading_challenge",
  {
    p_token: token,
    p_personal_goal_amount: usePersonalGoal
      ? Number(personalGoalAmount)
      : null,
  }
);

    if (joinError || !data) {
      setError(joinError?.message ?? "Couldn't join the challenge.");
      setBusy(false);
      return;
    }

    router.push(`/challenges/${data as string}`);
  }

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-6 py-10 text-[#453B32]">
      <div className="mx-auto max-w-xl">
        <Link
          href="/challenges"
          className="text-sm text-[#806b55] transition hover:text-[#4b3828]"
        >
          ← My challenges
        </Link>

        {loading ? (
          <p className="mt-8">Opening the invitation...</p>
        ) : error && !preview ? (
          <p role="alert" className="mt-8 text-red-700">
            {error}
          </p>
        ) : preview ? (
          <section className="mt-8 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
            <p className="text-sm uppercase tracking-[0.2em] text-[#9B866A]">
              You&apos;re invited to a reading challenge
            </p>
            <h1 className="mt-2 font-serif text-3xl">{preview.title}</h1>
            {preview.description && (
              <p className="mt-3 text-[#786956]">{preview.description}</p>
            )}

            <p className="mt-4 text-sm">
              Goal: {preview.goal_amount}{" "}
              {unit(preview.goal_type, preview.goal_amount)}
            </p>
            <div className="mt-5 rounded-xl border border-[#E5D8C5] bg-[#FAF5ED] p-4">
  <p className="font-medium">Your goal</p>

              {preview.formats && preview.formats.length > 0 && (
              <p className="mt-1 text-sm">Counts only: {formatsLabel(preview.formats)}
                          {preview.genres_include && preview.genres_include.length > 0 && (
              <p className="mt-1 text-sm">Only genres: {genresLabel(preview.genres_include)}</p>
            )}
            {preview.genres_exclude && preview.genres_exclude.length > 0 && (
              <p className="mt-1 text-sm">Not counting: {genresLabel(preview.genres_exclude)}</p>
            )}
              </p>
            )}

  <label className="mt-3 flex items-center gap-2 text-sm">
    <input
      type="radio"
      name="personalGoal"
      checked={!usePersonalGoal}
      onChange={() => setUserPersonalGoal(false)}
    />
    Keep the original goal ({preview.goal_amount}{" "}
    {unit(preview.goal_type, preview.goal_amount)})
  </label>

  <label className="mt-3 flex items-center gap-2 text-sm">
    <input
      type="radio"
      name="personalGoal"
      checked={usePersonalGoal}
      onChange={() => setUserPersonalGoal(true)}
    />
    Set my own goal
  </label>

  {usePersonalGoal && (
    <input
      type="number"
      min="1"
      max="100000"
      step="1"
      value={personalGoalAmount}
      onChange={(event) => setPersonalGoalAmount(event.target.value)}
      placeholder={`Your goal in ${preview.goal_type}`}
      className="mt-3 w-full rounded-xl border border-[#D8C8B2] bg-white px-3 py-2 text-sm"
    />
  )}
</div>
            <p className="mt-1 text-sm text-[#8C7D6A]">
              {formatDate(preview.start_date)} → {formatDate(preview.end_date)}
              {" · "}by {preview.owner_username ?? "a reader"}
              {" · "}
              {preview.participants}{" "}
              {preview.participants === 1 ? "reader" : "readers"}
            </p>

                        <p className="mt-4 rounded-xl bg-[#FAF5ED] p-3 text-xs text-[#786956]">
              If you join, the other readers see your progress as a number.
              Which books you read stays private unless you choose to share
              them on the challenge page.
            </p>

            {error && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {error}
              </p>
            )}

            {preview.already_joined ? (
              <Link
                href={`/challenges/${preview.id}`}
                className="mt-5 inline-block rounded-full bg-[#65795A] px-5 py-3 text-sm text-white hover:bg-[#536849]"
              >
                You&apos;re already in. Open it
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void join()}
                disabled={busy}
                className="mt-5 rounded-full bg-[#65795A] px-5 py-3 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
              >
                {busy ? "Joining..." : "Join this challenge"}
              </button>
            )}
          </section>
        ) : null}
      </div>
    </main>
  );
}

export default function JoinChallengePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Opening the invitation...
        </main>
      }
    >
      <JoinContent />
    </Suspense>
  );
}