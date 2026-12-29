"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type ClubRow = {
  id: string;
  name: string;
  description: string | null;
  is_owner: boolean;
  member_count: number;
  current_title: string | null;
};

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function ClubsContent() {
  const router = useRouter();
  const [clubs, setClubs] = useState<ClubRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data, error: loadError } = await supabase.rpc("get_my_film_clubs");
    if (loadError) setError("Couldn't load your clubs: " + loadError.message);
    else setClubs((data ?? []) as ClubRow[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    if (!name.trim()) return setError("Please give your club a name.");

    setBusy(true);
    setError("");

    const { data, error: createError } = await supabase.rpc("create_film_club", {
      p_name: name.trim(),
      p_description: description.trim() || null,
    });

    setBusy(false);

    if (createError || !data) return setError(createError?.message ?? "Couldn't create the club.");

    router.push(`/cinema/clubs/${data as string}`);
  }

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">The Reading Nook Cinema</p>
          <h1 className="font-serif text-4xl">Film clubs</h1>
          <p className="mt-1 text-sm opacity-80">Pick a film together, watch it, and compare notes.</p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}

        <button
          type="button"
          onClick={() => setShowForm((c) => !c)}
          className="mb-4 rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white hover:bg-[#A62A3C]"
        >
          {showForm ? "Close" : "+ Start a film club"}
        </button>

        {showForm && (
          <form onSubmit={create} className="mb-8 space-y-3 rounded-2xl bg-white/95 p-5 text-[#2B2024]">
            <label className="block text-sm font-medium">
              Club name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={`mt-1 ${inputClass}`} />
            </label>
            <label className="block text-sm font-medium">
              Welcome message (optional)
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} className={`mt-1 ${inputClass}`} />
            </label>
            <button type="submit" disabled={busy} className="rounded-full bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50">
              {busy ? "Creating..." : "Create club"}
            </button>
          </form>
        )}

        {loading ? (
          <p>Checking the guest list...</p>
        ) : clubs.length === 0 ? (
          <p className="text-sm italic opacity-70">
            You&apos;re not in a film club yet. Start one, or open an invitation link from a friend.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {clubs.map((club) => (
              <li key={club.id}>
                <Link
                  href={`/cinema/clubs/${club.id}`}
                  className="block rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:bg-white/10"
                >
                  <p className="font-serif text-xl">🍿 {club.name}</p>
                  <p className="text-xs opacity-70">
                    {club.is_owner ? "Owner" : "Member"} · {club.member_count}{" "}
                    {club.member_count === 1 ? "member" : "members"}
                  </p>
                  <p className="mt-2 text-sm">
                    {club.current_title ? `Now watching: ${club.current_title}` : "Nothing picked yet"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

export default function FilmClubsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <ClubsContent />
    </Suspense>
  );
}