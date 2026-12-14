"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import ChallengeProgress from "@/components/ChallengeProgress";
import ChallengeBooks from "@/components/ChallengeBooks";
import Confetti from "@/components/Confetti";
import { formatDate, formatsLabel, phase, unit } from "@/lib/challenges";
import LinkedTbrCard from "@/components/LinkedTbrCard";
import LinkedIdeas from "@/components/LinkedIdeas";
import ChallengeFormats from "@/components/ChallengeFormats";

type Participant = {
  user_id: string;
  username: string | null;
  is_owner: boolean;
  goal_amount: number;
  shares_books: boolean;
  progress: number;
};

type Detail = {
  id: string;
  title: string;
  description: string | null;
  genre: string | null;
  goal_type: "books" | "pages";
  goal_amount: number;
  my_goal_amount: number;
  start_date: string;
  end_date: string;
  is_public: boolean;
  is_owner: boolean;
  owner_username: string | null;
  share_token: string | null;
  invited_ids: string[] | null;
  my_share_books: boolean;
  my_share_notes: boolean;
  progress: number;
  participants: Participant[];
  formats: string[] | null;
};

type Friend = { id: string; username: string };

function ChallengeContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const challengeId = params.id;

  const [detail, setDetail] = useState<Detail | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [booksKey, setBooksKey] = useState(0);
  const [celebrate, setCelebrate] = useState(false);
  const [editingPersonalGoal, setEditingPersonalGoal] = useState(false);
  const [personalGoalAmount, setPersonalGoalAmount] = useState("");

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editGoalType, setEditGoalType] = useState<"books" | "pages">("books");
  const [editGoalAmount, setEditGoalAmount] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editFormats, setEditFormats] = useState<string[]>([]);

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    setUserId(user.id);

    const { data, error: loadError } = await supabase.rpc("get_challenge", {
      p_challenge_id: challengeId,
    });

    if (loadError || !data) {
      setError("We couldn't find this challenge, or you're not part of it.");
      setLoading(false);
      return;
    }

    const loaded = data as Detail;
    setDetail(loaded);

    if (loaded.is_owner) {
      const { data: rows } = await supabase
        .from("friendships")
        .select("requester_id, addressee_id")
        .eq("status", "accepted")
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

      const ids = (rows ?? []).map((row) =>
        row.requester_id === user.id ? row.addressee_id : row.requester_id
      ) as string[];

      if (ids.length > 0) {
        const { data: people } = await supabase
          .from("profiles")
          .select("id, username")
          .in("id", ids)
          .order("username", { ascending: true });

        setFriends((people ?? []) as Friend[]);
      } else {
        setFriends([]);
      }
    }

    setLoading(false);
  }, [challengeId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  // Confetti once per goal, the first time the goal is seen as reached.
  useEffect(() => {
    if (!detail || detail.progress < detail.my_goal_amount) return;

    const key = `reading-nook-celebrated:${detail.id}:${detail.goal_type}:${detail.my_goal_amount}:${detail.start_date}:${detail.end_date}`;

    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
    } catch {
      return;
    }

    setCelebrate(true);
  }, [detail]);

  async function act(
    action: () => PromiseLike<{ error: { message: string } | null }>,
    done: string
  ) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");

    const { error: actionError } = await action();

    setBusy(false);

    if (actionError) {
      setError(actionError.message);
      return false;
    }

    setMessage(done);
    await load();
    setBooksKey((current) => current + 1);
    return true;
  }

    async function savePersonalGoal() {
    if (!detail) return;

    const amount = Number(personalGoalAmount);

    if (
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 100000
    ) {
      setError("Enter a whole number between 1 and 100000.");
      return;
    }

    const saved = await act(
      () =>
        supabase.rpc("set_my_challenge_goal", {
          p_challenge_id: challengeId,
          p_personal_goal_amount: amount,
        }),
      "Your personal goal has been updated."
    );

    if (saved) {
      setEditingPersonalGoal(false);
    }
  }

  async function resetPersonalGoal() {
    const saved = await act(
      () =>
        supabase.rpc("set_my_challenge_goal", {
          p_challenge_id: challengeId,
          p_personal_goal_amount: null,
        }),
      "You're now using the original challenge goal."
    );

    if (saved) {
      setEditingPersonalGoal(false);
    }
  }

  function startEdit() {
    if (!detail) return;
    setEditTitle(detail.title);
    setEditDescription(detail.description ?? "");
    setEditGenre(detail.genre ?? "");
    setEditGoalType(detail.goal_type);
    setEditGoalAmount(String(detail.goal_amount));
    setEditStart(detail.start_date);
    setEditEnd(detail.end_date);
    setError("");
    setMessage("");
    setEditing(true);
    setEditFormats(detail.formats ?? []);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const amount = Number(editGoalAmount);

    if (!editTitle.trim()) {
      setError("Please give your challenge a name.");
      return;
    }

    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) {
      setError("The goal must be a whole number between 1 and 100000.");
      return;
    }

    if (!editStart || !editEnd || editEnd < editStart) {
      setError("Please choose a start date and an end date that is not before it.");
      return;
    }

    const ok = await act(
      () =>
        supabase.rpc("update_reading_challenge", {
          p_challenge_id: challengeId,
          p_title: editTitle.trim(),
          p_description: editDescription.trim() || null,
          p_goal_type: editGoalType,
          p_goal_amount: amount,
          p_start: editStart,
          p_end: editEnd,
          p_formats: editFormats.length > 0 ? editFormats : null,
          p_genre: editGenre || null,
        }),
      "Challenge updated."
    );

    if (ok) setEditing(false);
  }

  function shareLink() {
    if (!detail?.share_token) return "";
    return `${window.location.origin}/challenges/join?token=${detail.share_token}`;
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareLink());
      setMessage("Link copied!");
      setError("");
    } catch {
      setError("Couldn't copy automatically. Select the link and copy it.");
    }
  }

  async function leave() {
    if (!window.confirm("Leave this challenge? Your progress will no longer be shared.")) {
      return;
    }

    const { error: leaveError } = await supabase.rpc("leave_reading_challenge", {
      p_challenge_id: challengeId,
    });

    if (leaveError) {
      setError(leaveError.message);
      return;
    }

    router.push("/challenges");
  }

  async function remove() {
    if (
      !window.confirm(
        "Delete this challenge for everyone who joined? This cannot be undone."
      )
    ) {
      return;
    }

    const { error: deleteError } = await supabase.rpc("delete_reading_challenge", {
      p_challenge_id: challengeId,
    });

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    router.push("/challenges");
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
        Loading challenge...
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
        <p role="alert">{error || "Challenge unavailable."}</p>
        <Link href="/challenges" className="mt-4 inline-block underline">
          Back to my challenges
        </Link>
      </main>
    );
  }

  const state = phase(detail.start_date, detail.end_date);
  const reached = detail.progress >= detail.my_goal_amount;
  const ranking = [...detail.participants].sort((a, b) => b.progress - a.progress);
  const invitable = friends.filter(
    (friend) => !detail.participants.some((p) => p.user_id === friend.id)
  );

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-6 py-10 text-[#453B32]">
      <Confetti active={celebrate} onDone={() => setCelebrate(false)} />

      <div className="mx-auto max-w-3xl">
        <Link
          href="/challenges"
          className="text-sm text-[#806b55] transition hover:text-[#4b3828]"
        >
          ← Back to my challenges
        </Link>

        <header className="mb-6 mt-6">
          <p className="mb-2 text-sm uppercase tracking-[0.2em] text-[#9B866A]">
            {detail.is_owner
              ? "Your challenge"
              : `Challenge by ${detail.owner_username ?? "a friend"}`}
          </p>
          <h1 className="font-serif text-4xl">{detail.title}</h1>
          {detail.description && (
            <p className="mt-3 text-[#786956]">{detail.description}</p>
          )}
          <p className="mt-2 text-sm text-[#8C7D6A]">
            {formatDate(detail.start_date)} → {formatDate(detail.end_date)}
            {state === "ended" && " · finished"}
            {state === "upcoming" && " · starts soon"}
          </p>

                    {detail.formats && detail.formats.length > 0 && (
            <p className="mt-1 text-sm text-[#8C7D6A]">
              Counts only: {formatsLabel(detail.formats)}
            </p>
          )}

          {detail.is_owner && !editing && (
            <button
              type="button"
              onClick={startEdit}
              className="mt-3 text-sm underline"
            >
              Edit challenge
            </button>
          )}
        </header>

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mb-4 text-sm text-green-800">
            {message}
          </p>
        )}

        {editing && (
          <form
            onSubmit={saveEdit}
            className="mb-6 space-y-4 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6"
          >
            <h2 className="font-serif text-2xl">Edit challenge</h2>

            <label className="block text-sm font-medium">
              Name
              <input
                value={editTitle}
                onChange={(event) => setEditTitle(event.target.value)}
                maxLength={100}
                className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
              />
            </label>

            <label className="block text-sm font-medium">
              Description (optional)
              <textarea
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                maxLength={500}
                rows={2}
                className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
              />
            </label>

            <label className="block text-sm font-medium">
  Genre (optional)
  <select
    value={editGenre}
    onChange={(event) => setEditGenre(event.target.value)}
    className="mt-1 w-full rounded-xl border border-[#DCCFBD] bg-white px-4 py-3 font-normal"
  >
    <option value="">All genres</option>
    {[
      "Adventure",
      "Biography",
      "Classics",
      "Contemporary",
      "Crime",
      "Danmei",
      "Dystopian",
      "Fantasy",
      "Graphic novel",
      "Historical fiction",
      "History",
      "Holiday",
      "Horror",
      "Humor",
      "Literary fiction",
      "Memoir",
      "Mystery",
      "Mythology",
      "Paranormal",
      "Philosophy",
      "Poetry",
      "Psychology",
      "Romance",
      "RPG",
      "Sci-Fi",
      "Science",
      "Science fiction",
      "Thriller",
      "Young adult",
    ].map((item) => (
      <option key={item} value={item}>
        {item}
      </option>
    ))}
  </select>
  <span className="mt-1 block text-xs font-normal text-[#786956]">
    Only books tagged with this genre will count toward your goal.
  </span>
</label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Count
                <select
                  value={editGoalType}
                  onChange={(event) =>
                    setEditGoalType(event.target.value as "books" | "pages")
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
                  value={editGoalAmount}
                  onChange={(event) => setEditGoalAmount(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                />
              </label>

              <label className="block text-sm font-medium">
                Starts
                <input
                  type="date"
                  value={editStart}
                  onChange={(event) => setEditStart(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal"
                />
              </label>

              <label className="block text-sm font-medium">
                Ends
                <input
                  type="date"
                  value={editEnd}
                  min={editStart || undefined}
                  onChange={(event) => setEditEnd(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal"
                />
              </label>
            </div>

            <ChallengeFormats value={editFormats} onChange={setEditFormats} />

            {detail.participants.length > 1 && (
              <p className="text-xs text-[#8C7D6A]">
                Everyone in the challenge is counted against the new goal and
                dates.
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white hover:bg-[#5D4C39] disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save changes"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {reached && (
          <section className="mb-6 rounded-2xl border border-[#CFDCC4] bg-[#F0F6EA] p-6 text-center">
            <p className="text-4xl">🎉</p>
            <h2 className="mt-2 font-serif text-2xl">You did it!</h2>
            <p className="mt-2 text-[#556B4A]">
              You reached your goal for <strong>{detail.title}</strong>:{" "}
              {detail.progress} {unit(detail.goal_type, detail.progress)} read.
              Well done!
            </p>
            <button
              type="button"
              onClick={() => setCelebrate(true)}
              className="mt-4 rounded-full border border-[#B9CBAB] px-5 py-2 text-sm hover:bg-white"
            >
              Celebrate again
            </button>
          </section>
        )}

        {!reached && state === "ended" && (
          <section className="mb-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-5 text-center text-sm text-[#786956]">
            This challenge has ended. You read {detail.progress} of{" "}
            {detail.my_goal_amount} {unit(detail.goal_type, detail.my_goal_amount)}.
            That&apos;s still a lot of reading!
          </section>
        )}

        <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
  <h2 className="font-serif text-2xl">My progress</h2>

  <div className="mt-4">
    <ChallengeProgress
      progress={detail.progress}
      goal={detail.my_goal_amount}
      goalType={detail.goal_type}
    />
  </div>

  <div className="mt-4">
    {!editingPersonalGoal ? (
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => {
            setPersonalGoalAmount(String(detail.my_goal_amount));
            setEditingPersonalGoal(true);
            setError("");
            setMessage("");
          }}
          className="rounded-xl border border-[#D8C8B2] px-4 py-2 text-sm font-medium hover:bg-[#FAF5ED]"
        >
          Change my goal
        </button>

        {detail.my_goal_amount !== detail.goal_amount && (
          <button
            type="button"
            onClick={resetPersonalGoal}
            disabled={busy}
            className="rounded-xl border border-[#D8C8B2] px-4 py-2 text-sm hover:bg-[#FAF5ED] disabled:opacity-50"
          >
            Use original goal
          </button>
        )}
      </div>
    ) : (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void savePersonalGoal();
        }}
        className="mt-3 space-y-3"
      >
        <label className="block text-sm font-medium">
          My goal ({detail.goal_type})
          <input
            type="number"
            min="1"
            max="100000"
            step="1"
            value={personalGoalAmount}
            onChange={(event) =>
              setPersonalGoalAmount(event.target.value)
            }
            className="mt-1 w-full rounded-xl border border-[#D8C8B2] bg-white px-3 py-2"
          />
        </label>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-[#6F8061] px-4 py-2 text-sm font-medium text-white hover:bg-[#596A4D] disabled:opacity-50"
          >
            Save my goal
          </button>

          <button
            type="button"
            onClick={() => setEditingPersonalGoal(false)}
            disabled={busy}
            className="rounded-xl border border-[#D8C8B2] px-4 py-2 text-sm disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </form>
    )}
  </div>

  <p className="mt-3 text-xs text-[#8C7D6A]">
    Counted automatically from books with a reading end date between
    these dates.
    {detail.formats && detail.formats.length > 0 && " Only the formats above count."}
  </p>
</section>

        <LinkedTbrCard challengeId={challengeId} />
        <LinkedIdeas challengeId={challengeId} />
        <ChallengeBooks challengeId={challengeId} refreshKey={booksKey} />

        {detail.participants.length > 1 && (
          <section className="mt-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
            <h2 className="font-serif text-2xl">What I share</h2>
            <p className="mt-2 text-sm text-[#786956]">
              Other readers always see your progress as a number. You decide
              whether they also see the books you read. This is your choice
              only, and you can change it any time.
            </p>

            <label className="mt-4 flex items-start gap-3">
              <input
                type="checkbox"
                checked={detail.my_share_books}
                onChange={(event) =>
                  void act(
                    () =>
                      supabase.rpc("set_challenge_sharing", {
                        p_challenge_id: challengeId,
                        p_share_books: event.target.checked,
                        p_share_notes: event.target.checked
                          ? detail.my_share_notes
                          : false,
                      }),
                    event.target.checked
                      ? "Other readers can now see your books in this challenge."
                      : "Your books are private again."
                  )
                }
                disabled={busy}
                className="mt-1 accent-[#65795A]"
              />
              <span>
                <span className="font-medium">Share the books I read</span>
                <span className="block text-sm text-[#786956]">
                  Title, cover, dates and rating.
                </span>
              </span>
            </label>

            <label className="mt-3 flex items-start gap-3">
              <input
                type="checkbox"
                checked={detail.my_share_notes}
                onChange={(event) =>
                  void act(
                    () =>
                      supabase.rpc("set_challenge_sharing", {
                        p_challenge_id: challengeId,
                        p_share_books: true,
                        p_share_notes: event.target.checked,
                      }),
                    event.target.checked
                      ? "Your notes are now visible to other readers."
                      : "Your notes are private again."
                  )
                }
                disabled={busy || !detail.my_share_books}
                className="mt-1 accent-[#65795A]"
              />
              <span>
                <span className="font-medium">Also share my notes</span>
                <span className="block text-sm text-[#786956]">
                  Your private reading notes on those books.
                </span>
              </span>
            </label>
          </section>
        )}

        {detail.is_owner && (
          <section className="mt-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
            <h2 className="font-serif text-2xl">Share this challenge</h2>

            <label className="mt-4 flex items-start gap-3">
              <input
                type="checkbox"
                checked={detail.is_public}
                onChange={(event) =>
                  void act(
                    () =>
                      supabase.rpc("set_challenge_public", {
                        p_challenge_id: challengeId,
                        p_public: event.target.checked,
                      }),
                    event.target.checked
                      ? "Your challenge is public. Share the link or invite friends below."
                      : "Your challenge is private again. The link and invitations no longer work."
                  )
                }
                disabled={busy}
                className="mt-1 accent-[#65795A]"
              />
              <span>
                <span className="font-medium">Make this challenge public</span>
                <span className="block text-sm text-[#786956]">
                  Anyone logged in with the link can join. Everyone who joins
                  sees each other&apos;s progress, and chooses for themselves
                  whether to share their books.
                </span>
              </span>
            </label>

            {detail.is_public && detail.share_token && (
              <>
                <div className="mt-5">
                  <p className="text-sm font-medium">Link to share</p>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      readOnly
                      value={shareLink()}
                      onFocus={(event) => event.target.select()}
                      className="w-full rounded-xl border border-[#DCCFBD] bg-[#FAF5ED] px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => void copyLink()}
                      className="rounded-full bg-[#65795A] px-5 py-2 text-sm text-white hover:bg-[#536849]"
                    >
                      Copy link
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Create a new link? The old link will stop working."
                        )
                      ) {
                        void act(
                          () =>
                            supabase.rpc("reset_challenge_link", {
                              p_challenge_id: challengeId,
                            }),
                          "New link created. The old one no longer works."
                        );
                      }
                    }}
                    disabled={busy}
                    className="mt-2 text-xs underline disabled:opacity-50"
                  >
                    Reset link
                  </button>
                </div>

                <div className="mt-6">
                  <p className="text-sm font-medium">Invite your friends</p>
                  {invitable.length === 0 ? (
                    <p className="mt-2 text-sm text-[#8C7D6A]">
                      No friends available to invite right now.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {invitable.map((friend) => {
                        const invited = (detail.invited_ids ?? []).includes(friend.id);

                        return (
                          <li
                            key={friend.id}
                            className="flex items-center justify-between rounded-xl bg-[#F8F3EB] p-3"
                          >
                            <span className="text-sm font-medium">
                              {friend.username}
                            </span>
                            {invited ? (
                              <span className="text-xs text-[#8C7D6A]">Invited</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void act(
                                    () =>
                                      supabase.rpc("invite_challenge_friend", {
                                        p_challenge_id: challengeId,
                                        p_friend_id: friend.id,
                                      }),
                                    `Invitation sent to ${friend.username}!`
                                  )
                                }
                                disabled={busy}
                                className="rounded-full bg-[#65795A] px-4 py-2 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
                              >
                                Invite
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        <section className="mt-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
          <h2 className="font-serif text-2xl">
            Readers ({detail.participants.length})
          </h2>

          {detail.participants.length === 1 && (
            <p className="mt-2 text-sm italic text-[#786956]">
              Just you so far.
              {detail.is_owner && !detail.is_public && " Make it public to invite friends."}
            </p>
          )}

          <ul className="mt-4 space-y-4">
            {ranking.map((person) => (
              <li key={person.user_id}>
                <p className="mb-1 text-sm font-medium">
                  {person.username ?? "A reader"}
                  {person.user_id === userId && " (you)"}
                  {person.is_owner && (
                    <span className="ml-2 text-xs font-normal text-[#8C7D6A]">
                      owner
                    </span>
                  )}
                  {person.shares_books && person.user_id !== userId && (
                    <span className="ml-2 text-xs font-normal text-[#65795A]">
                      shares books
                    </span>
                  )}
                </p>
                <ChallengeProgress
                  progress={person.progress}
                  goal={person.goal_amount}
                  goalType={detail.goal_type}
                />
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8">
          {detail.is_owner ? (
            <button
              type="button"
              onClick={() => void remove()}
              className="rounded-full border border-red-200 px-5 py-3 text-sm text-red-700 hover:bg-red-50"
            >
              Delete challenge
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void leave()}
              className="rounded-full border border-red-200 px-5 py-3 text-sm text-red-700 hover:bg-red-50"
            >
              Leave challenge
            </button>
          )}
        </section>
      </div>
    </main>
  );
}

export default function ChallengePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Loading challenge...
        </main>
      }
    >
      <ChallengeContent />
    </Suspense>
  );
}