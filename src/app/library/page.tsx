"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useReadingTimer } from "@/lib/useReadingTimer";
import { clock } from "@/lib/sessions";
import ReadingTimerCard, { type ReadingBook } from "@/components/ReadingTimerCard";
import SignInSheet from "@/components/SignInSheet";

const SPINES = [
  "#B5654A", "#6F8F72", "#D9A441", "#8E6F9C", "#C9776D",
  "#5F8CA3", "#E8C98B", "#7A5C3E", "#A9BC8E", "#C65A4A",
];

function rng(seed: number) {
  let x = seed % 2147483647;
  if (x <= 0) x += 2147483646;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

function Shelf({
  seed,
  count,
  lit,
  onLit,
}: {
  seed: number;
  count: number;
  lit?: number;
  onLit?: () => void;
}) {
  const next = rng(seed);
  const items = Array.from({ length: count }, () => ({
    w: 9 + Math.floor(next() * 10),
    h: 50 + Math.floor(next() * 30),
    c: SPINES[Math.floor(next() * SPINES.length)],
    lean: next() > 0.94,
  }));

  return (
    <div>
      <div className="flex items-end gap-[2px] px-2" style={{ height: 88 }}>
        {items.map((item, index) =>
          index === lit ? (
            <button
              key={index}
              type="button"
              onClick={onLit}
              title="The sign-in sheet"
              aria-label="Open the sign-in sheet"
              className="relative z-10 shrink-0 rounded-sm transition hover:-translate-y-1"
              style={{
                width: 16,
                height: 84,
                background: "#F6D77A",
                border: "1px solid #FFF3C4",
                boxShadow:
                  "0 0 14px 5px rgba(255,214,120,0.9), 0 0 36px 12px rgba(255,190,90,0.5)",
              }}
            />
          ) : (
            <span
              key={index}
              className="shrink-0 rounded-sm"
              style={{
                width: item.w,
                height: item.h,
                backgroundColor: item.c,
                boxShadow: "inset 2px 0 0 rgba(255,255,255,.25), inset -2px 0 0 rgba(0,0,0,.2)",
                transform: item.lean ? "rotate(6deg)" : undefined,
              }}
            />
          )
        )}
      </div>
      <div className="h-2 rounded-sm bg-[#6B4A2F]" />
    </div>
  );
}

function Bookcase({
  rows,
  perRow,
  seed,
  dim,
  lit,
  onLit,
}: {
  rows: number;
  perRow: number;
  seed: number;
  dim: string;
  lit?: { row: number; index: number };
  onLit?: () => void;
}) {
  return (
    <div
      className={`${dim} overflow-hidden rounded-t-lg border-4 border-[#3A2414] bg-[#24160D] p-2 shadow-xl`}
    >
      {Array.from({ length: rows }, (_, row) => (
        <Shelf
          key={row}
          seed={seed + row * 7}
          count={perRow}
          lit={lit && lit.row === row ? lit.index : undefined}
          onLit={onLit}
        />
      ))}
    </div>
  );
}

function Lamp({
  on,
  dark,
  scale = 1,
  stem = 34,
  glow = 240,
  onClick,
  label,
}: {
  on: boolean;
  dark: boolean;
  scale?: number;
  stem?: number;
  glow?: number;
  onClick?: () => void;
  label?: string;
}) {
  const parts = (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 z-[25] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-700"
        style={{
          top: 14 * scale,
          width: glow,
          height: glow,
          opacity: on ? (dark ? 1 : 0.3) : 0,
          background:
            "radial-gradient(circle, rgba(255,214,140,0.75) 0%, rgba(255,190,100,0.28) 38%, rgba(255,170,80,0) 70%)",
        }}
      />
      <span
        className="mx-auto block"
        style={{
          width: 46 * scale,
          height: 30 * scale,
          clipPath: "polygon(18% 0, 82% 0, 100% 100%, 0 100%)",
          backgroundColor: on ? "#FFE3A3" : "#CDBA92",
        }}
      />
      <span className="mx-auto block bg-[#4B3626]" style={{ width: 4 * scale, height: stem }} />
      <span
        className="mx-auto block rounded-sm bg-[#4B3626]"
        style={{ width: 30 * scale, height: 6 * scale }}
      />
    </>
  );

  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      className="relative inline-block cursor-pointer"
    >
      {parts}
    </button>
  ) : (
    <span className="relative inline-block">{parts}</span>
  );
}

function LibraryContent() {
  const router = useRouter();
  const timer = useReadingTimer();

  const [books, setBooks] = useState<ReadingBook[]>([]);
  const [showTimer, setShowTimer] = useState(false);
  const [showSheet, setShowSheet] = useState(false);
  const [sheetKey, setSheetKey] = useState(0);
  const [floorOn, setFloorOn] = useState(true);

  const loadBooks = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data } = await supabase
      .from("books")
      .select("id, title, author, current_page, total_pages")
      .eq("owner_id", user.id)
      .in("status", ["Reading", "Rereading"])
      .order("title", { ascending: true });

    setBooks((data ?? []) as ReadingBook[]);
  }, [router]);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("reading-nook-floor-lamp") === "off") {
        setFloorOn(false);
      }
    } catch {
      // ignore
    }
  }, []);

  function toggleFloor() {
    const next = !floorOn;
    setFloorOn(next);
    try {
      window.localStorage.setItem("reading-nook-floor-lamp", next ? "on" : "off");
    } catch {
      // ignore
    }
  }

  const dark = timer.status === "running";
  const dim = `transition duration-700 ${dark ? "brightness-[0.28] saturate-50" : ""}`;
  const active = timer.status === "running" || timer.status === "paused";

  return (
    <main
      className={`min-h-screen px-4 py-8 transition-colors duration-700 sm:px-8 ${
        dark ? "text-[#E8D9C0]" : "text-[#453B32]"
      }`}
      style={{ backgroundColor: dark ? "#140D08" : "#F8F5EE" }}
    >
      <div className="mx-auto max-w-6xl">
        <Link href="/" className="text-sm underline">
          ← Back to my bookshelf
        </Link>

        <header className="mb-6 mt-4">
          <p className="mb-1 text-sm uppercase tracking-[0.2em] opacity-70">
            The Reading Nook
          </p>
          <h1 className="font-serif text-4xl">The Library</h1>
          <p className="mt-1 text-sm opacity-80">
            Start a timer at the front desk, or open the glowing book to see your
            sign-in sheet.
          </p>
        </header>

        <div className="relative overflow-hidden rounded-3xl border-4 border-[#3A2414] shadow-2xl">
          <div aria-hidden="true" className={`absolute inset-0 ${dim}`}>
            <div
              className="absolute inset-x-0 top-0 h-[72%]"
              style={{
                background:
                  "repeating-linear-gradient(90deg, rgba(0,0,0,0.06) 0 2px, transparent 2px 46px), linear-gradient(180deg, #8C6A4B 0%, #6E4F36 100%)",
              }}
            />
            <div
              className="absolute inset-x-0 bottom-0 h-[28%]"
              style={{
                background:
                  "repeating-linear-gradient(90deg, #5A3B26 0 70px, #4A2F1E 70px 72px)",
                borderTop: "6px solid #3A2414",
              }}
            />
          </div>

          <div className="relative grid min-h-[640px] grid-cols-1 gap-8 p-6 md:grid-cols-[1fr_1.3fr_1fr]">
            {/* Left: lit bookcase and a reading table */}
            <div className="flex flex-col justify-between gap-8">
              <Bookcase
                rows={3}
                perRow={16}
                seed={11}
                dim={dim}
                lit={{ row: 1, index: 6 }}
                onLit={() => setShowSheet(true)}
              />

              <div className="relative mx-auto h-44 w-64">
                <div className={`absolute inset-0 ${dim}`}>
                  <span className="absolute bottom-6 left-0 h-14 w-2 rounded bg-[#6B4529]" />
                  <span className="absolute bottom-6 left-0 h-2 w-10 rounded bg-[#6B4529]" />
                  <span className="absolute bottom-0 left-1 h-6 w-1 bg-[#6B4529]" />
                  <span className="absolute bottom-6 right-0 h-14 w-2 rounded bg-[#6B4529]" />
                  <span className="absolute bottom-6 right-0 h-2 w-10 rounded bg-[#6B4529]" />
                  <span className="absolute bottom-0 right-1 h-6 w-1 bg-[#6B4529]" />
                  <span className="absolute bottom-[64px] left-10 right-10 h-3 rounded bg-[#9A6A43]" />
                  <span className="absolute bottom-0 left-14 h-16 w-2 bg-[#7A5232]" />
                  <span className="absolute bottom-0 right-14 h-16 w-2 bg-[#7A5232]" />
                  <span className="absolute bottom-[76px] left-14 text-lg">📖</span>
                  <span className="absolute bottom-[76px] right-14 text-lg">☕</span>
                </div>
                <div className="absolute bottom-[76px] left-1/2 -translate-x-1/2">
                  <Lamp on dark={dark} scale={0.8} stem={30} glow={260} />
                </div>
              </div>
            </div>

            {/* Middle: back wall and the front desk */}
            <div className="flex flex-col justify-between gap-8">
              <div>
                <div className="mb-3 flex justify-between px-4">
                  <Lamp on dark={dark} scale={0.7} stem={8} glow={200} />
                  <Lamp on dark={dark} scale={0.7} stem={8} glow={200} />
                </div>
                <Bookcase rows={3} perRow={28} seed={41} dim={dim} />
              </div>

              <button
                type="button"
                onClick={() => setShowTimer(true)}
                aria-label="Open the reading timer at the front desk"
                className="group relative mx-auto block w-full max-w-sm pt-24 text-center"
              >
                {active && (
                  <span className="absolute left-1/2 top-2 z-30 -translate-x-1/2 rounded-full bg-[#B3402F] px-3 py-1 font-mono text-sm text-white shadow-lg">
                    ⏱ {clock(timer.elapsedMs)}
                  </span>
                )}
                <div className="absolute right-8 top-10">
                  <Lamp on dark={dark} scale={0.8} stem={26} glow={240} />
                </div>
                <div className={`${dim} transition group-hover:brightness-110`}>
                  <span className="absolute left-8 top-[76px] block h-5 w-12 rounded-sm bg-[#C9776D]" />
                  <span className="absolute left-9 top-[64px] block h-3 w-10 rounded-sm bg-[#6F8F72]" />
                  <div className="h-4 rounded bg-[#A06E45]" />
                  <div className="flex h-24 items-center justify-center rounded-b-lg bg-[#6B4529] text-xs tracking-[0.4em] text-[#F3D9A0]">
                    FRONT DESK 🔔
                  </div>
                </div>
                <span className="mt-2 block text-xs underline">
                  {active ? "Session in progress" : "Reading timer"}
                </span>
              </button>
            </div>

            {/* Right: small bookcase and the cosy nook */}
            <div className="flex flex-col justify-between gap-8">
              <Bookcase rows={2} perRow={15} seed={77} dim={dim} />

              <div className="relative mx-auto h-72 w-full max-w-xs">
                <div className="absolute bottom-6 right-2">
                  <Lamp
                    on={floorOn}
                    dark={dark}
                    scale={1.5}
                    stem={120}
                    glow={420}
                    onClick={toggleFloor}
                    label={floorOn ? "Turn the floor lamp off" : "Turn the floor lamp on"}
                  />
                </div>

                <div className={`${dim} absolute inset-x-0 bottom-0 z-10`}>
                  <div className="relative mx-auto w-60">
                    <div className="h-20 rounded-t-[2rem] bg-[#9C5A45]" />
                    <div className="-mt-6 flex items-end">
                      <span className="h-16 w-8 rounded-2xl bg-[#8A4D3A]" />
                      <span className="mx-[-4px] h-12 flex-1 rounded-xl bg-[#B66F58]" />
                      <span className="mx-[-4px] h-12 flex-1 rounded-xl bg-[#B66F58]" />
                      <span className="h-16 w-8 rounded-2xl bg-[#8A4D3A]" />
                    </div>
                    <span className="absolute left-12 top-10 h-9 w-9 rotate-12 rounded-md bg-[#E8C98B]" />
                    <span className="absolute right-12 top-14 h-3 w-24 rounded bg-[#6F8F72]/80" />
                    <span className="mx-3 block h-3 bg-[#4A2F1E]" />
                  </div>
                  <span className="mx-auto -mt-1 block h-6 w-64 rounded-[50%] bg-[#6C3F36]/70" />
                </div>
                <span className={`${dim} absolute bottom-2 left-0 z-10 text-4xl`}>🪴</span>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs opacity-70">
          Click the floor lamp in the nook to switch it on or off. While the timer
          runs, only the lamps light the room.
        </p>
      </div>

      {showTimer && (
        <ReadingTimerCard
          timer={timer}
          books={books}
          onClose={() => setShowTimer(false)}
          onSaved={() => {
            setSheetKey((current) => current + 1);
            void loadBooks();
          }}
        />
      )}

      {showSheet && (
        <SignInSheet onClose={() => setShowSheet(false)} refreshKey={sheetKey} />
      )}
    </main>
  );
}

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Opening the library...
        </main>
      }
    >
      <LibraryContent />
    </Suspense>
  );
}