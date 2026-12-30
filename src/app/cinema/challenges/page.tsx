"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const CARDS = [
  { n: 1, href: "/cinema/challenges/wheels", icon: "🎡", title: "The Wheel", tag: "Spin for your next watch", bg: "linear-gradient(160deg,#F7C6C7,#CFCBF0)", ready: true },
  { n: 2, href: "/cinema/challenges/genres", icon: "🗂️", title: "Genre Lists", tag: "One list per genre", bg: "linear-gradient(160deg,#FBE0B5,#CDE8C6)", ready: true },
  { n: 3, href: "/cinema/challenges/marathons", icon: "🛋️", title: "Marathons", tag: "Blankets, pillows, back to back", bg: "linear-gradient(160deg,#BFE3E8,#EBCBEF)", ready: true },
  { n: 4, href: "/cinema/challenges/chains", icon: "⛓️", title: "Chain Link", tag: "One film leads to the next", bg: "linear-gradient(160deg,#C9CED6,#A8DADC)", ready: true },
  { n: 5, href: "/cinema/challenges/alphabet", icon: "🔤", title: "Alphabet", tag: "A film for every letter", bg: "linear-gradient(160deg,#FFF1A8,#F9B4E3)", ready: true },
  { n: 6, href: "/cinema/challenges/oscars", icon: "🏆", title: "Oscars Death Race", tag: "Watch every nominee in time", bg: "linear-gradient(160deg,#F3D27A,#C98F2E)", ready: true },
];

function HubContent() {
  const router = useRouter();

  useEffect(() => {
    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) router.replace("/login");
    });
  }, [router]);

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-8 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">The Reading Nook Cinema</p>
          <h1 className="font-serif text-4xl">Challenges</h1>
          <p className="mt-1 text-sm opacity-80">Pick a poster.</p>
        </header>

        <ul className="grid grid-cols-2 gap-5 md:grid-cols-3">
          {CARDS.map((c) => {
            const poster = (
              <div
                className={`flex aspect-[2/3] flex-col justify-between rounded-lg border-4 border-white/80 p-4 text-center text-[#2B2024] shadow-xl ${
                  c.ready ? "transition hover:-translate-y-1" : "opacity-60"
                }`}
                style={{ background: c.bg, color: c.title === "Coming soon" ? "#F3E6D0" : undefined }}
              >
                <p className="text-[10px] uppercase tracking-[0.3em] opacity-70">Challenge no. {c.n}</p>
                <div>
                  <p className="text-6xl">{c.icon}</p>
                  <h2 className="mt-3 font-serif text-2xl font-bold uppercase leading-tight">{c.title}</h2>
                  <p className="mt-1 text-xs italic opacity-80">{c.tag}</p>
                </div>
                <p className="text-[10px] uppercase tracking-widest">{c.ready ? "Now showing" : "Coming soon"}</p>
              </div>
            );

            return (
              <li key={c.n}>
                {c.ready ? (
                  <Link href={c.href} aria-label={c.title}>{poster}</Link>
                ) : (
                  <div aria-label={`${c.title} (coming soon)`}>{poster}</div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}

export default function CinemaChallengesPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <HubContent />
    </Suspense>
  );
}