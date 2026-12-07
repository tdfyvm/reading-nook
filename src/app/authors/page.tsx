"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { isHttpsUrl, normalizeKey } from "@/lib/library";

type AuthorLink = { label: string; url: string };

type Author = {
  id: string;
  ol_key: string;
  name: string;
  links: AuthorLink[];
};

type AuthorHit = {
  key: string;
  name: string;
  top_work?: string;
  work_count?: number;
  birth_date?: string;
};

type Work = {
  key: string;
  title: string;
  first_publish_year?: number;
  cover_i?: number;
};

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm outline-none focus:border-[#8B6F47]";

function AuthorCard({
  author,
  ownedTitles,
  onSaveLinks,
  onRemove,
  onAddBook,
}: {
  author: Author;
  ownedTitles: Set<string>;
  onSaveLinks: (links: AuthorLink[]) => Promise<string>;
  onRemove: () => void;
  onAddBook: (work: Work, authorName: string) => Promise<string>;
}) {
  const [showWorks, setShowWorks] = useState(false);
  const [works, setWorks] = useState<Work[] | null>(null);
  const [worksError, setWorksError] = useState("");
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [localError, setLocalError] = useState("");
  const [added, setAdded] = useState<Set<string>>(new Set());

  async function toggleWorks() {
    const next = !showWorks;
    setShowWorks(next);

    if (!next || works) return;

    try {
      const params = new URLSearchParams({
        q: `author_key:${author.ol_key}`,
        sort: "new",
        fields: "key,title,first_publish_year,cover_i",
        limit: "8",
      });

      const response = await fetch(`https://openlibrary.org/search.json?${params.toString()}`);
      if (!response.ok) throw new Error("failed");

      const json: { docs?: Work[] } = await response.json();
      setWorks(json.docs ?? []);
    } catch {
      setWorksError("Couldn't load their books right now.");
    }
  }

  async function addLink() {
    const cleanUrl = url.trim();
    const cleanLabel = label.trim() || "Link";

    if (!isHttpsUrl(cleanUrl)) {
      setLocalError("The link must be a valid address starting with https://");
      return;
    }

    if (author.links.length >= 12) {
      setLocalError("You can save up to 12 links per author.");
      return;
    }

    const problem = await onSaveLinks([
      ...author.links,
      { label: cleanLabel.slice(0, 40), url: cleanUrl },
    ]);

    setLocalError(problem);

    if (!problem) {
      setLabel("");
      setUrl("");
    }
  }

  return (
    <article className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-5">
      <div className="flex gap-4">
        <BookThumb
          title={author.name}
          src={`https://covers.openlibrary.org/a/olid/${author.ol_key}-M.jpg?default=false`}
          className="h-24 w-20 shrink-0 rounded-xl shadow"
        />

        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-xl">{author.name}</h3>

          <div className="mt-2 flex flex-wrap gap-2">
            {author.links
              .filter((link) => isHttpsUrl(link.url))
              .map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-[#D8CCBA] px-3 py-1 text-xs hover:bg-[#EEE6D9]"
                >
                  {link.label} ↗
                </a>
              ))}
            {author.links.length === 0 && (
              <span className="text-xs italic text-[#8C7D6A]">
                No links yet. Add their website or socials below.
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-4 text-xs">
            <button type="button" onClick={() => void toggleWorks()} className="underline">
              {showWorks ? "Hide newest books" : "Newest books"}
            </button>
            <button type="button" onClick={() => setEditing((v) => !v)} className="underline">
              {editing ? "Done" : "Edit links"}
            </button>
            <button type="button" onClick={onRemove} className="text-red-700 underline">
              Remove
            </button>
          </div>
        </div>
      </div>

      {editing && (
        <div className="mt-4 space-y-3 rounded-xl bg-[#FAF5ED] p-4">
          {author.links.map((link) => (
            <div key={link.url} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">
                <strong>{link.label}</strong>{" "}
                <span className="text-xs text-[#8C7D6A]">{link.url}</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  void onSaveLinks(author.links.filter((item) => item.url !== link.url))
                }
                className="text-xs text-red-700 underline"
              >
                Remove
              </button>
            </div>
          ))}

          <div className="grid gap-2 sm:grid-cols-[8rem_1fr_auto]">
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={40}
              placeholder="Website, Instagram..."
              className={inputClass}
            />
            <input
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://..."
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => void addLink()}
              className="rounded-xl bg-[#65795A] px-4 py-2 text-sm text-white"
            >
              Add
            </button>
          </div>

          {localError && (
            <p role="alert" className="text-xs text-red-700">
              {localError}
            </p>
          )}
        </div>
      )}

      {showWorks && (
        <div className="mt-4">
          {worksError && (
            <p role="alert" className="text-sm text-red-700">
              {worksError}
            </p>
          )}
          {!works && !worksError && <p className="text-sm">Loading...</p>}

          {works && works.length === 0 && (
            <p className="text-sm italic text-[#786956]">No books found.</p>
          )}

          {works && works.length > 0 && (
            <ul className="space-y-2">
              {works.map((work) => {
                const owned =
                  ownedTitles.has(normalizeKey(work.title)) || added.has(work.key);

                return (
                  <li
                    key={work.key}
                    className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-white p-2"
                  >
                    <BookThumb
                      title={work.title}
                      src={
                        work.cover_i
                          ? `https://covers.openlibrary.org/b/id/${work.cover_i}-S.jpg`
                          : null
                      }
                      className="h-14 w-10 shrink-0 rounded"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{work.title}</p>
                      <p className="text-xs text-[#8C7D6A]">
                        {work.first_publish_year ?? "Year unknown"}
                      </p>
                    </div>
                    {owned ? (
                      <span className="text-xs text-[#65795A]">In your library</span>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          const problem = await onAddBook(work, author.name);
                          if (problem) setWorksError(problem);
                          else setAdded((current) => new Set(current).add(work.key));
                        }}
                        className="rounded-lg border border-[#DCCFBD] px-3 py-1 text-xs hover:bg-[#F0E8DB]"
                      >
                        + Want to read
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-2 text-xs text-[#8C7D6A]">
            Newest first, as listed by Open Library. Very recent releases can
            take a while to appear there.
          </p>
        </div>
      )}
    </article>
  );
}

function AuthorsContent() {
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<AuthorHit[]>([]);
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

    setUserId(user.id);

    const { data, error: loadError } = await supabase
      .from("favorite_authors")
      .select("id, ol_key, name, links")
      .eq("user_id", user.id)
      .order("name", { ascending: true });

    if (loadError) {
      setError("Couldn't load your authors: " + loadError.message);
    } else {
      setAuthors((data ?? []) as Author[]);
    }

    const { data: books } = await supabase
      .from("books")
      .select("title")
      .eq("owner_id", user.id);

    setOwned(new Set((books ?? []).map((book) => normalizeKey(book.title as string))));
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const text = query.trim();
    if (!text) return;

    setSearching(true);
    setSearched(false);
    setError("");

    try {
      const response = await fetch(
        `https://openlibrary.org/search/authors.json?${new URLSearchParams({
          q: text,
          limit: "8",
        }).toString()}`
      );

      if (!response.ok) throw new Error("failed");

      const json: { docs?: AuthorHit[] } = await response.json();
      setHits((json.docs ?? []).filter((doc) => /^OL\d+A$/.test(doc.key)));
      setSearched(true);
    } catch {
      setError("Couldn't search right now. Please try again in a moment.");
    } finally {
      setSearching(false);
    }
  }

  async function addAuthor(hit: AuthorHit) {
    if (!userId) return;

    if (authors.some((author) => author.ol_key === hit.key)) {
      setMessage(`${hit.name} is already in your favourites.`);
      return;
    }

    setError("");
    setMessage("");

    let links: AuthorLink[] = [];

    try {
      const response = await fetch(`https://openlibrary.org/authors/${hit.key}.json`);

      if (response.ok) {
        const json: { links?: { title?: string; url?: string }[] } = await response.json();

        links = (json.links ?? [])
          .filter((link) => link.url && isHttpsUrl(link.url))
          .slice(0, 8)
          .map((link) => ({
            label: (link.title || "Link").slice(0, 40),
            url: link.url as string,
          }));
      }
    } catch {
      // Links are optional; the author is still added
    }

    const { error: insertError } = await supabase.from("favorite_authors").insert({
      user_id: userId,
      ol_key: hit.key,
      name: hit.name.slice(0, 200),
      links,
    });

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setMessage(
      links.length > 0
        ? `${hit.name} added with ${links.length} ${links.length === 1 ? "link" : "links"} from Open Library.`
        : `${hit.name} added. Open Library has no links for them, so add their website or socials yourself.`
    );
    setHits([]);
    setSearched(false);
    setQuery("");
    await load();
  }

  async function saveLinks(author: Author, links: AuthorLink[]) {
    const { error: updateError } = await supabase
      .from("favorite_authors")
      .update({ links })
      .eq("id", author.id)
      .eq("user_id", userId ?? "");

    if (updateError) return updateError.message;

    setAuthors((current) =>
      current.map((item) => (item.id === author.id ? { ...item, links } : item))
    );
    return "";
  }

  async function removeAuthor(author: Author) {
    if (!window.confirm(`Remove ${author.name} from your favourites?`)) return;

    const { error: deleteError } = await supabase
      .from("favorite_authors")
      .delete()
      .eq("id", author.id)
      .eq("user_id", userId ?? "");

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setAuthors((current) => current.filter((item) => item.id !== author.id));
  }

  async function addBook(work: Work, authorName: string) {
    if (!userId) return "Please log in again.";

    const { error: insertError } = await supabase.from("books").insert({
      owner_id: userId,
      title: work.title.slice(0, 300),
      author: authorName.slice(0, 300),
      status: "Want to read",
      rating: 0,
      cover_id: work.cover_i ?? null,
    });

    if (insertError) return insertError.message;

    setOwned((current) => new Set(current).add(normalizeKey(work.title)));
    return "";
  }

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
          <h1 className="font-serif text-4xl">Favourite authors</h1>
          <p className="mt-3 max-w-xl text-[#786956]">
            Keep your favourite authors, their websites and socials, and their
            newest books in one place.
          </p>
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

        <section className="mb-8 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
          <h2 className="font-serif text-2xl">Add an author</h2>

          <form onSubmit={search} className="mt-4 flex gap-2">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name..."
              className="w-full rounded-xl border border-[#DCCFBD] px-4 py-3 outline-none focus:border-[#8B6F47]"
            />
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="rounded-xl bg-[#6D5940] px-5 py-3 font-medium text-white disabled:opacity-50"
            >
              {searching ? "Searching..." : "Search"}
            </button>
          </form>

          {searched && hits.length === 0 && (
            <p className="mt-3 text-sm text-[#786956]">No authors found.</p>
          )}

          {hits.length > 0 && (
            <ul className="mt-4 space-y-2">
              {hits.map((hit) => (
                <li
                  key={hit.key}
                  className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-3"
                >
                  <BookThumb
                    title={hit.name}
                    src={`https://covers.openlibrary.org/a/olid/${hit.key}-S.jpg?default=false`}
                    className="h-12 w-10 shrink-0 rounded"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{hit.name}</p>
                    <p className="truncate text-xs text-[#8C7D6A]">
                      {hit.top_work ? `Known for ${hit.top_work}` : "Author"}
                      {hit.work_count ? ` · ${hit.work_count} works` : ""}
                      {hit.birth_date ? ` · born ${hit.birth_date}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void addAuthor(hit)}
                    className="rounded-lg border border-[#DCCFBD] px-3 py-2 text-sm hover:bg-white"
                  >
                    + Add
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {loading ? (
          <p>Loading your authors...</p>
        ) : authors.length === 0 ? (
          <p className="text-sm italic text-[#786956]">
            No favourite authors yet. Search for one above.
          </p>
        ) : (
          <div className="space-y-4">
            {authors.map((author) => (
              <AuthorCard
                key={author.id}
                author={author}
                ownedTitles={owned}
                onSaveLinks={(links) => saveLinks(author, links)}
                onRemove={() => void removeAuthor(author)}
                onAddBook={addBook}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

export default function AuthorsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Loading your authors...
        </main>
      }
    >
      <AuthorsContent />
    </Suspense>
  );
}