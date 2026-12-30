"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { posterSrc, type Title } from "@/lib/cinema";

const SEATS: { href: string; icon: string; label: string; ready: boolean }[] = [
  { href: "/cinema/vault", icon: "🎞️", label: "The Vault", ready: true },
  { href: "/cinema/actors", icon: "🎭", label: "Actors", ready: true },
  { href: "/cinema/directors", icon: "🎬", label: "Directors", ready: true },
  { href: "/cinema/challenges", icon: "🏆", label: "Challenges", ready: true },
  { href: "/cinema/calendar", icon: "📅", label: "Calendar", ready: true },
  { href: "/cinema/clubs", icon: "🍿", label: "Film clubs", ready: true },
  { href: "/cinema/books", icon: "📚", label: "Book to screen", ready: true },
  { href: "/cinema/stats", icon: "📊", label: "Box Office", ready: true },
  { href: "/cinema/shop", icon: "📀", label: "Blockbuster Video", ready: true },
];

const CARTS = [
  { icon: "🍿", name: "Popcorn", color: "#C0392B" },
  { icon: "🥤", name: "Soda", color: "#2E6FB0" },
  { icon: "🌮", name: "Nachos", color: "#E0A526" },
  { icon: "🍬", name: "Candy", color: "#D9548F" },
  { icon: "🍦", name: "Ice cream", color: "#2FA39A" },
];

function Seat({ seat }: { seat: (typeof SEATS)[number] }) {
  const body = (
    <div className="relative mx-auto w-full max-w-[8.5rem]">
      <div className="flex h-16 items-center justify-center rounded-t-3xl border-2 border-[#5E1220] bg-[#8E1F2F] text-3xl shadow-inner">
        {seat.icon}
      </div>
      <div className="relative flex h-9 items-center justify-center rounded-b-xl border-2 border-t-0 border-[#5E1220] bg-[#A62A3C] px-1 text-center text-[11px] font-medium leading-tight text-white">
        {seat.label}
        {!seat.ready && (
          <span className="absolute -top-2 right-1 rounded bg-black/70 px-1 text-[8px] uppercase">soon</span>
        )}
      </div>
      <span aria-hidden="true" className="absolute -left-1 bottom-1 h-8 w-2 rounded bg-[#5E1220]" />
      <span aria-hidden="true" className="absolute -right-1 bottom-1 h-8 w-2 rounded bg-[#5E1220]" />
    </div>
  );

  return seat.ready ? (
    <Link href={seat.href} className="block transition hover:-translate-y-1 hover:brightness-110" aria-label={seat.label}>
      {body}
    </Link>
  ) : (
    <div className="opacity-60" title="Coming soon" aria-label={`${seat.label} (coming soon)`}>
      {body}
    </div>
  );
}

function Cart({
  item,
  active,
  onClick,
}: {
  item: (typeof CARTS)[number];
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={item.name}
      className={`block w-full text-center transition hover:-translate-y-1 ${active ? "brightness-125" : ""}`}
    >
      <span
        className="mx-auto mb-1 block rounded bg-[#2B2024] px-1 py-0.5 text-[10px] font-bold uppercase tracking-wide"
        style={{ color: item.color }}
      >
        {item.name}
      </span>
      <span
        className="block h-4"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, ${item.color} 0 9px, #FFF7E8 9px 18px)`,
          clipPath: "polygon(6% 0, 94% 0, 100% 100%, 0 100%)",
        }}
      />
      <span className="relative mx-auto block h-14 w-[88%] border-x-4 border-[#5A3A22] bg-[#FFF1D6]">
        <span className="absolute inset-x-0 top-1 text-3xl leading-none">{item.icon}</span>
        <span className="absolute inset-x-0 bottom-0 h-4 bg-[#7A5232]" />
      </span>
      <span className="mx-auto block h-1.5 w-[96%] rounded bg-[#4A2F1E]" />
      <span className="mx-auto -mt-0.5 flex w-[72%] justify-between">
        <span className="h-3 w-3 rounded-full bg-[#2B2024] ring-2 ring-[#8C7D6A]" />
        <span className="h-3 w-3 rounded-full bg-[#2B2024] ring-2 ring-[#8C7D6A]" />
      </span>
    </button>
  );
}

function Lamp({ scale = 1, stem = 44 }: { scale?: number; stem?: number }) {
  return (
    <span className="relative inline-block" aria-hidden="true">
      <span
        className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          width: 240 * scale,
          height: 240 * scale,
          background:
            "radial-gradient(circle, rgba(255,214,140,0.55) 0%, rgba(255,190,100,0.2) 40%, rgba(255,170,80,0) 70%)",
        }}
      />
      <span
        className="relative mx-auto block"
        style={{
          width: 44 * scale,
          height: 28 * scale,
          clipPath: "polygon(18% 0, 82% 0, 100% 100%, 0 100%)",
          backgroundColor: "#FFE3A3",
        }}
      />
      <span className="relative mx-auto block bg-[#4B3626]" style={{ width: 4 * scale, height: stem }} />
      <span className="relative mx-auto block rounded-sm bg-[#4B3626]" style={{ width: 28 * scale, height: 6 * scale }} />
    </span>
  );
}

function Armchair() {
  return (
    <div className="w-24" aria-hidden="true">
      <div className="h-14 rounded-t-3xl bg-[#8E4B3A]" />
      <div className="-mt-2 flex items-end">
        <span className="h-10 w-5 rounded-xl bg-[#7A3F30]" />
        <span className="h-8 flex-1 rounded-lg bg-[#A85C48]" />
        <span className="h-10 w-5 rounded-xl bg-[#7A3F30]" />
      </div>
      <span className="mx-2 block h-2 bg-[#3A2218]" />
    </div>
  );
}

function CinemaContent() {
  const router = useRouter();
  const [favorites, setFavorites] = useState<Title[]>([]);
  const [snack, setSnack] = useState<string | null>(null);

    useEffect(() => {
    let cancelled = false;

    async function load() {
      console.log("Starting Supabase getUser");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      console.log("Cinema auth result:", { user, authError });

      if (cancelled) return;

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error } = await supabase
        .from("cinema_titles")
        .select("id, title, poster_path, poster_url, media_type, watched_on, finished_on, started_on, favorited_at, created_at")
        .eq("favorite", true)

      if (error) {
        console.error("Couldn't load cinema favourites:", error);
      } else {
        console.log("Cinema favourites returned:", data);
      }

      const key = (r: Record<string, string | null>) =>
        r.finished_on ?? r.watched_on ?? r.started_on ?? (r.created_at as string).slice(0, 10);

      const sorted = ((data ?? []) as unknown as Record<string, string | null>[]).sort(
        (a, b) =>
          key(a).localeCompare(key(b)) ||
          (a.favorited_at ?? "").localeCompare(b.favorited_at ?? "")
      );

      if (!cancelled) {
        setFavorites(sorted.slice(-5) as unknown as Title[]);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const chosen = CARTS.find((item) => item.name === snack);

  return (
    <main className="min-h-screen bg-[#120C10] px-4 py-6 text-[#F3E6D0]">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5 text-center">
          <p className="text-xs uppercase tracking-[0.4em] text-[#E8B86A]">The Reading Nook</p>
          <h1 className="font-serif text-4xl">Cinema</h1>
        </header>

        <section aria-label="Favourites on the big screen" className="mx-auto max-w-4xl">
          <div
            className="rounded-t-[2.5rem] border-4 border-[#3A3036] bg-[#F2EBDD] px-4 pb-5 pt-4 text-[#2B2024]"
            style={{ boxShadow: "0 0 70px 10px rgba(255,236,200,0.25)" }}
          >
            <p className="text-center text-xs uppercase tracking-[0.3em] text-[#8E1F2F]">
              Now showing · my favourites
            </p>

            {favorites.length === 0 ? (
              <p className="py-10 text-center text-sm italic opacity-70">
                The screen is dark. Open a film or series and click its ⭐ to put it up here (up to 5).
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap justify-center gap-3">
                {favorites.map((f) => (
                  <Link
                    key={f.id}
                    href={`/cinema/title/${f.id}`}
                    className="block w-24 transition hover:scale-105 sm:w-32"
                    title={f.title}
                  >
                    <BookThumb title={f.title} src={posterSrc(f)} className="aspect-[2/3] w-full rounded-md shadow-lg" />
                  </Link>
                ))}
              </div>
            )}
          </div>
          <div aria-hidden="true" className="mx-auto h-3 w-[96%] rounded-b-full bg-gradient-to-b from-white/20 to-transparent" />
        </section>

        <div className="mt-8 grid gap-6 md:grid-cols-[7rem_1fr_15rem]">
          <Link href="/" className="group mx-auto flex w-24 flex-col items-center self-end" aria-label="Back to the library">
            <span className="rounded bg-[#2E8B57] px-2 py-0.5 text-[10px] font-bold tracking-widest text-white shadow-[0_0_12px_rgba(46,139,87,0.8)]">
              EXIT
            </span>
            <span className="mt-1 flex h-52 w-full items-center justify-end rounded-t-lg border-4 border-[#4A2F1E] bg-[#6B4529] pr-2 transition group-hover:bg-[#7A5232]">
              <span className="h-3 w-3 rounded-full bg-[#E8B86A]" />
            </span>
            <span className="mt-2 text-center text-xs underline">Back to the library</span>
          </Link>

          <section aria-label="Pages" className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {SEATS.map((seat) => (
                <Seat key={seat.href} seat={seat} />
              ))}
            </div>
            <p className="mt-6 text-center text-xs opacity-60">Take a seat to open a page.</p>
          </section>

          <aside aria-label="Food court" className="rounded-2xl border border-white/10 bg-[#1F151A] p-4">
            <p className="text-center text-xs uppercase tracking-widest text-[#E8B86A]">Food court</p>
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5">
              {CARTS.map((item, index) => (
                <div key={item.name} className={index === CARTS.length - 1 ? "col-span-2 mx-auto w-1/2" : ""}>
                  <Cart item={item} active={snack === item.name} onClick={() => setSnack(snack === item.name ? null : item.name)} />
                </div>
              ))}
            </div>
            {chosen && (
              <p className="mt-4 rounded-lg bg-white/10 p-2 text-center text-xs">
                {chosen.icon} {chosen.name}: something tasty is coming soon.
              </p>
            )}
          </aside>
        </div>

        <section
          aria-label="Lounge"
          className="relative mt-10 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#1B1217] to-[#2A1B1F] px-6 pb-6 pt-14"
        >
          <p className="absolute left-0 right-0 top-3 text-center text-xs uppercase tracking-[0.3em] opacity-60">
            The lounge
          </p>
          <div className="relative mx-auto flex max-w-3xl items-end justify-center gap-6 sm:gap-10">
            <Lamp />
            <Armchair />
            <div className="w-28 text-center" aria-hidden="true">
              <div className="flex justify-center gap-2 text-2xl">
                <span>☕</span>
                <span>📖</span>
              </div>
              <span className="mx-auto block h-2 w-full rounded bg-[#7A5232]" />
              <span className="mx-auto block h-12 w-2 bg-[#4A2F1E]" />
            </div>
            <Armchair />
            <Lamp scale={0.85} stem={36} />
          </div>
          <span aria-hidden="true" className="mt-2 block h-2 rounded bg-[#3A2218]" />
        </section>
      </div>
    </main>
  );
}

export default function CinemaPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#120C10] p-8 text-[#F3E6D0]">Dimming the lights...</main>}>
      <CinemaContent />
    </Suspense>
  );
}