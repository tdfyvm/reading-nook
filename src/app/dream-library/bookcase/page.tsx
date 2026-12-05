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

type ShelfBook = {
  id: string;
  title: string;
  author: string;
  status: string;
  total_pages: number | null;
  created_at: string;
};

type SortMode = "status" | "title" | "author" | "added";

const READ_COLORS = [
  "#6B2737", "#1F4E4A", "#2F4A6B", "#5B3A6B", "#3E5C3A",
  "#8A4B2A", "#7A5C2E", "#2E3F5E", "#7B3B4A", "#34585A",
];
const GREYS = ["#CFCDC8", "#BDBBB6", "#ADABA6", "#9C9A95", "#D8D6D1"];
const GAP = 3;

function hash(text: string) {
  let value = 0;
  for (let i = 0; i < text.length; i++) {
    value = (value * 31 + text.charCodeAt(i)) >>> 0;
  }
  return value;
}

function spineWidth(book: ShelfBook) {
  const pages = book.total_pages ?? 280;
  return Math.round(Math.min(54, Math.max(26, 18 + pages / 14)));
}

function spineHeight(book: ShelfBook) {
  return 150 + (hash(book.id) % 5) * 10;
}

function spineLook(book: ShelfBook) {
  const h = hash(book.title);

  switch (book.status) {
    case "Read":
      return {
        bg: READ_COLORS[h % READ_COLORS.length],
        text: "#F6E7C1",
        accent: "#D8B567",
        ribbon: false,
        lean: false,
      };
    case "Reading":
    case "Rereading":
      return { bg: "#C99A3C", text: "#2E1F08", accent: "#F3DB9C", ribbon: true, lean: true };
    case "Stopped reading":
      return { bg: "#55504B", text: "#D9D4CC", accent: "#8E8880", ribbon: false, lean: false };
    default:
      return {
        bg: GREYS[h % GREYS.length],
        text: "#3F3E3B",
        accent: "#7C7A75",
        ribbon: false,
        lean: false,
      };
  }
}

function Spine({ book }: { book: ShelfBook }) {
  const look = spineLook(book);
  const width = spineWidth(book);
  const height = spineHeight(book);
  const style = hash(book.id) % 4;
  const line = { backgroundColor: look.accent } as const;

  return (
    <Link
      href={`/books/${book.id}`}
      title={`${book.title} — ${book.author}`}
      aria-label={`Open ${book.title}`}
      className={`relative shrink-0 overflow-hidden rounded-[3px] transition-transform duration-200 hover:-translate-y-2 ${
        look.lean ? "-rotate-6 origin-bottom" : ""
      }`}
      style={{
        width,
        height,
        backgroundColor: look.bg,
        backgroundImage:
          "linear-gradient(90deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 16%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.38) 100%), repeating-linear-gradient(0deg, rgba(0,0,0,0.05) 0 2px, rgba(255,255,255,0.03) 2px 4px)",
        color: look.text,
        boxShadow: "2px 0 4px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.15)",
      }}
    >
      {/* top and bottom bands */}
      <span aria-hidden="true" className="absolute inset-x-0 top-2 h-[3px]" style={line} />
      {style !== 2 && (
        <span aria-hidden="true" className="absolute inset-x-0 top-[15px] h-px" style={line} />
      )}
      <span aria-hidden="true" className="absolute inset-x-0 bottom-2 h-[3px]" style={line} />
      {style !== 2 && (
        <span aria-hidden="true" className="absolute inset-x-0 bottom-[15px] h-px" style={line} />
      )}

      {look.ribbon && (
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-0 h-6 w-2 -translate-x-1/2 bg-[#8E2B1F]"
          style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)" }}
        />
      )}

      <div className="absolute inset-x-0 bottom-9 top-9 flex items-center justify-center">
        <span
          className={`overflow-hidden text-ellipsis whitespace-nowrap font-serif text-xs font-semibold tracking-wide ${
            style === 1 ? "border px-[3px] py-1" : ""
          }`}
          style={{
            writingMode: "vertical-rl",
            maxHeight: height - 72,
            borderColor: look.accent,
            backgroundColor: style === 1 ? "rgba(0,0,0,0.18)" : undefined,
          }}
        >
          {book.title}
        </span>
      </div>

      {style === 3 && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-5 text-center text-[8px] leading-none"
          style={{ color: look.accent }}
        >
          ◆
        </span>
      )}
    </Link>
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [width, setWidth] = useState(900);
  const shelfRef = useRef<HTMLDivElement>(null);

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
        .select("id, title, author, status, total_pages, created_at")
        .eq("owner_id", user.id)
        .eq("ownership", "owned");

      const { data: settings } = await supabase
        .from("library_settings")
        .select("owned_goal")
        .eq("user_id", user.id)
        .maybeSingle();

      if (cancelled) return;

      if (booksError) {
        setError("Couldn't load your bookcase: " + booksError.message);
      } else {
        setBooks((data ?? []) as ShelfBook[]);
      }

      setGoal((settings?.owned_goal as number | null) ?? null);
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router]);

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
                  <span className="inline-block h-3 w-3 rounded-sm bg-[#2F4A6B]" />
                  Read
                </li>
                <li className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-[#C99A3C]" />
                  Reading now (leaning, with a ribbon)
                </li>
                <li className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-[#B3B3AE]" />
                  Want to read
                </li>
                <li className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-[#55504B]" />
                  Stopped reading
                </li>
              </ul>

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
                          <Spine key={book.id} book={book} />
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