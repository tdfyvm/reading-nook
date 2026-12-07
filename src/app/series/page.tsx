"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import OpenLibrarySearch, { type OLResult } from "@/components/OpenLibrarySearch";
import SeriesCelebration from "@/components/SeriesCelebration";
import SeriesBoosts from "@/components/SeriesBoosts";
import {
  coverSrc,
  loadSeries,
  normalizeName,
  parseSeriesFromTitle,
  type SeriesSummary,
} from "@/lib/series";
import { formatDate } from "@/lib/challenges";

type Group = {
  key: string;
  name: string;
  author: string | null;
  existingId: string | null;
  items: { id: string; position: number }[];
};

type StatusFilter = "all" | SeriesSummary["status"];

const SECTIONS: {
  title: string;
  status: SeriesSummary["status"];
  hint: string;
  empty: string;
}[] = [
  {
    title: "Currently reading",
    status: "reading",
    hint: "Books are out that you haven't read yet.",
    empty: "No series with unread books right now.",
  },
  {
    title: "Caught up",
    status: "caught-up",
    hint: "You've read everything released so far.",
    empty: "No series where you're caught up.",
  },
  {
    title: "To read",
    status: "to-read",
    hint: "Series waiting on your to-read shelf.",
    empty: "No series waiting on your to-read shelf.",
  },
  {
    title: "Paused",
    status: "paused",
    hint: "Taking a break from these.",
    empty: "No paused series.",
  },
  {
    title: "Finished",
    status: "finished",
    hint: "",
    empty: "No finished series yet.",
  },
  {
    title: "DNF",
    status: "dnf",
    hint: "Did not finish.",
    empty: "No DNF series.",
  },
];

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "reading", label: "Currently reading" },
  { value: "caught-up", label: "Caught up" },
  { value: "to-read", label: "To read" },
  { value: "paused", label: "Paused" },
  { value: "finished", label: "Finished" },
  { value: "dnf", label: "DNF" },
];

function SeriesCard({ series }: { series: SeriesSummary }) {
  const percent =
    series.goal > 0 ? Math.min(100, Math.round((series.readCount / series.goal) * 100)) : 0;

  return (
    <Link
      href={`/series/${series.id}`}
      className="block rounded-2xl border border-[#E5D8C5] bg-white/80 p-5 transition hover:border-[#8B6F47] hover:shadow-md"
    >
      <div className="flex gap-3">
        <div className="flex -space-x-3">
          {series.books.slice(0, 4).map((book) => (
            <BookThumb
              key={book.id}
              title={book.title}
              src={coverSrc(book)}
              className="h-20 w-14 rounded border-2 border-[#FFFDF8] shadow"
            />
          ))}
          {series.books.length === 0 && (
            <div className="flex h-20 w-14 items-center justify-center rounded bg-[#E8DDCC] text-2xl">
              📖
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-xl leading-snug">{series.name}</h3>
          {series.author && <p className="text-sm text-[#75634D]">{series.author}</p>}
          <p className="mt-1 text-xs text-[#8C7D6A]">
            {series.books.length} {series.books.length === 1 ? "book" : "books"} in your library
            {series.total_books ? ` of ${series.total_books}` : ""}
          </p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-sm">
          <span>
            {series.readCount} of {series.goal || 0} read
          </span>
          <span className="text-[#8C7D6A]">{percent}%</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#E8DDCC]">
          <div className="h-full rounded-full bg-[#8A9A78]" style={{ width: `${percent}%` }} />
        </div>
      </div>

      {series.startDate && (
        <p className="mt-2 text-xs text-[#8C7D6A]">
          Started {formatDate(series.startDate)}
          {series.finishDate && ` · finished ${formatDate(series.finishDate)}`}
        </p>
      )}

      {series.status === "reading" && series.unread > 0 && (
        <p className="mt-2 text-xs text-[#65795A]">
          {series.unread} unread {series.unread === 1 ? "book" : "books"}
        </p>
      )}
      {series.status === "caught-up" && (
        <p className="mt-2 text-xs text-[#65795A]">
          Caught up. Waiting for the next book.
        </p>
      )}
            {["paused", "dnf"].includes(series.status) && (
        <p className="mt-2 text-xs uppercase tracking-wider text-[#9B6A1F]">
          {series.status === "paused" ? "Paused" : "DNF"}
        </p>
      )}

      {series.total_books == null && 
      ["reading", "caught-up", "to-read"].includes(series.status) && (
        <p className="mt-2 text-xs text-[#9B6A1F]">
          Set the number of books so I know when you&apos;ve finished it.
        </p>
      )}
    </Link>
  );
}

function SeriesContent() {
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [series, setSeries] = useState<SeriesSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [filter, setFilter] = useState<StatusFilter>("all");

  const [showForm, setShowForm] = useState(false);
  const [showLookup, setShowLookup] = useState(false);
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [total, setTotal] = useState("");

  const [groups, setGroups] = useState<Group[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    const { userId: uid, summaries, error: loadError } = await loadSeries();

    if (!uid) {
      router.replace("/login");
      return;
    }

    setUserId(uid);
    if (loadError) setError("Couldn't load your series: " + loadError);
    setSeries(summaries);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  function useBook(result: OLResult) {
    const parsed = parseSeriesFromTitle(result.title);
    setName(parsed?.name ?? result.title.replace(/\s*\([^)]*\)\s*$/, ""));
    setAuthor(result.author ?? "");
    setShowLookup(false);
    setShowForm(true);
    setMessage("Check the name, since a book can belong to a longer series. Then save.");
  }

  async function createSeries(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || busy) return;

    const seriesName = name.trim();
    const count = total.trim() === "" ? null : Number(total);

    if (!seriesName) {
      setError("Please enter a name.");
      return;
    }

    if (count !== null && (!Number.isInteger(count) || count < 1 || count > 500)) {
      setError("The number of books must be a whole number between 1 and 500.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    const { data, error: createError } = await supabase
      .from("book_series")
      .insert({
        owner_id: userId,
        name: seriesName.slice(0, 150),
        author: author.trim().slice(0, 200) || null,
        total_books: count,
      })
      .select("id")
      .single();

    setBusy(false);

    if (createError || !data) {
      setError(
        createError?.code === "23505"
          ? "You already have a series with that name."
          : (createError?.message ?? "Couldn't create the series.")
      );
      return;
    }

    router.push(`/series/${data.id as string}`);
  }

  async function scan() {
    if (!userId || busy) return;

    setBusy(true);
    setError("");
    setMessage("");
    setGroups(null);

    const { data, error: scanError } = await supabase
      .from("books")
      .select("id, title, author")
      .eq("owner_id", userId)
      .is("series_id", null);

    setBusy(false);

    if (scanError) {
      setError(scanError.message);
      return;
    }

    const existing = new Map(series.map((item) => [normalizeName(item.name), item.id]));
    const map = new Map<string, Group & { authors: Map<string, number> }>();

    for (const row of data ?? []) {
      const parsed = parseSeriesFromTitle(row.title as string);
      if (!parsed) continue;

      const key = normalizeName(parsed.name);
      if (!key) continue;

      const group = map.get(key) ?? {
        key,
        name: parsed.name,
        author: null,
        existingId: existing.get(key) ?? null,
        items: [],
        authors: new Map<string, number>(),
      };

      group.items.push({ id: row.id as string, position: parsed.position });
      const who = (row.author as string) || "";
      if (who && who !== "Unknown author") {
        group.authors.set(who, (group.authors.get(who) ?? 0) + 1);
      }
      map.set(key, group);
    }

    const found: Group[] = [...map.values()]
      .map((group) => ({
        key: group.key,
        name: group.name,
        existingId: group.existingId,
        items: group.items,
        author: [...group.authors.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    setGroups(found);
    setPicked(new Set(found.map((group) => group.key)));

    if (found.length === 0) {
      setMessage("No series found in your book titles.");
    }
  }

  async function applyDetected() {
    if (!userId || !groups || busy) return;

    setBusy(true);
    setError("");
    setMessage("");

    let created = 0;
    let linked = 0;
    const failed: string[] = [];

    for (const group of groups.filter((item) => picked.has(item.key))) {
      let seriesId = group.existingId;

      if (!seriesId) {
        const { data, error: createError } = await supabase
          .from("book_series")
          .insert({
            owner_id: userId,
            name: group.name.slice(0, 150),
            author: group.author?.slice(0, 200) ?? null,
          })
          .select("id")
          .single();

        if (createError || !data) {
          failed.push(group.name);
          continue;
        }

        seriesId = data.id as string;
        created++;
      }

      for (let i = 0; i < group.items.length; i += 20) {
        await Promise.all(
          group.items.slice(i, i + 20).map((item) =>
            supabase
              .from("books")
              .update({ series_id: seriesId, series_position: item.position })
              .eq("id", item.id)
              .eq("owner_id", userId)
          )
        );
      }

      linked += group.items.length;
    }

    setBusy(false);
    setGroups(null);
    setMessage(
      `${created} series created, ${linked} books linked.` +
        (failed.length > 0 ? ` Couldn't create: ${failed.join(", ")}.` : "")
    );
    await load();
    setRefreshKey((current) => current + 1);
  }

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-6 py-10 text-[#453B32]">
      <div className="mx-auto max-w-4xl">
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
          <h1 className="font-serif text-4xl">My series</h1>
          <p className="mt-3 max-w-xl text-[#786956]">
            Every series you&apos;re reading, have finished, or are waiting to start.
          </p>
        </header>

        <SeriesCelebration refreshKey={refreshKey} />
        <SeriesBoosts onChanged={() => void load()} />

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

        {loading ? (
          <p>Loading your series...</p>
        ) : (
          <div className="space-y-8">
                        <nav
              aria-label="Filter series"
              className="sticky top-0 z-10 -mx-2 flex flex-wrap gap-2 bg-[#F8F5EE]/95 px-2 py-3 backdrop-blur"
            >
              {FILTERS.map((item) => {
                const count =
                  item.value === "all"
                    ? series.length
                    : series.filter((entry) => entry.status === item.value).length;

                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setFilter(item.value)}
                    aria-pressed={filter === item.value}
                    className={`rounded-full border px-4 py-2 text-sm transition ${
                      filter === item.value
                        ? "border-[#75634D] bg-[#75634D] text-white"
                        : "border-[#E3D8C8] bg-white/60 text-[#837461] hover:bg-[#EEE6D9]"
                    }`}
                  >
                    {item.label} ({count})
                  </button>
                );
              })}
            </nav>
            <section className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setShowForm((current) => !current)}
                  className="rounded-full bg-[#75634D] px-5 py-3 text-sm font-medium text-white hover:bg-[#5D4C39]"
                >
                  + New series
                </button>
                <button
                  type="button"
                  onClick={() => setShowLookup((current) => !current)}
                  className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm hover:bg-[#EEE6D9]"
                >
                  Look up a book
                </button>
                <button
                  type="button"
                  onClick={() => void scan()}
                  disabled={busy}
                  className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm hover:bg-[#EEE6D9] disabled:opacity-50"
                >
                  Detect from my library
                </button>
              </div>

              {showLookup && (
                <div className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-5">
                  <p className="mb-3 text-sm text-[#786956]">
                    Search for a book from the series, then use it to start the series.
                    You can add the other books on the series page.
                  </p>
                  <OpenLibrarySearch actionLabel="Start a series" onPick={useBook} />
                </div>
              )}

              {showForm && (
                <form
                  onSubmit={createSeries}
                  className="space-y-4 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6"
                >
                  <h2 className="font-serif text-2xl">New series</h2>

                  <label className="block text-sm font-medium">
                    Name
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={150}
                      placeholder="e.g. Red Rising Saga"
                      className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                    />
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium">
                      Author (optional)
                      <input
                        value={author}
                        onChange={(event) => setAuthor(event.target.value)}
                        maxLength={200}
                        className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                      />
                    </label>
                    <label className="block text-sm font-medium">
                      Number of books (optional)
                      <input
                        type="number"
                        min="1"
                        max="500"
                        value={total}
                        onChange={(event) => setTotal(event.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                      />
                    </label>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white disabled:opacity-50"
                    >
                      Create series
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

              {groups && groups.length > 0 && (
                <div className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
                  <h2 className="font-serif text-2xl">Series found in your library</h2>
                  <p className="mt-2 text-sm text-[#786956]">
                    Found from titles like &quot;Name (Series, #1)&quot;. Untick any you
                    don&apos;t want.
                  </p>

                  <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto">
                    {groups.map((group) => (
                      <li key={group.key}>
                        <label className="flex items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={picked.has(group.key)}
                            onChange={() =>
                              setPicked((current) => {
                                const next = new Set(current);
                                if (next.has(group.key)) next.delete(group.key);
                                else next.add(group.key);
                                return next;
                              })
                            }
                            className="accent-[#65795A]"
                          />
                          <span>
                            <strong>{group.name}</strong>{" "}
                            <span className="text-[#8C7D6A]">
                              {group.items.length}{" "}
                              {group.items.length === 1 ? "book" : "books"}
                              {group.existingId && " · added to your existing series"}
                            </span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onClick={() => void applyDetected()}
                    disabled={busy || picked.size === 0}
                    className="mt-4 rounded-full bg-[#65795A] px-5 py-3 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
                  >
                    {busy ? "Working..." : `Create ${picked.size} series`}
                  </button>
                </div>
              )}
            </section>

                        {SECTIONS.filter(
              (section) => filter === "all" || section.status === filter
            ).map((section) => {
              const list = series.filter((item) => item.status === section.status);

              if (
                filter === "all" &&
                list.length === 0 &&
                ["paused", "dnf"].includes(section.status)
              ) {
                return null;
              }

              return (
                <section key={section.status}>
                  <h2 className="font-serif text-2xl">
                    {section.title} ({list.length})
                  </h2>
                  {section.hint && (
                    <p className="mb-3 text-sm text-[#8C7D6A]">{section.hint}</p>
                  )}
                  {list.length === 0 ? (
                    <p className="mt-3 text-sm italic text-[#786956]">
                      {section.empty}
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      {list.map((item) => (
                        <SeriesCard key={item.id} series={item} />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

export default function SeriesPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Loading your series...
        </main>
      }
    >
      <SeriesContent />
    </Suspense>
  );
}