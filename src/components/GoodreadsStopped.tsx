"use client";

import { useState, type ChangeEvent } from "react";
import { supabase } from "@/lib/supabase";
import { normalize, parseCsv } from "@/components/GoodreadsImport";

type FileEntry = { key: string; shelves: string[] };
type LibBook = { id: string; title: string; author: string; status: string };

export default function GoodreadsStopped() {
  const [entries, setEntries] = useState<FileEntry[] | null>(null);
  const [library, setLibrary] = useState<LibBook[]>([]);
  const [shelfInput, setShelfInput] = useState(
    "dnf, did-not-finish, stopped-reading, abandoned"
  );
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setResult("");
    setEntries(null);
    setExcluded(new Set());

    const rows = parseCsv(await file.text());
    const header = rows[0]?.map((name) => name.trim()) ?? [];

    if (!header.includes("Title") || !header.includes("Bookshelves")) {
      setError("This doesn't look like a Goodreads export CSV.");
      return;
    }

    const col = (name: string) => header.indexOf(name);

    const parsed: FileEntry[] = [];
    for (const row of rows.slice(1)) {
      const title = (row[col("Title")] ?? "").trim();
      if (!title) continue;
      const author = (row[col("Author")] ?? "").trim() || "Unknown author";
      const shelves = (row[col("Bookshelves")] ?? "")
        .split(",")
        .map((shelf) => normalize(shelf))
        .filter(Boolean);
      parsed.push({ key: `${normalize(title)}|${normalize(author)}`, shelves });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please log in again.");
      return;
    }

    const { data, error: loadError } = await supabase
      .from("books")
      .select("id, title, author, status")
      .eq("owner_id", user.id);

    if (loadError) {
      setError("Couldn't load your library: " + loadError.message);
      return;
    }

    setLibrary((data ?? []) as LibBook[]);
    setEntries(parsed);
  }

  const wanted = new Set(
    shelfInput.split(",").map((name) => normalize(name)).filter(Boolean)
  );

  const shelvesByKey = new Map<string, string[]>();
  (entries ?? []).forEach((entry) => shelvesByKey.set(entry.key, entry.shelves));

  const matches = library.filter((book) => {
    if (book.status === "Stopped reading") return false;
    const shelves = shelvesByKey.get(`${normalize(book.title)}|${normalize(book.author)}`);
    return !!shelves && shelves.some((shelf) => wanted.has(shelf));
  });

  const selected = matches.filter((book) => !excluded.has(book.id));

  async function apply() {
    if (busy || selected.length === 0) return;

    setBusy(true);
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please log in again.");
      setBusy(false);
      return;
    }

    const { error: updateError } = await supabase
      .from("books")
      .update({ status: "Stopped reading" })
      .in("id", selected.map((book) => book.id))
      .eq("owner_id", user.id);

    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setResult(`${selected.length} books moved to Stopped reading.`);
    setEntries(null);
  }

  return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
      <h2 className="font-serif text-2xl">Move Goodreads DNF books</h2>
      <p className="mt-2 text-sm text-[#786956]">
        Choose your Goodreads CSV again. Books that were on one of the shelves
        below are moved to <strong>Stopped reading</strong>. You can untick any
        book before applying.
      </p>

      <label className="mt-4 block text-sm">
        Goodreads shelf names (comma separated)
        <input
          value={shelfInput}
          onChange={(event) => setShelfInput(event.target.value)}
          className="mt-1 w-full rounded-xl border border-[#DCCFBD] px-3 py-2"
        />
      </label>

      <input
        type="file"
        accept=".csv,text/csv"
        onChange={(event) => void onFile(event)}
        disabled={busy}
        className="mt-4 block w-full text-sm"
      />

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {entries && (
        <div className="mt-5 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-4 text-sm">
          {matches.length === 0 ? (
            <p>
              No books matched those shelf names. Check the spelling of your
              Goodreads shelf, or change the books by hand in Edit book.
            </p>
          ) : (
            <>
              <p>
                <strong>{selected.length}</strong> of {matches.length} books will
                be moved.
              </p>
              <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto">
                {matches.map((book) => (
                  <li key={book.id}>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!excluded.has(book.id)}
                        onChange={() =>
                          setExcluded((current) => {
                            const next = new Set(current);
                            if (next.has(book.id)) next.delete(book.id);
                            else next.add(book.id);
                            return next;
                          })
                        }
                        className="accent-[#65795A]"
                      />
                      <span>
                        {book.title}{" "}
                        <span className="text-xs text-[#8C7D6A]">
                          (now: {book.status})
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => void apply()}
                disabled={busy || selected.length === 0}
                className="mt-4 rounded-full bg-[#65795A] px-5 py-3 text-white hover:bg-[#536849] disabled:opacity-50"
              >
                {busy ? "Moving..." : `Move ${selected.length} books`}
              </button>
            </>
          )}
        </div>
      )}

      {result && (
        <p role="status" className="mt-4 text-sm text-green-800">
          {result}
        </p>
      )}
    </section>
  );
}