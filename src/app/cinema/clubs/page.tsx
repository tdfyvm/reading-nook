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
type Invite = { id: string; club_name: string; inviter: string };

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function ClubsContent() {
  const router = useRouter();
  const [clubs, setClubs] = useState<ClubRow[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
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

    const { data: inv } = await supabase.rpc("get_my_film_club_invitations");
    setInvites((inv ?? []) as Invite[]);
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

  async function answer(invite: Invite, accept: boolean) {
    setError("");

    if (accept) {
      const { data, error: acceptError } = await supabase.rpc("accept_film_club_invitation", { p_id: invite.id });
      if (acceptError || !data) return setError(acceptError?.message ?? "Couldn't join.");
      router.push(`/cinema/clubs/${data as string}`);
      return;
    }

    const { error: declineError } = await supabase.rpc("decline_film_club_invitation", { p_id: invite.id });
    if (declineError) return setError(declineError.message);
    await load();
  }

  const showing = clubs.filter((c) => c.current_title);

  return (
    <main className="min-h-screen bg-[#120C10] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/cinema" className="text-sm underline">← Back to the cinema</Link>

        <header className="mb-5 mt-4 text-center">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">The Reading Nook Cinema</p>
          <h1 className="font-serif text-4xl">Film clubs</h1>
        </header>

        {error && <p role="alert" className="mb-4 text-center text-sm text-red-300">{error}</p>}

        {invites.length > 0 && (
          <section className="mb-6 rounded-2xl border border-[#E8B86A]/50 bg-[#E8B86A]/10 p-4">
            <h2 className="font-serif text-xl">Invitations ({invites.length})</h2>
            <ul className="mt-2 space-y-2">
              {invites.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    <strong>{invite.club_name}</strong> · invited by {invite.inviter}
                  </span>
                  <span className="flex gap-2">
                    <button type="button" onClick={() => void answer(invite, true)} className="rounded-full bg-[#E8B86A] px-4 py-1.5 text-[#2B2024]">
                      Join
                    </button>
                    <button type="button" onClick={() => void answer(invite, false)} className="rounded-full border border-white/25 px-4 py-1.5">
                      Decline
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label="Screen" className="mx-auto max-w-2xl">
          <div
            className="rounded-t-[2rem] border-4 border-[#3A3036] bg-[#F2EBDD] px-5 py-4 text-center text-[#2B2024]"
            style={{ boxShadow: "0 0 60px 8px rgba(255,236,200,0.22)" }}
          >
            <p className="text-xs uppercase tracking-[0.3em] text-[#8E1F2F]">Now showing</p>
            {showing.length === 0 ? (
              <p className="mt-2 text-sm italic opacity-70">No club has picked a film yet.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {showing.map((c) => (
                  <li key={c.id}>
                    <strong>{c.name}</strong>: {c.current_title}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {loading ? (
          <p className="mt-8 text-center">Checking the guest list...</p>
        ) : (
          <section
            aria-label="Seats"
            className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-6"
          >
            <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 md:grid-cols-5">
              {clubs.map((club, index) => (
                <li key={club.id} className={index % 2 === 1 ? "sm:translate-y-3" : ""}>
                  <Link
                    href={`/cinema/clubs/${club.id}`}
                    title={`${club.name}${club.current_title ? ` · now watching ${club.current_title}` : ""}`}
                    className="group block transition hover:-translate-y-1 hover:brightness-110"
                  >
                    <div className="relative mx-auto w-full max-w-[8rem]">
                      <div className="flex h-16 items-center justify-center rounded-t-3xl border-2 border-[#5E1220] bg-[#8E1F2F] text-3xl shadow-inner">
                        🍿
                      </div>
                      <div className="flex h-12 flex-col items-center justify-center rounded-b-xl border-2 border-t-0 border-[#5E1220] bg-[#A62A3C] px-1 text-center text-[11px] font-medium leading-tight text-white">
                        <span className="line-clamp-2">{club.name}</span>
                        <span className="text-[9px] opacity-80">
                          {club.is_owner ? "owner" : "member"} · {club.member_count}
                        </span>
                      </div>
                      <span aria-hidden="true" className="absolute -left-1 bottom-1 h-9 w-2 rounded bg-[#5E1220]" />
                      <span aria-hidden="true" className="absolute -right-1 bottom-1 h-9 w-2 rounded bg-[#5E1220]" />
                    </div>
                  </Link>
                </li>
              ))}

              <li>
                <button
                  type="button"
                  onClick={() => setShowForm((c) => !c)}
                  aria-label="Start a new film club"
                  className="mx-auto block w-full max-w-[8rem] transition hover:-translate-y-1"
                >
                  <div className="flex h-16 items-center justify-center rounded-t-3xl border-2 border-dashed border-[#E8B86A] text-3xl text-[#E8B86A]">
                    ＋
                  </div>
                  <div className="flex h-12 items-center justify-center rounded-b-xl border-2 border-t-0 border-dashed border-[#E8B86A] text-[11px] text-[#E8B86A]">
                    Free seat: start a club
                  </div>
                </button>
              </li>
            </ul>

            {clubs.length === 0 && (
              <p className="mt-6 text-center text-sm italic opacity-70">
                The theater is empty. Take the free seat to start a club, or accept an invitation.
              </p>
            )}
          </section>
        )}

        {showForm && (
          <form onSubmit={create} className="mt-6 space-y-3 rounded-2xl bg-white/95 p-5 text-[#2B2024]">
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
      </div>
    </main>
  );
}

export default function FilmClubsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#120C10] p-8 text-[#F3E6D0]">Loading...</main>}>
      <ClubsContent />
    </Suspense>
  );
}