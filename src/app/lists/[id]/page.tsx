"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { uploadCover } from "@/lib/uploadCover";
import { isHttpsUrl } from "@/lib/library";
import { coverSrc } from "@/lib/series";
import BookThumb from "@/components/BookThumb";
import ListCoverPicker from "@/components/ListCoverPicker";

type ListBook = {
  id: string;
  title: string;
  author: string;
  cover_id: number | null;
  custom_cover_url: string | null;
  status: string;
  rating: number;
  genre: string | null;
  total_pages: number | null;
};

type Plain = { id: string; title: string; author: string };

const BOOK_FIELDS =
  "id, title, author, cover_id, custom_cover_url, status, rating, genre, total_pages";
const PER_PAGE = 5;

function Entry({
  book,
  side,
  editMode,
  onRemove,
}: {
  book: ListBook;
  side: "left" | "right";
  editMode: boolean;
  onRemove: () => void;
}) {
  return (
    <li className="group relative">
      <Link
        href={`/books/${book.id}`}
        className="flex items-center gap-3 rounded-lg p-1 transition hover:bg-[#EADCC0]/70 focus-visible:bg-[#EADCC0]/70"
      >
        <BookThumb
          title={book.title}
          src={coverSrc(book)}
          className="h-16 w-11 shrink-0 rounded shadow"
        />
        <span className="min-w-0">
          <span className="block truncate font-serif text-base">{book.title}</span>
          <span className="block truncate text-xs text-[#786956]">{book.author}</span>
        </span>
      </Link>

      {editMode && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${book.title} from this list`}
          className="absolute right-1 top-1 rounded-full bg-white/90 px-2 text-xs text-red-700 shadow"
        >
          ✕
        </button>
      )}

      <div
        role="tooltip"
        className={`pointer-events-none absolute top-full z-30 mt-1 hidden w-60 rounded-xl border-2 border-[#8B6B4A] bg-[#FFFDF8] p-3 text-[#453B32] shadow-xl group-focus-within:block group-hover:block ${
          side === "left" ? "left-12" : "right-4"
        }`}
      >
        <div className="flex gap-3">
          <BookThumb
            title={book.title}
            src={coverSrc(book)}
            className="h-28 w-20 shrink-0 rounded"
          />
          <div className="min-w-0 text-xs">
            <p className="font-serif text-sm font-semibold leading-snug">{book.title}</p>
            <p className="text-[#786956]">{book.author}</p>
            <p className="mt-1 uppercase tracking-wider text-[#9B866A]">{book.status}</p>
            {book.genre && <p className="mt-1">{book.genre}</p>}
            {book.total_pages && <p>{book.total_pages} pages</p>}
            {book.rating > 0 && <p className="text-[#AA8650]">★ {book.rating} / 5</p>}
          </div>
        </div>
      </div>
    </li>
  );
}

function ListContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const listId = params.id;

  const [userId, setUserId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [items, setItems] = useState<ListBook[]>([]);
  const [allBooks, setAllBooks] = useState<Plain[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [spread, setSpread] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [filter, setFilter] = useState("");
  const [pickId, setPickId] = useState("");

  const [newName, setNewName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [removeCover, setRemoveCover] = useState(false);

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

    const { data: list } = await supabase
      .from("book_lists")
      .select("id, name, cover_url")
      .eq("id", listId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!list) {
      setError("We couldn't find this list.");
      setLoading(false);
      return;
    }

    setName(list.name as string);
    setNewName(list.name as string);
    setCoverUrl((list.cover_url as string | null) ?? null);

    const { data: rows } = await supabase
      .from("book_list_items")
      .select(`books(${BOOK_FIELDS})`)
      .eq("list_id", listId);

    const books = (rows ?? [])
      .map((row) => {
        const value = (row as unknown as { books: ListBook | ListBook[] | null }).books;
        return Array.isArray(value) ? value[0] : value;
      })
      .filter((book): book is ListBook => Boolean(book));

    setItems(books);

    const { data: mine } = await supabase
      .from("books")
      .select("id, title, author")
      .eq("owner_id", user.id)
      .order("title", { ascending: true });

    setAllBooks((mine ?? []) as Plain[]);
    setLoading(false);
  }, [listId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(
    () =>
      [...items].sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true })
      ),
    [items]
  );

  const spreads = Math.max(1, Math.ceil(sorted.length / (PER_PAGE * 2)));
  const current = Math.min(spread, spreads - 1);
  const leftPage = sorted.slice(current * PER_PAGE * 2, current * PER_PAGE * 2 + PER_PAGE);
  const rightPage = sorted.slice(
    current * PER_PAGE * 2 + PER_PAGE,
    current * PER_PAGE * 2 + PER_PAGE * 2
  );

  const inList = new Set(items.map((book) => book.id));
  const choices = allBooks.filter(
    (book) =>
      !inList.has(book.id) &&
      `${book.title} ${book.author}`.toLowerCase().includes(filter.trim().toLowerCase())
  );

  async function addBook() {
    if (!pickId || !userId || busy) return;

    setBusy(true);
    setError("");
    setMessage("");

    const { error: insertError } = await supabase
      .from("book_list_items")
      .insert({ list_id: listId, book_id: pickId, owner_id: userId });

    setBusy(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setPickId("");
    await load();
  }

  async function removeBook(book: ListBook) {
    const { error: deleteError } = await supabase
      .from("book_list_items")
      .delete()
      .eq("list_id", listId)
      .eq("book_id", book.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setItems((currentItems) => currentItems.filter((item) => item.id !== book.id));
  }

  async function saveDetails() {
    if (!userId || busy) return;

    const listName = newName.trim();
    const typed = url.trim();

    if (!listName) {
      setError("Please give your list a name.");
      return;
    }

    if (typed && !isHttpsUrl(typed)) {
      setError("The cover link must start with https://");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    let nextCover: string | null = coverUrl;
    if (removeCover) nextCover = null;
    if (typed) nextCover = typed;

    if (file) {
      try {
        nextCover = await uploadCover(file, userId);
      } catch (problem) {
        setBusy(false);
        setError(problem instanceof Error ? problem.message : "Couldn't upload the cover.");
        return;
      }
    }

    const { error: updateError } = await supabase
      .from("book_lists")
      .update({ name: listName.slice(0, 80), cover_url: nextCover })
      .eq("id", listId)
      .eq("owner_id", userId);

    setBusy(false);

    if (updateError) {
      setError(
        updateError.code === "23505"
          ? "You already have a list with that name."
          : updateError.message
      );
      return;
    }

    setFile(null);
    setUrl("");
    setRemoveCover(false);
    setMessage("List updated.");
    await load();
  }

  async function deleteList() {
    if (!window.confirm(`Delete "${name}"? The books stay in your library.`)) return;

    const { error: deleteError } = await supabase
      .from("book_lists")
      .delete()
      .eq("id", listId)
      .eq("owner_id", userId ?? "");

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    router.push("/lists");
  }

  if (loading) {
    return <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">Opening the list...</main>;
  }

  if (!name) {
    return (
      <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
        <p role="alert">{error || "List unavailable."}</p>
        <Link href="/lists" className="mt-4 inline-block underline">
          Back to Shelf Help
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#EFE3CE] px-4 py-10 text-[#453B32] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/lists" className="text-sm text-[#806b55] hover:text-[#4b3828]">
          ← Back to Shelf Help
        </Link>

        <header className="mb-6 mt-4 text-center">
          <p className="text-xs uppercase tracking-[0.3em] text-[#9B866A]">Shelf Help</p>
          <h1 className="font-serif text-4xl">{name}</h1>
          <p className="text-sm text-[#786956]">
            {sorted.length} {sorted.length === 1 ? "book" : "books"}, A to Z
          </p>
        </header>

        {error && (
          <p role="alert" className="mb-4 text-center text-sm text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mb-4 text-center text-sm text-green-800">
            {message}
          </p>
        )}

        <div className="relative rounded-xl bg-[#5B3A22] p-3 shadow-2xl">
          <div className="relative grid overflow-visible rounded-md md:grid-cols-2">
            <div
              className="min-h-[26rem] rounded-l-md p-8"
              style={{
                background: "linear-gradient(90deg, #F4E8CC 0%, #FBF3DF 70%, #E6D6AF 100%)",
              }}
            >
              {sorted.length === 0 ? (
                <p className="mt-16 text-center font-serif text-lg italic text-[#8C7D6A]">
                  This list is waiting for its first book.
                </p>
              ) : (
                <ul className="space-y-3">
                  {leftPage.map((book) => (
                    <Entry
                      key={book.id}
                      book={book}
                      side="left"
                      editMode={editMode}
                      onRemove={() => void removeBook(book)}
                    />
                  ))}
                </ul>
              )}
              <p className="mt-6 text-center font-serif text-xs text-[#9B866A]">
                - {current * 2 + 1} -
              </p>
            </div>

            <div
              className="min-h-[26rem] rounded-r-md border-t border-[#E4D2A8] p-8 md:border-l md:border-t-0"
              style={{
                background: "linear-gradient(270deg, #F4E8CC 0%, #FBF3DF 70%, #E6D6AF 100%)",
              }}
            >
              <ul className="space-y-3">
                {rightPage.map((book) => (
                  <Entry
                    key={book.id}
                    book={book}
                    side="right"
                    editMode={editMode}
                    onRemove={() => void removeBook(book)}
                  />
                ))}
              </ul>
              <p className="mt-6 text-center font-serif text-xs text-[#9B866A]">
                - {current * 2 + 2} -
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setSpread(Math.max(0, current - 1))}
            disabled={current === 0}
            className="rounded-full border border-[#8B6B4A] px-5 py-2 text-sm disabled:opacity-40"
          >
            ← Previous pages
          </button>
          <span className="text-xs text-[#786956]">
            {current + 1} / {spreads}
          </span>
          <button
            type="button"
            onClick={() => setSpread(Math.min(spreads - 1, current + 1))}
            disabled={current >= spreads - 1}
            className="rounded-full border border-[#8B6B4A] px-5 py-2 text-sm disabled:opacity-40"
          >
            Next pages →
          </button>
        </div>

        <section className="mt-8 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
          <h2 className="font-serif text-2xl">Manage this list</h2>

          <div className="mt-4 space-y-2">
            <h3 className="text-sm font-medium">Add a book from my library</h3>
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter by title or author..."
              className="w-full rounded-xl border border-[#DCCFBD] bg-white px-4 py-2 text-sm"
            />
            <div className="flex gap-2">
              <select
                value={pickId}
                onChange={(event) => setPickId(event.target.value)}
                className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
              >
                <option value="">Choose a book...</option>
                {choices.slice(0, 200).map((book) => (
                  <option key={book.id} value={book.id}>
                    {book.title} — {book.author}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void addBook()}
                disabled={busy || !pickId}
                className="rounded-xl bg-[#65795A] px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                Add
              </button>
            </div>
            {choices.length > 200 && (
              <p className="text-xs text-[#8C7D6A]">Showing the first 200. Type to narrow the list.</p>
            )}
          </div>

          <label className="mt-5 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={editMode}
              onChange={(event) => setEditMode(event.target.checked)}
              className="accent-[#65795A]"
            />
            Show remove buttons on the pages
          </label>

          <div className="mt-6 space-y-4 border-t border-[#EEE2D1] pt-5">
            <h3 className="text-sm font-medium">Name and cover</h3>
            <input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={80}
              className="w-full rounded-xl border border-[#DCCFBD] bg-white px-4 py-2 text-sm"
            />
            <ListCoverPicker
              currentUrl={removeCover ? null : coverUrl}
              file={file}
              url={url}
              onFile={setFile}
              onUrl={setUrl}
            />
            {coverUrl && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={removeCover}
                  onChange={(event) => setRemoveCover(event.target.checked)}
                  className="accent-[#65795A]"
                />
                Remove the current cover
              </label>
            )}
            <button
              type="button"
              onClick={() => void saveDetails()}
              disabled={busy}
              className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save name and cover"}
            </button>
          </div>

          <div className="mt-6 border-t border-[#EEE2D1] pt-5">
            <button
              type="button"
              onClick={() => void deleteList()}
              className="rounded-full border border-red-200 px-5 py-3 text-sm text-red-700 hover:bg-red-50"
            >
              Delete this list
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function ListPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#EFE3CE] p-8 text-[#453B32]">Opening the list...</main>
      }
    >
      <ListContent />
    </Suspense>
  );
}