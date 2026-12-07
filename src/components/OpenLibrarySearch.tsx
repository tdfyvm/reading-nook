"use client";

import { useState } from "react";
import BookThumb from "@/components/BookThumb";

export type OLResult = {
  key: string;
  title: string;
  author: string | null;
  cover_id: number | null;
};

export default function OpenLibrarySearch({
  initialQuery = "",
  actionLabel,
  onPick,
  busy = false,
}: {
  initialQuery?: string;
  actionLabel: string;
  onPick: (result: OLResult) => void | Promise<void>;
  busy?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<OLResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  async function search() {
    const text = query.trim();
    if (!text) return;

    setSearching(true);
    setSearched(false);
    setError("");

    try {
      const params = new URLSearchParams({
        q: text,
        fields: "key,title,author_name,cover_i",
        limit: "12",
      });

      const response = await fetch(
        `https://openlibrary.org/search.json?${params.toString()}`
      );

      if (!response.ok) throw new Error("Search failed");

      const json: {
        docs?: {
          key: string;
          title?: string;
          author_name?: string[];
          cover_i?: number;
        }[];
      } = await response.json();

      setResults(
        (json.docs ?? [])
          .filter((doc) => doc.title)
          .map((doc) => ({
            key: doc.key,
            title: doc.title as string,
            author: doc.author_name?.[0] ?? null,
            cover_id: doc.cover_i ?? null,
          }))
      );
      setSearched(true);
    } catch {
      setError("Couldn't search right now. Please try again in a moment.");
    } finally {
      setSearching(false);
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void search();
            }
          }}
          placeholder="Search by title, series or author..."
          className="w-full rounded-xl border border-[#DCCFBD] bg-white px-4 py-3 outline-none focus:border-[#8B6F47]"
        />
        <button
          type="button"
          onClick={() => void search()}
          disabled={searching || !query.trim()}
          className="rounded-xl bg-[#65795A] px-5 py-3 text-white disabled:opacity-50"
        >
          {searching ? "Searching..." : "Search"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {searched && results.length === 0 && (
        <p className="mt-3 text-sm text-[#786956]">No books found.</p>
      )}

      {results.length > 0 && (
        <ul className="mt-3 space-y-2">
          {results.map((result) => (
            <li
              key={result.key}
              className="flex items-center gap-3 rounded-xl border border-[#EEE2D1] bg-white p-3"
            >
              <BookThumb
                title={result.title}
                src={
                  result.cover_id
                    ? `https://covers.openlibrary.org/b/id/${result.cover_id}-M.jpg`
                    : null
                }
                className="h-16 w-11 shrink-0 rounded"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{result.title}</p>
                {result.author && (
                  <p className="truncate text-sm text-[#786956]">{result.author}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void onPick(result)}
                disabled={busy}
                className="rounded-lg border border-[#DCCFBD] px-3 py-2 text-sm hover:bg-[#F0E8DB] disabled:opacity-50"
              >
                {actionLabel}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}