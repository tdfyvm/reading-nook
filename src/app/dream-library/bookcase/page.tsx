"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { coverSrc } from "@/lib/series";

type ShelfBook = {
  id: string;
  title: string;
  author: string;
  status: string;
  total_pages: number | null;
  created_at: string;
  cover_id: number | null;
  custom_cover_url: string | null;
};

type SortMode = "status" | "title" | "author" | "added";

const INK = "#5B4332";

// [background, band/motif colour]
const PASTELS: [string, string][] = [
  ["#E9A58F", "#FBF0D6"],
  ["#A9BC8E", "#FBF0D6"],
  ["#EBB4B0", "#FBF0D6"],
  ["#E8BC63", "#FBF0D6"],
  ["#F2E3C2", "#C9A56A"],
  ["#9DB38B", "#FBF0D6"],
  ["#E8A87C", "#FBF0D6"],
];
const LINENS: [string, string][] = [
  ["#E6E2DA", "#A39E94"],
  ["#DAD6CD", "#9B968C"],
  ["#CFCBC2", "#F4F1EA"],
];
const GAP = 4;

function hash(text: string) {
  let value = 0;
  for (let i = 0; i < text.length; i++) {
    value = (value * 31 + text.charCodeAt(i)) >>> 0;
  }
  return value;
}

function spineWidth(book: ShelfBook) {
  const pages = book.total_pages ?? 280;
  return Math.round(Math.min(54, Math.max(28, 20 + pages / 14)));
}

function spineHeight(book: ShelfBook) {
  return 150 + (hash(book.id) % 5) * 10;
}

function spineLook(book: ShelfBook) {
  const h = hash(book.title);

  switch (book.status) {
    case "Read": {
      const [bg, accent] = PASTELS[h % PASTELS.length];
      return { bg, accent, ribbon: false, lean: false };
    }
    case "Reading":
    case "Rereading":
      return { bg: "#E8BC63", accent: "#FBF0D6", ribbon: true, lean: true };
    case "Stopped reading":
      return { bg: "#B8AFA6", accent: "#E5DFD6", ribbon: false, lean: false };
    default: {
      const [bg, accent] = LINENS[h % LINENS.length];
      return { bg, accent, ribbon: false, lean: false };
    }
  }
}

function Motif({ kind, color, size }: { kind: number; color: string; size: number }) {
  const common = {
    fill: "none",
    stroke: color,
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg width={size} height={size * 1.4} viewBox="0 0 20 28" aria-hidden="true">
      {kind === 0 && (
        <g {...common}>
          <path d="M10 26 V3" />
          <path d="M10 21 Q4 19 3 13 Q9 14 10 21" />
          <path d="M10 15 Q16 13 17 7 Q11 8 10 15" />
          <path d="M10 9 Q6 8 5 4 Q9 4 10 9" />
        </g>
      )}
      {kind === 1 && (
        <g {...common}>
          <circle cx="10" cy="8" r="2" />
          <circle cx="10" cy="3.5" r="2" />
          <circle cx="10" cy="12.5" r="2" />
          <circle cx="5.5" cy="8" r="2" />
          <circle cx="14.5" cy="8" r="2" />
          <path d="M10 15 V26" />
          <path d="M10 21 Q15 20 16 16" />
        </g>
      )}
      {kind === 2 && (
        <g {...common}>
          <path d="M10 22 C2 16 4 7 10 12 C16 7 18 16 10 22 Z" />
        </g>
      )}
      {kind === 3 && (
        <g {...common}>
          <path d="M4 6 H16" />
          <path d="M6 12 H14" />
          <path d="M4 18 H16" />
          <path d="M6 24 H14" />
        </g>
      )}
    </svg>
  );
}

function Spine({ book, lit = false }: { book: ShelfBook; lit?: boolean }) {
  const look = spineLook(book);
  const width = spineWidth(book);
  const height = spineHeight(book);
  const motif = hash(book.id) % 4;
  const doubleBand = hash(book.id + "b") % 2 === 0;
  const band = { backgroundColor: look.accent } as const;
  const isTbr = book.status === "Want to read";
  const glowing = lit && isTbr;
  const faded = lit && !isTbr;

  return (
    <div
      className="group relative shrink-0 hover:z-30 focus-within:z-30"
      style={{ width, height }}
    >
      <Link
        href={`/books/${book.id}`}
        aria-label={`Open ${book.title}`}
        className={`absolute inset-0 overflow-hidden transition-transform duration-200 group-hover:-translate-y-2 ${
          look.lean ? "-rotate-6 origin-bottom" : ""
        } ${glowing ? "-translate-y-1" : ""}`}
        style={{
          backgroundColor: look.bg,
          border: `2px solid ${INK}`,
          borderRadius: "4px 4px 2px 2px",
          color: INK,
          boxShadow: glowing
            ? "0 0 0 3px #FFE9A8, 0 0 18px 6px rgba(255,208,90,0.95), 2px 3px 0 rgba(0,0,0,0.3)"
            : "inset 3px 0 0 rgba(255,255,255,0.3), inset -3px 0 0 rgba(0,0,0,0.08), 2px 3px 0 rgba(0,0,0,0.3)",
          opacity: faded ? 0.35 : 1,
          filter: faded ? "grayscale(0.7)" : undefined,
        }}
      >
        <span aria-hidden="true" className="absolute inset-x-0 top-2 h-[2px]" style={band} />
        {doubleBand && (
          <span aria-hidden="true" className="absolute inset-x-0 top-[13px] h-px" style={band} />
        )}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-2 h-[2px]" style={band} />
        {doubleBand && (
          <span aria-hidden="true" className="absolute inset-x-0 bottom-[13px] h-px" style={band} />
        )}

        {look.ribbon && (
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-0 h-6 w-2 -translate-x-1/2 bg-[#C65A4A]"
            style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)" }}
          />
        )}

        <div className="absolute inset-x-0 bottom-6 top-6 flex flex-col items-center gap-1 pt-1 ">
          <Motif kind={motif} color={look.accent} size={Math.min(18, width - 14)} />
          <span
            className="min-h-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap font-serif text-[11px] font-semibold"
            style={{ writingMode: "vertical-rl", maxHeight: height - 92 }}
          >
            {book.title}
          </span>
        </div>
      </Link>

      <div
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-3 w-40 -translate-x-1/2 rounded-xl border-2 bg-[#FFFDF8] p-2 text-center opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
        style={{ borderColor: INK }}
      >
        <BookThumb
          title={book.title}
          src={coverSrc(book)}
          className="mx-auto h-48 w-32 rounded"
        />
        <p className="mt-2 font-serif text-sm font-semibold leading-snug text-[#453B32]">
          {book.title}
        </p>
        <p className="text-xs text-[#786956]">{book.author}</p>
        <p className="mt-1 text-[10px] uppercase tracking-wider text-[#9B866A]">
          {book.status}
        </p>
      </div>
    </div>
  );
}

const STATUS_ORDER: Record<string, number> = {
  Reading: 0,
  Rereading: 0,
  Read: 1,
  "Stopped reading": 2,
  "Want to read": 3,
};

function BookcaseContent() {
  const router = useRouter();

  const [books, setBooks] = useState<ShelfBook[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [goal, setGoal] = useState<number | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const [sort, setSort] = useState<SortMode>("status");
  const [lit, setLit] = useState(false);
  const [linkedId, setLinkedId] = useState<string | null>(null);
  const [challenges, setChallenges] = useState<{ id: string; title: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [width, setWidth] = useState(900);
  const shelfRef = useRef<HTMLDivElement>(null);
  const [challengeError, setChallengeError] = useState("");
    const [wheelId, setWheelId] = useState<string | null>(null);
  const [wheels, setWheels] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      setUserId(user.id);

      const { data, error: booksError } = await supabase
        .from("books")
        .select("id, title, author, status, total_pages, created_at, cover_id, custom_cover_url")
        .eq("owner_id", user.id)
        .eq("ownership", "owned");

      const { data: settings } = await supabase
        .from("library_settings")
        .select("owned_goal, tbr_challenge_id, tbr_wheel_id")
        .eq("user_id", user.id)
        .maybeSingle();


      if (cancelled) return;

      if (booksError) {
        setError("Couldn't load your bookcase: " + booksError.message);
      } else {
        setBooks((data ?? []) as ShelfBook[]);
      }

      setGoal((settings?.owned_goal as number | null) ?? null);
      setLinkedId((settings?.tbr_challenge_id as string | null) ?? null);
      setWheelId((settings?.tbr_wheel_id as string | null) ?? null);
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router]);

    useEffect(() => {
    let cancelled = false;

    async function loadChallenges() {
      const { data, error: rpcError } = await supabase.rpc("get_my_challenges");
      if (cancelled) return;

      if (rpcError) {
        setChallengeError(rpcError.message);
        return;
      }

      setChallengeError("");
      setChallenges(
        ((data ?? []) as { id: string; title: string }[]).map((item) => ({
          id: item.id,
          title: item.title,
        }))
      );
    }

    void loadChallenges();

    return () => {
      cancelled = true;
    };
  }, []);

    const tbrTitles = useMemo(
    () =>
      books
        .filter((book) => book.status === "Want to read")
        .map((book) => book.title.replace(/\s*\([^)]*\)\s*$/, "").trim().slice(0, 80))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }))
        .slice(0, 200),
    [books]
  );
  const tbrKey = tbrTitles.join("|");

  useEffect(() => {
    let cancelled = false;

    async function loadWheels() {
      const { data } = await supabase
        .from("challenge_wheels")
        .select("id, name")
        .order("name", { ascending: true });

      if (!cancelled) setWheels((data ?? []) as { id: string; name: string }[]);
    }

    void loadWheels();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (loading || !wheelId) return;

    const id = wheelId;
    let cancelled = false;

    async function sync() {
      const { error: syncError } = await supabase
        .from("challenge_wheels")
        .update({ items: tbrTitles, challenge_id: linkedId })
        .eq("id", id);

      if (!cancelled && syncError) setError("Couldn't update the TBR wheel: " + syncError.message);
    }

    void sync();

    return () => {
      cancelled = true;
    };
    // tbrKey changes whenever the TBR changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, wheelId, linkedId, tbrKey]);

  useEffect(() => {
    const element = shelfRef.current;
    if (!element) return;

    setWidth(element.clientWidth);

    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width)
    );
    observer.observe(element);

    return () => observer.disconnect();
  }, [loading, books.length]);

  const sorted = useMemo(() => {
    const list = [...books];
    const byTitle = (a: ShelfBook, b: ShelfBook) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });

    if (sort === "title") return list.sort(byTitle);
    if (sort === "author") {
      return list.sort(
        (a, b) =>
          a.author.localeCompare(b.author, undefined, { sensitivity: "base" }) ||
          byTitle(a, b)
      );
    }
    if (sort === "added") {
      return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return list.sort(
      (a, b) =>
        (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
        byTitle(a, b)
    );
  }, [books, sort]);

  const rows = useMemo(() => {
    const usable = Math.max(200, width - 72);
    const out: ShelfBook[][] = [];
    let current: ShelfBook[] = [];
    let used = 0;

    for (const book of sorted) {
      const w = spineWidth(book) + GAP;

      if (current.length > 0 && used + w > usable) {
        out.push(current);
        current = [];
        used = 0;
      }

      current.push(book);
      used += w;
    }

    if (current.length > 0) out.push(current);
    return out;
  }, [sorted, width]);

  async function linkChallenge(value: string) {
    if (!userId) return;

    const next = value || null;

    const { error: saveError } = await supabase
      .from("library_settings")
      .upsert({ user_id: userId, tbr_challenge_id: next }, { onConflict: "user_id" });

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setError("");
    setLinkedId(next);
  }

    async function linkWheel(value: string) {
    if (!userId) return;

    let next: string | null = value || null;

    if (value === "new") {
      const { data, error: createError } = await supabase
        .from("challenge_wheels")
        .insert({ name: "My physical TBR", items: tbrTitles, challenge_id: linkedId })
        .select("id, name")
        .single();

      if (createError || !data) {
        setError(createError?.message ?? "Couldn't create the wheel.");
        return;
      }

      next = data.id as string;
      setWheels((current) => [...current, { id: data.id as string, name: data.name as string }]);
    }

    const { error: saveError } = await supabase
      .from("library_settings")
      .upsert({ user_id: userId, tbr_wheel_id: next }, { onConflict: "user_id" });

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setError("");
    setWheelId(next);
  }

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;

    const text = goalInput.trim();
    const value = text === "" ? null : Number(text);

    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 100000)) {
      setError("The goal must be a whole number.");
      return;
    }

    const { error: saveError } = await supabase
      .from("library_settings")
      .upsert({ user_id: userId, owned_goal: value }, { onConflict: "user_id" });

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setError("");
    setGoal(value);
    setEditingGoal(false);
  }

  const owned = books.length;
  const percent = goal && goal > 0 ? Math.min(100, Math.round((owned / goal) * 100)) : 0;
  const unread = books.filter((book) => book.status === "Want to read").length;
  const linkedTitle = challenges.find((item) => item.id === linkedId)?.title;

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-4 py-10 text-[#453B32] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/dream-library"
          className="text-sm text-[#806b55] transition hover:text-[#4b3828]"
        >
          ← Back to the dream library
        </Link>

        <header className="mb-6 mt-6">
          <p className="mb-2 text-sm uppercase tracking-[0.2em] text-[#9B866A]">
            The Reading Nook
          </p>
          <h1 className="font-serif text-4xl">My bookcase</h1>
          <img
          src="/decorations/girlfaceinbook.png"
          alt=""
          className="mt-4 w-50 h-auto self-start object-contain"
          />
        </header>

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <p>Opening your bookcase...</p>
        ) : (
          <>
                      {lit && (
              <section className="mb-6 rounded-2xl border border-[#E8D9A8] bg-[#FFF8E0] p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-[#9B866A]">
                  My physical TBR
                </p>
                <p className="mt-1 font-serif text-3xl">
                  {unread} {unread === 1 ? "book" : "books"} to read
                </p>
                <p className="mt-1 text-sm text-[#786956]">
                  The glowing books on your shelves.
                </p>

                <label className="mt-4 block text-sm">
                  Link this to a challenge
                  <select
                    value={linkedId ?? ""}
                    onChange={(event) => void linkChallenge(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm sm:max-w-sm"
                  >
                    <option value="">Not linked</option>
                    {challenges.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                                  {challengeError && (
                  <span role="alert" className="mt-1 block text-xs text-red-700">
                    Couldn&apos;t load your challenges: {challengeError}
                  </span>
                )}
                {!challengeError && challenges.length === 0 && (
                  <span className="mt-1 block text-xs text-[#8C7D6A]">
                    You&apos;re not in any challenges yet.{" "}
                    <Link href="/challenges" className="underline">
                      Create one
                    </Link>
                  </span>
                )}
                </label>

                {linkedId && (
                  <p className="mt-2 text-sm">
                    This card now also shows inside{" "}
                    <Link href={`/challenges/${linkedId}`} className="underline">
                      {linkedTitle ?? "your challenge"}
                    </Link>
                    .
                  </p>
                )}
                                <label className="mt-4 block text-sm">
                  Link this to a wheel
                  <select
                    value={wheelId ?? ""}
                    onChange={(event) => void linkWheel(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm sm:max-w-sm"
                  >
                    <option value="">Not linked</option>
                    <option value="new">+ Create a wheel from my TBR</option>
                    {wheels.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>

                {wheelId && (
                  <p className="mt-2 text-sm">
                    {tbrTitles.length} {tbrTitles.length === 1 ? "book is" : "books are"} on the{" "}
                    <Link href={`/challenges/ideas/wheel/${wheelId}`} className="underline">
                      wheel
                    </Link>
                    , kept up to date automatically.
                    {linkedId
                      ? " It also shows on the linked challenge's page."
                      : " Link a challenge above to show it on that challenge's page."}
                    {unread > 200 && " Only the first 200 titles fit on a wheel."}
                  </p>
                )}
              </section>
            )}
            <section className="mb-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="font-serif text-3xl">
                    {owned} {owned === 1 ? "book" : "books"} owned
                  </p>
                  <p className="mt-1 text-sm text-[#786956]">
                    {goal != null
                      ? `My goal: ${goal} books`
                      : "No goal set yet"}
                    {unread > 0 && ` · ${unread} still to read`}
                  </p>
                </div>

                {!editingGoal ? (
                  <button
                    type="button"
                    onClick={() => {
                      setGoalInput(goal == null ? "" : String(goal));
                      setEditingGoal(true);
                    }}
                    className="rounded-full border border-[#D8CCBA] px-4 py-2 text-sm hover:bg-[#EEE6D9]"
                  >
                    {goal == null ? "Set a goal" : "Change goal"}
                  </button>
                ) : (
                  <form onSubmit={saveGoal} className="flex flex-wrap items-center gap-2">
                    <label className="text-sm">
                      How many books would you like to own?{" "}
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={goalInput}
                        onChange={(event) => setGoalInput(event.target.value)}
                        autoFocus
                        className="ml-1 w-24 rounded-lg border border-[#DCCFBD] px-3 py-2 text-sm"
                      />
                    </label>
                    <button
                      type="submit"
                      className="rounded-full bg-[#75634D] px-4 py-2 text-sm text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingGoal(false)}
                      className="text-sm underline"
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </div>

              {goal != null && goal > 0 && (
                <div className="mt-4">
                  <div className="h-3 overflow-hidden rounded-full bg-[#E8DDCC]">
                    <div
                      className="h-full rounded-full bg-[#8A9A78]"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-[#8C7D6A]">
                    {owned >= goal
                      ? "Goal reached 🎉"
                      : `${goal - owned} to go (${percent}%)`}
                  </p>
                </div>
              )}
            </section>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <ul className="flex flex-wrap gap-4 text-xs text-[#786956]">
                <li className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-[#E9A58F]" />
                  Read
                </li>
                <li className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-[#E8BC63]" />
                  Reading now (leaning, with a ribbon)
                </li>
                <li className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-[#DAD6CD]" />
                  Want to read
                </li>
                <li className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-[#B8AFA6]" />
                  Stopped reading
                </li>
              </ul>

                            <button
                type="button"
                onClick={() => setLit((current) => !current)}
                aria-pressed={lit}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  lit
                    ? "border-[#C99A3C] bg-[#FFE9A8] text-[#5B4332]"
                    : "border-[#D8CCBA] bg-white/60 hover:bg-[#EEE6D9]"
                }`}
              >
                {lit ? "✨ TBR lit up (click to reset)" : "Light up my TBR"}
              </button>

              <label className="text-sm">
                Sort by{" "}
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortMode)}
                  className="rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
                >
                  <option value="status">Reading status</option>
                  <option value="title">Title</option>
                  <option value="author">Author</option>
                  <option value="added">Recently added</option>
                </select>
              </label>
            </div>

            {books.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-[#DCCFBD] p-10 text-center">
                <p className="text-4xl">📚</p>
                <p className="mt-3 font-serif text-xl">Your bookcase is empty</p>
                <p className="mt-2 text-sm text-[#786956]">
                  Open a book, click Edit book, and set Physical library to
                  &quot;I own it&quot;. It appears here on a shelf.
                </p>
                <Link href="/" className="mt-4 inline-block text-sm underline">
                  Go to my bookshelf
                </Link>
              </section>
            ) : (
                            <div
                ref={shelfRef}
                className="rounded-t-[28px] rounded-b-md p-3 shadow-2xl"
                style={{
                  backgroundColor: "#3A2316",
                  backgroundImage:
                    "repeating-linear-gradient(90deg, rgba(0,0,0,0.12) 0 2px, rgba(255,255,255,0.025) 2px 7px), linear-gradient(180deg, #5A3A22 0%, #3A2316 45%, #2A190F 100%)",
                  boxShadow:
                    "0 18px 30px rgba(40,22,10,0.45), inset 0 2px 0 rgba(255,220,170,0.18)",
                }}
              >
                <div
                  className="mx-auto mb-3 h-3 rounded-full"
                  style={{
                    width: "96%",
                    background: "linear-gradient(180deg, #7A5232, #3E2616)",
                    boxShadow: "0 2px 4px rgba(0,0,0,0.5)",
                  }}
                />

                <div
                  className="rounded-md px-2 pb-1 pt-4"
                  style={{
                    backgroundColor: "#1D120B",
                    backgroundImage:
                      "repeating-linear-gradient(90deg, rgba(255,255,255,0.015) 0 3px, rgba(0,0,0,0.05) 3px 9px)",
                    boxShadow:
                      "inset 0 0 40px rgba(0,0,0,0.85), inset 0 6px 14px rgba(0,0,0,0.7)",
                  }}
                >
                  {rows.map((row, index) => (
                    <div key={index} className="mb-5 last:mb-2">
                      <div
                        className="flex items-end px-2"
                        style={{ minHeight: 200, gap: GAP }}
                      >
                        {row.map((book) => (
                          <Spine key={book.id} book={book} lit={lit} />
                        ))}
                      </div>

                      <div
                        className="-mx-2 h-4 rounded-sm"
                        style={{
                          backgroundImage:
                            "repeating-linear-gradient(90deg, rgba(0,0,0,0.1) 0 2px, rgba(255,255,255,0.03) 2px 8px), linear-gradient(180deg, #86593A 0%, #5C3B23 40%, #3A2314 100%)",
                          borderTop: "1px solid rgba(255,220,170,0.3)",
                          boxShadow: "0 8px 10px rgba(0,0,0,0.6)",
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default function BookcasePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Opening your bookcase...
        </main>
      }
    >
      <BookcaseContent />
    </Suspense>
  );
}