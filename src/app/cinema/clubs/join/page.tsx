"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

function JoinContent() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) router.replace("/login");
      else setReady(true);
    });
  }, [router]);

  async function join() {
    if (busy) return;
    setBusy(true);
    setError("");

    const { data, error: joinError } = await supabase.rpc("join_film_club", { p_token: token });

    if (joinError || !data) {
      setBusy(false);
      return setError(joinError?.message ?? "Couldn't join the club.");
    }

    router.push(`/cinema/clubs/${data as string}`);
  }

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0]">
      <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
        <p className="text-5xl">🎟️</p>
        <h1 className="mt-2 font-serif text-3xl">You&apos;re invited to a film club</h1>
        {!token ? (
          <p className="mt-4 text-sm text-red-300">This link is missing its code.</p>
        ) : (
          <button
            type="button"
            onClick={() => void join()}
            disabled={!ready || busy}
            className="mt-5 rounded-full bg-[#8E1F2F] px-6 py-3 text-sm text-white disabled:opacity-50"
          >
            {busy ? "Joining..." : "Join the club"}
          </button>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
        <p className="mt-5 text-xs">
          <Link href="/cinema/clubs" className="underline">My film clubs</Link>
        </p>
      </div>
    </main>
  );
}

export default function JoinFilmClubPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <JoinContent />
    </Suspense>
  );
}