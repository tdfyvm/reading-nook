"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import ChallengeProgress from "@/components/ChallengeProgress";
import { formatDate, formatsLabel, phase, unit, type Challenge, genresLabel } from "@/lib/challenges";
import ChallengeFormats from "@/components/ChallengeFormats";
import ChallengeGenres from "@/components/ChallengeGenres";

type Invitation = {
  invitation_id: string;
  challenge_id: string;
  title: string;
  goal_type: "books" | "pages";
  goal_amount: number;
  inviter_username: string | null;
};

function ChallengeCard({ challenge }: { challenge: Challenge }) {
  const state = phase(challenge.start_date, challenge.end_date);

  return (
    <Link
      href={`/challenges/${challenge.id}`}
      className="block rounded-2xl border border-[#E5D8C5] bg-white/80 p-5 transition hover:border-[#8B6F47] hover:shadow-md"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-serif text-xl">{challenge.title}</h3>
        <div className="flex gap-2 text-xs">
          {challenge.is_owner && challenge.is_public && (
            <span className="rounded-full bg-green-100 px-3 py-1 text-green-800">
              Public
            </span>
          )}
          {!challenge.is_owner && (
            <span className="rounded-full bg-[#E8E1D4] px-3 py-1 text-[#75634D]">
              Joined
            </span>
          )}
          {state === "upcoming" && (
            <span className="rounded-full bg-[#FFF3D6] px-3 py-1 text-[#7A5B1E]">
              Starts soon
            </span>
          )}
        </div>
      </div>

      <p className="mt-1 text-xs text-[#8C7D6A]">
        {formatDate(challenge.start_date)} → {formatDate(challenge.end_date)}
        {challenge.participants > 1 && ` · ${challenge.participants} readers`}
      </p>

      <div className="mt-4">
        <ChallengeProgress
          progress={challenge.progress}
          goal={challenge.my_goal_amount}
          goalType={challenge.goal_type}
        />
      </div>

      {challenge.formats && challenge.formats.length > 0 && (
        <p className="mt-2 text-xs text-[#8C7D6A]">
          Counts: {formatsLabel(challenge.formats)}
        </p>
      )}
            {challenge.genres_include && challenge.genres_include.length > 0 && (
        <p className="text-xs text-[#8C7D6A]">Only genres: {genresLabel(challenge.genres_include)}</p>
      )}
      {challenge.genres_exclude && challenge.genres_exclude.length > 0 && (
        <p className="text-xs text-[#8C7D6A]">Not counting: {genresLabel(challenge.genres_exclude)}</p>
      )}
    </Link>
  );
}

function ChallengesContent() {
  const router = useRouter();

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [personalGoals, setPersonalGoals] = useState<Record<string, string>>({});
  const [usePersonalGoals, setUsePersonalGoals] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [goalType, setGoalType] = useState<"books" | "pages">("books");
  const [goalAmount, setGoalAmount] = useState("12");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [makePublic, setMakePublic] = useState(false);
  const [formats, setFormats] = useState<string[]>([]);
  const [genresInclude, setGenresInclude] = useState<string[]>([]);
  const [genresExclude, setGenresExclude] = useState<string[]>([]);

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data, error: loadError } = await supabase.rpc("get_my_challenges");

    if (loadError) {
      setError("Couldn't load your challenges: " + loadError.message);
      setLoading(false);
      return;
    }

    setChallenges((data ?? []) as Challenge[]);

    const { data: invites } = await supabase.rpc("get_my_challenge_invitations");
    setInvitations((invites ?? []) as Invitation[]);

    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  function openForm() {
    const year = new Date().getFullYear();
    setStartDate(`${year}-01-01`);
    setEndDate(`${year}-12-31`);
    setError("");
    setShowForm(true);
  }

  async function createChallenge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const amount = Number(goalAmount);

    if (!title.trim()) {
      setError("Please give your challenge a name.");
      return;
    }

    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) {
      setError("The goal must be a whole number between 1 and 100000.");
      return;
    }

    if (!startDate || !endDate || endDate < startDate) {
      setError("Please choose a start date and an end date that is not before it.");
      return;
    }

    setBusy(true);
    setError("");

    const { data, error: createError } = await supabase.rpc(
      "create_reading_challenge",
      {
        p_title: title.trim(),
        p_description: description.trim() || null,
        p_goal_type: goalType,
        p_goal_amount: amount,
        p_start: startDate,
        p_end: endDate,
        p_formats: formats.length > 0 ? formats : null,
        p_genres_include: genresInclude.length > 0 ? genresInclude : null,
        p_genres_exclude: genresExclude.length > 0 ? genresExclude : null,
      }
    );

    if (createError || !data) {
      setError(createError?.message ?? "Couldn't create the challenge.");
      setBusy(false);
      return;
    }

    const id = data as string;

    if (makePublic) {
      const { error: shareError } = await supabase.rpc("set_challenge_public", {
        p_challenge_id: id,
        p_public: true,
      });

      if (shareError) console.error("Couldn't make it public:", shareError.message);
    }

    setBusy(false);
    router.push(`/challenges/${id}`);
  }

  async function accept(invitation: Invitation) {
    if (busy) return;
    setBusy(true);
    setError("");

    const usePersonalGoal =
  !!usePersonalGoals[invitation.invitation_id];

const personalGoalAmount =
  personalGoals[invitation.invitation_id] ?? "";

if (
  usePersonalGoal &&
  (!Number.isInteger(Number(personalGoalAmount)) ||
    Number(personalGoalAmount) < 1 ||
    Number(personalGoalAmount) > 100000)
) {
  setError("Enter a whole number between 1 and 100000 for your personal goal.");
  setBusy(false);
  return;
}

const { data, error: acceptError } = await supabase.rpc(
  "accept_challenge_invitation",
  {
    p_invitation_id: invitation.invitation_id,
    p_personal_goal_amount: usePersonalGoal
      ? Number(personalGoalAmount)
      : null,
  }
);

    setBusy(false);

    if (acceptError) {
      setError(acceptError.message);
      await load();
      return;
    }

    router.push(`/challenges/${(data as string) ?? invitation.challenge_id}`);
  }

  async function decline(invitation: Invitation) {
    if (busy) return;
    setBusy(true);
    setError("");

    const { error: declineError } = await supabase.rpc(
      "decline_challenge_invitation",
      { p_invitation_id: invitation.invitation_id }
    );

    setBusy(false);

    if (declineError) {
      setError(declineError.message);
      await load();
      return;
    }

    setInvitations((current) =>
      current.filter((item) => item.invitation_id !== invitation.invitation_id)
    );
  }

  const current = challenges
    .filter((item) => phase(item.start_date, item.end_date) !== "ended")
    .sort((a, b) => a.end_date.localeCompare(b.end_date));
  const finished = challenges.filter(
    (item) => phase(item.start_date, item.end_date) === "ended"
  );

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
          <h1 className="font-serif text-4xl">My reading challenges</h1>
          <p className="mt-3 max-w-xl text-[#786956]">
            Set a goal and your finished books are counted automatically.
          </p>

        </header>

        <img
          src="/decorations/dragonoutbook.png"
          alt=""
          className="mt-10 w-40 h-auto self-center object-contain"
          />

                  <Link
            href="/challenges/ideas"
            className="mt-4 mb-4 inline-block rounded-full border border-[#D8CCBA] px-5 py-2 text-sm hover:bg-[#EEE6D9]"
          >
            Challenge ideas ✨
          </Link>

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <p>Loading your challenges...</p>
        ) : (
          <div className="space-y-8">
            {invitations.length > 0 && (
              <section className="rounded-2xl border border-[#D9C9A8] bg-[#FFFAEE] p-5">
                <h2 className="font-serif text-xl">
                  Challenge invitations ({invitations.length})
                </h2>
                <ul className="mt-3 space-y-3">
                  {invitations.map((invitation) => (
                    <li
                      key={invitation.invitation_id}
                      className="flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-medium">{invitation.title}</p>
                        <p className="text-sm text-[#8C7D6A]">
                          {invitation.goal_amount}{" "}
                          {unit(invitation.goal_type, invitation.goal_amount)} ·
                          invited by {invitation.inviter_username ?? "a friend"}
                        </p>
                      </div>
                                            <div className="w-full rounded-xl bg-[#FAF5ED] p-3">
                        <p className="text-sm font-medium">Your goal</p>

                        <label className="mt-2 flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name={`goal-${invitation.invitation_id}`}
                            checked={!usePersonalGoals[invitation.invitation_id]}
                            onChange={() =>
                              setUsePersonalGoals((current) => ({
                                ...current,
                                [invitation.invitation_id]: false,
                              }))
                            }
                          />
                          Keep original goal
                        </label>

                        <label className="mt-2 flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name={`goal-${invitation.invitation_id}`}
                            checked={!!usePersonalGoals[invitation.invitation_id]}
                            onChange={() =>
                              setUsePersonalGoals((current) => ({
                                ...current,
                                [invitation.invitation_id]: true,
                              }))
                            }
                          />
                          Set my own goal
                        </label>

                        {usePersonalGoals[invitation.invitation_id] && (
                          <input
                            type="number"
                            min="1"
                            max="100000"
                            step="1"
                            value={personalGoals[invitation.invitation_id] ?? ""}
                            onChange={(event) =>
                              setPersonalGoals((current) => ({
                                ...current,
                                [invitation.invitation_id]: event.target.value,
                              }))
                            }
                            placeholder={`Your goal in ${invitation.goal_type}`}
                            className="mt-3 w-full rounded-xl border border-[#D8C8BA] bg-white px-3 py-2 text-sm"
                          />
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void accept(invitation)}
                          disabled={busy}
                          className="rounded-full bg-[#65795A] px-4 py-2 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
                        >
                          Join
                        </button>
                        <button
                          type="button"
                          onClick={() => void decline(invitation)}
                          disabled={busy}
                          className="rounded-full border border-[#D8CCBA] px-4 py-2 text-sm disabled:opacity-50"
                        >
                          Decline
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              {!showForm ? (
                <button
                  type="button"
                  onClick={openForm}
                  className="rounded-full bg-[#75634D] px-5 py-3 text-sm font-medium text-white hover:bg-[#5D4C39]"
                >
                  + New challenge
                </button>
              ) : (
                <form
                  onSubmit={createChallenge}
                  className="space-y-4 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6"
                >
                  <h2 className="font-serif text-2xl">New challenge</h2>

                  <label className="block text-sm font-medium">
                    Name
                    <input
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      maxLength={100}
                      placeholder="e.g. 50 books in 2026"
                      className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                    />
                  </label>

                  <label className="block text-sm font-medium">
                    Description (optional)
                    <textarea
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      maxLength={500}
                      rows={2}
                      className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                    />
                  </label>


                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium">
                      Count
                      <select
                        value={goalType}
                        onChange={(event) =>
                          setGoalType(event.target.value as "books" | "pages")
                        }
                        className="mt-1 w-full rounded-xl border border-[#DCCFBD] bg-white px-4 py-3 font-normal"
                      >
                        <option value="books">Books finished</option>
                        <option value="pages">Pages read (finished books)</option>
                      </select>
                    </label>

                    <label className="block text-sm font-medium">
                      Goal
                      <input
                        type="number"
                        min="1"
                        max="100000"
                        step="1"
                        value={goalAmount}
                        onChange={(event) => setGoalAmount(event.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                      />
                    </label>

                    <label className="block text-sm font-medium">
                      Starts
                      <input
                        type="date"
                        value={startDate}
                        onChange={(event) => setStartDate(event.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal"
                      />
                    </label>

                    <label className="block text-sm font-medium">
                      Ends
                      <input
                        type="date"
                        value={endDate}
                        min={startDate || undefined}
                        onChange={(event) => setEndDate(event.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal"
                      />
                    </label>
                  </div>
                  
                                    <ChallengeFormats value={formats} onChange={setFormats} />
                                    <ChallengeGenres
                                      include={genresInclude}
                                      exclude={genresExclude}
                                      onInclude={setGenresInclude}
                                      onExclude={setGenresExclude}
                                    />

                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={makePublic}
                      onChange={(event) => setMakePublic(event.target.checked)}
                      className="mt-1 accent-[#65795A]"
                    />
                    <span>
                      <span className="font-medium">Make it public</span>
                      <span className="block text-[#786956]">
                        Lets you share a link or invite friends to take part.
                        You can change this later.
                      </span>
                    </span>
                  </label>

                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white hover:bg-[#5D4C39] disabled:opacity-50"
                    >
                      {busy ? "Creating..." : "Create challenge"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowForm(false)}
                      className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>

            <section>
              <h2 className="mb-3 font-serif text-2xl">Current and upcoming</h2>
              {current.length === 0 ? (
                <p className="text-sm italic text-[#786956]">
                  No challenges right now. Start one above.
                </p>
              ) : (
                <div className="space-y-4">
                  {current.map((challenge) => (
                    <ChallengeCard key={challenge.id} challenge={challenge} />
                  ))}
                </div>
              )}
            </section>

            {finished.length > 0 && (
              <section>
                <h2 className="mb-3 font-serif text-2xl">Finished</h2>
                <div className="space-y-4">
                  {finished.map((challenge) => (
                    <ChallengeCard key={challenge.id} challenge={challenge} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function ChallengesPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Loading your challenges...
        </main>
      }
    >
      <ChallengesContent />
    </Suspense>
  );
}