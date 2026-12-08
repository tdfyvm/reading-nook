"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { uploadCover } from "@/lib/uploadCover";
import { isHttpsUrl } from "@/lib/library";
import ListCoverPicker from "@/components/ListCoverPicker";

type ListRow = {
  id: string;
  name: string;
  cover_url: string | null;
  book_list_items: { count: number }[];
};

function ListsContent() {
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [lists, setLists] = useState<ListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");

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

    const { data, error: loadError } = await supabase
      .from("book_lists")
      .select("id, name, cover_url, book_list_items(count)")
      .eq("owner_id", user.id);

    if (loadError) {
      setError("Couldn't load your lists: " + loadError.message);
    } else {
      const rows = (data ?? []) as unknown as ListRow[];
      rows.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true })
      );
      setLists(rows);
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || busy) return;

    const listName = name.trim();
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

    let coverUrl: string | null = typed || null;

    if (file) {
      try {
        coverUrl = await uploadCover(file, userId);
      } catch (problem) {
        setBusy(false);
        setError(problem instanceof Error ? problem.message : "Couldn't upload the cover.");
        return;
      }
    }

    const { data, error: insertError } = await supabase
      .from("book_lists")
      .insert({ owner_id: userId, name: listName.slice(0, 80), cover_url: coverUrl })
      .select("id")
      .single();

    setBusy(false);

    if (insertError || !data) {
      setError(
        insertError?.code === "23505"
          ? "You already have a list with that name."
          : (insertError?.message ?? "Couldn't create the list.")
      );
      return;
    }

    router.push(`/lists/${data.id as string}`);
  }

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-6 py-10 text-[#453B32]">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-sm text-[#806b55] transition hover:text-[#4b3828]">
          ← Back to my bookshelf
        </Link>

        <header className="mb-8 mt-6">
          <p className="mb-2 text-sm uppercase tracking-[0.2em] text-[#9B866A]">
            The Reading Nook
          </p>
          <h1 className="font-serif text-4xl">List Mania</h1>
          <p className="mt-3 max-w-xl text-[#786956]">
            Your own lists for sorting the books in your library: comfort reads,
            book club picks, books that wrecked you...
          </p>
        </header>

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}

        <section className="mb-8">
          {!showForm ? (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="rounded-full bg-[#75634D] px-5 py-3 text-sm font-medium text-white hover:bg-[#5D4C39]"
            >
              + New list
            </button>
          ) : (
            <form
              onSubmit={create}
              className="space-y-4 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6"
            >
              <h2 className="font-serif text-2xl">New list</h2>
              <label className="block text-sm font-medium">
                Name
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                  placeholder="e.g. Books that made me cry"
                  className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-4 py-3 font-normal outline-none focus:border-[#8B6F47]"
                />
              </label>

              <div>
                <p className="mb-2 text-sm font-medium">Cover picture (optional)</p>
                <ListCoverPicker
                  currentUrl={null}
                  file={file}
                  url={url}
                  onFile={setFile}
                  onUrl={setUrl}
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white disabled:opacity-50"
                >
                  {busy ? "Creating..." : "Create list"}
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

        {loading ? (
          <p>Loading your lists...</p>
        ) : lists.length === 0 ? (
          <p className="text-sm italic text-[#786956]">No lists yet. Make your first one above.</p>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
            {lists.map((list) => {
              const count = list.book_list_items?.[0]?.count ?? 0;

              return (
                <Link
                  key={list.id}
                  href={`/lists/${list.id}`}
                  className="group block overflow-hidden rounded-2xl border border-[#E5D8C5] bg-white/80 transition hover:border-[#8B6F47] hover:shadow-md"
                >
                  <div className="flex aspect-[3/4] items-center justify-center bg-[#E8DDCC]">
                    {list.cover_url && isHttpsUrl(list.cover_url) ? (
                      <img
                        src={list.cover_url}
                        alt=""
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="px-3 text-center text-xs text-[#8C7D6A]">
                        No cover yet. Open the list to add one.
                      </span>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="font-serif text-lg leading-snug">{list.name}</p>
                    <p className="text-xs text-[#8C7D6A]">
                      {count} {count === 1 ? "book" : "books"}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

export default function ListsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">Loading your lists...</main>
      }
    >
      <ListsContent />
    </Suspense>
  );
}