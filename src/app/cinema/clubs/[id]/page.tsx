"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import StarRating from "@/components/StarRating";
import { posterUrl, formatDate } from "@/lib/films";
import FilmClubFriends from "@/components/FilmClubFriends";

type Review = { username: string; rating: number | null; body: string | null; mine: boolean };
type ClubTitle = {
  id: string;
  media_type: "movie" | "tv";
  tmdb_id: number;
  title: string;
  release_year: number | null;
  poster_path: string | null;
  status: "watchlist" | "current" | "watched";
  watched_on: string | null;
  added_by: string;
  can_remove: boolean;
  votes: number;
  reviews: Review[];
};
type Club = {
  id: string;
  name: string;
  description: string | null;
  is_owner: boolean;
  invite_token: string | null;
  my_vote: string | null;
  members: { user_id: string; username: string; role: string }[];
  titles: ClubTitle[];
};
type Hit = {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  year: number | null;
  poster_path: string | null;
};

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#2B2024] outline-none";

function ReviewSheet({
  title,
  onSave,
}: {
  title: ClubTitle;
  onSave: (rating: number, body: string) => Promise<string>;
}) {
  const mine = title.reviews.find((r) => r.mine);
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [body, setBody] = useState(mine?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function save() {
    setBusy(true);
    const problem = await onSave(rating, body);
    setBusy(false);
    setNote(problem || "Saved.");
  }

  return (
    <div className="mt-4 rounded-xl bg-white/5 p-4">
      <h4 className="font-serif text-lg">Review sheet</h4>

      {title.reviews.length === 0 ? (
        <p className="mt-1 text-sm italic opacity-70">No reviews yet.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {title.reviews.map((r, i) => (
            <li key={i} className="rounded-lg bg-white/5 p-3 text-sm">
              <p className="text-xs opacity-70">
                {r.username}
                {r.mine && " (you)"}
                {r.rating ? ` · ★ ${r.rating} / 5` : ""}
              </p>
              {r.body && <p className="mt-1 whitespace-pre-wrap">{r.body}</p>}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 rounded-xl bg-[#FBF3DF] p-3 text-[#2B2024]">
        <p className="mb-1 text-xs font-medium">{mine ? "Edit my review" : "My review"}</p>
        <StarRating value={rating} onChange={setRating} />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={1500}
          rows={3}
          placeholder="What did you think?"
          className={`mt-2 ${inputClass}`}
        />
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="mt-2 rounded-full bg-[#8E1F2F] px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy ? "Saving..." : "Save review"}
        </button>
        {note && <p role="status" className="mt-1 text-xs">{note}</p>}
      </div>
    </div>
  );
}

function ClubContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const clubId = params.id;

  const [club, setClub] = useState<Club | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data, error: loadError } = await supabase.rpc("get_film_club", { p_club_id: clubId });

    if (loadError || !data) setError("We couldn't open this club, or you're not a member.");
    else setClub(data as Club);
    setLoading(false);
  }, [clubId, router]);

  useEffect(() => {
    void load();
  }, [load]);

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

    if (done) setMessage(done);
    await load();
    return true;
  }

  async function search() {
    const text = query.trim();
    if (!text) return;

    setSearching(true);
    setSearched(false);
    setError("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(`/api/cinema/search?q=${encodeURIComponent(text)}`, {
        headers: { Authorization: `Bearer ${session?.access_token ?? ""}` },
      });
      const json: { results?: Hit[]; error?: string } = await response.json();
      if (!response.ok) throw new Error(json.error ?? "Search failed");
      setHits(json.results ?? []);
      setSearched(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Couldn't search right now.");
    } finally {
      setSearching(false);
    }
  }

  async function addTitle(hit: Hit) {
    const ok = await act(
      () =>
        supabase.rpc("add_film_club_title", {
          p_club: clubId,
          p_type: hit.media_type,
          p_tmdb: hit.tmdb_id,
          p_title: hit.title,
          p_year: hit.year,
          p_poster: hit.poster_path,
        }),
      `"${hit.title}" is on the club list.`
    );
    if (ok) {
      setHits([]);
      setSearched(false);
      setQuery("");
    }
  }

  async function copyLink() {
    if (!club?.invite_token) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/cinema/clubs/join?token=${club.invite_token}`
      );
      setMessage("Invitation link copied!");
    } catch {
      setError("Couldn't copy automatically. Select the link and copy it.");
    }
  }

  async function leaveOrDelete() {
    if (!club) return;
    const text = club.is_owner
      ? "Delete this club for everyone? This cannot be undone."
      : "Leave this club?";
    if (!window.confirm(text)) return;

    const { error: actionError } = club.is_owner
      ? await supabase.rpc("delete_film_club", { p_club: clubId })
      : await supabase.rpc("leave_film_club", { p_club: clubId });

    if (actionError) return setError(actionError.message);
    router.push("/cinema/clubs");
  }

  if (loading) return <main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>;

  if (!club) {
    return (
      <main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">
        <p role="alert">{error || "Club unavailable."}</p>
        <Link href="/cinema/clubs" className="mt-4 inline-block underline">Back to my clubs</Link>
      </main>
    );
  }

  const current = club.titles.filter((t) => t.status === "current");
  const watchlist = club.titles
    .filter((t) => t.status === "watchlist")
    .sort((a, b) => b.votes - a.votes || a.title.localeCompare(b.title));
  const watched = club.titles.filter((t) => t.status === "watched");
  const onList = new Set(club.titles.map((t) => `${t.media_type}-${t.tmdb_id}`));

  const saveReview = (titleId: string) => async (rating: number, body: string) => {
    const { error: reviewError } = await supabase.rpc("save_film_club_review", {
      p_title: titleId,
      p_rating: rating > 0 ? rating : null,
      p_body: body,
    });
    if (reviewError) return reviewError.message;
    await load();
    return "";
  };

  const poster = (t: ClubTitle, cls: string) => (
    <BookThumb title={t.title} src={posterUrl(t.poster_path, "w185")} className={cls} />
  );

  return (
    <main className="min-h-screen bg-[#1A1216] px-4 py-8 text-[#F3E6D0] sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/cinema/clubs" className="text-sm underline">← My film clubs</Link>

        <header className="mb-6 mt-4">
          <p className="text-xs uppercase tracking-[0.3em] text-[#E8B86A]">
            {club.is_owner ? "Your film club" : "Film club"}
          </p>
          <h1 className="font-serif text-4xl">🍿 {club.name}</h1>
          {club.description && <p className="mt-2 whitespace-pre-wrap text-sm opacity-80">{club.description}</p>}
          <p className="mt-2 text-xs opacity-70">
            {club.members.length} {club.members.length === 1 ? "member" : "members"}:{" "}
            {club.members.map((m) => m.username).join(", ")}
          </p>
        </header>

        {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
        {message && <p role="status" className="mb-4 text-sm text-green-300">{message}</p>}

        {club.is_owner && club.invite_token && (
          <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-serif text-xl">Invite people</h2>
            <p className="mt-1 text-xs opacity-70">Anyone with an account who opens this link can join.</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                readOnly
                value={`${typeof window !== "undefined" ? window.location.origin : ""}/cinema/clubs/join?token=${club.invite_token}`}
                onFocus={(e) => e.target.select()}
                className={inputClass}
              />
              <button type="button" onClick={() => void copyLink()} className="rounded-full bg-[#E8B86A] px-5 py-2 text-sm text-[#2B2024]">
                Copy link
              </button>
            </div>
          </section>
        )}
                {club.is_owner && (
          <FilmClubFriends clubId={clubId} memberIds={club.members.map((m) => m.user_id)} />
        )}

        <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="font-serif text-2xl">Now watching</h2>

          {current.length === 0 ? (
            <p className="mt-2 text-sm italic opacity-70">
              Nothing picked yet. Vote on the watchlist below.
            </p>
          ) : (
            current.map((t) => (
              <div key={t.id} className="mt-3">
                <div className="flex gap-4">
                  {poster(t, "h-40 w-28 shrink-0 rounded-lg shadow-lg")}
                  <div>
                    <p className="font-serif text-2xl">{t.title}</p>
                    <p className="text-sm opacity-70">
                      {t.media_type === "movie" ? "Film" : "Series"} · {t.release_year ?? "year unknown"}
                    </p>
                    {club.is_owner && (
                      <button
                        type="button"
                        onClick={() => void act(() => supabase.rpc("mark_film_club_watched", { p_title: t.id }), "Moved to Watched.")}
                        disabled={busy}
                        className="mt-3 rounded-full border border-white/25 px-4 py-2 text-sm"
                      >
                        We&apos;ve watched it
                      </button>
                    )}
                  </div>
                </div>
                <ReviewSheet key={t.reviews.length} title={t} onSave={saveReview(t.id)} />
              </div>
            ))
          )}
        </section>

        <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="font-serif text-2xl">Watchlist and vote ({watchlist.length})</h2>
          <p className="mt-1 text-xs opacity-70">
            One vote each. {club.is_owner ? "Pick the winner when you're ready." : "The owner picks the winner."}
          </p>

          {watchlist.length === 0 ? (
            <p className="mt-3 text-sm italic opacity-70">The list is empty. Add something below.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {watchlist.map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
                  {poster(t, "h-20 w-14 shrink-0 rounded")}
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="truncate font-medium">{t.title}</p>
                    <p className="text-xs opacity-70">
                      {t.media_type === "movie" ? "Film" : "Series"} · {t.release_year ?? "?"} · added by {t.added_by}
                    </p>
                    <p className="text-xs text-[#E8B86A]">{t.votes} {t.votes === 1 ? "vote" : "votes"}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        void act(
                          () => supabase.rpc("vote_film_club", { p_club: clubId, p_title: club.my_vote === t.id ? null : t.id }),
                          ""
                        )
                      }
                      disabled={busy}
                      aria-pressed={club.my_vote === t.id}
                      className={`rounded-full border px-3 py-1 ${
                        club.my_vote === t.id ? "border-[#E8B86A] bg-[#E8B86A] text-[#2B2024]" : "border-white/25"
                      }`}
                    >
                      {club.my_vote === t.id ? "Voted ✓" : "Vote"}
                    </button>
                    {club.is_owner && (
                      <button
                        type="button"
                        onClick={() => void act(() => supabase.rpc("pick_film_club_winner", { p_title: t.id }), `"${t.title}" is the club's pick!`)}
                        disabled={busy}
                        className="underline"
                      >
                        Pick this one
                      </button>
                    )}
                    {t.can_remove && (
                      <button
                        type="button"
                        onClick={() => void act(() => supabase.rpc("remove_film_club_title", { p_title: t.id }), "Removed.")}
                        disabled={busy}
                        className="text-red-300 underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 rounded-xl bg-white/95 p-4 text-[#2B2024]">
            <p className="mb-2 text-sm font-medium">Add a film or series</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void search();
                  }
                }}
                placeholder="Search..."
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => void search()}
                disabled={searching || !query.trim()}
                className="rounded-xl bg-[#8E1F2F] px-5 py-2 text-sm text-white disabled:opacity-50"
              >
                {searching ? "Searching..." : "Search"}
              </button>
            </div>
            {searched && hits.length === 0 && <p className="mt-2 text-sm">Nothing found.</p>}
            {hits.length > 0 && (
              <ul className="mt-3 space-y-2">
                {hits.map((hit) => (
                  <li key={`${hit.media_type}-${hit.tmdb_id}`} className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-2">
                    <BookThumb title={hit.title} src={posterUrl(hit.poster_path, "w185")} className="h-16 w-11 shrink-0 rounded" />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="truncate font-medium">{hit.title}</p>
                      <p className="text-xs text-[#8C7D6A]">
                        {hit.media_type === "movie" ? "Film" : "Series"} · {hit.year ?? "year unknown"}
                      </p>
                    </div>
                    {onList.has(`${hit.media_type}-${hit.tmdb_id}`) ? (
                      <span className="text-xs text-[#8C7D6A]">On the list</span>
                    ) : (
                      <button type="button" onClick={() => void addTitle(hit)} disabled={busy} className="rounded-lg border border-[#DCCFBD] px-3 py-1 text-sm hover:bg-[#F0E8DB]">
                        Add
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="font-serif text-2xl">Watched together ({watched.length})</h2>
          {watched.length === 0 ? (
            <p className="mt-2 text-sm italic opacity-70">Nothing yet.</p>
          ) : (
            <ul className="mt-3 space-y-5">
              {watched.map((t) => (
                <li key={t.id}>
                  <div className="flex gap-3">
                    {poster(t, "h-28 w-20 shrink-0 rounded")}
                    <div>
                      <p className="font-serif text-xl">{t.title}</p>
                      <p className="text-xs opacity-70">
                        {t.watched_on ? `Watched ${formatDate(t.watched_on)}` : "Watched"}
                      </p>
                    </div>
                  </div>
                  <ReviewSheet key={t.reviews.length} title={t} onSave={saveReview(t.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <button
          type="button"
          onClick={() => void leaveOrDelete()}
          className="rounded-full border border-red-300/40 px-5 py-2 text-sm text-red-300"
        >
          {club.is_owner ? "Delete this club" : "Leave this club"}
        </button>

        <p className="mt-8 text-[10px] opacity-50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </main>
  );
}

export default function FilmClubPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <ClubContent />
    </Suspense>
  );
}