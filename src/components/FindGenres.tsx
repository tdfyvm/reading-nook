"use client";

import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Target = { id: string; title: string; author: string };

const DELAY_MS = 400;

const GENRES: [RegExp, string][] = [
  [/fantasy/, "Fantasy"],
  [/science fiction|sci-fi/, "Science fiction"],
  [/dystopi/, "Dystopian"],
  [/romance|love stor/, "Romance"],
  [/mystery|detective/, "Mystery"],
  [/thriller|suspense/, "Thriller"],
  [/horror|ghost/, "Horror"],
  [/crime/, "Crime"],
  [/historical/, "Historical fiction"],
  [/young adult|teen/, "Young adult"],
  [/graphic novel|comics|manga|manhwa|manhua/, "Graphic novel"],
  [/paranormal|vampire|supernatural/, "Paranormal"],
  [/adventure/, "Adventure"],
  [/humor|humour|comedy|satire/, "Humor"],
  [/mythology|fairy tale|folklore/, "Mythology"],
  [/classic/, "Classics"],
  [/literary/, "Literary fiction"],
  [/contemporary/, "Contemporary"],
  [/biograph|autobiograph/, "Biography"],
  [/memoir/, "Memoir"],
  [/self-help|self help/, "Self-help"],
  [/psycholog/, "Psychology"],
  [/philosoph/, "Philosophy"],
  [/histor/, "History"],
  [/poetry|poems/, "Poetry"],
  [/science(?! fiction)/, "Science"],
];

function cleanTitle(title: string) {
  return title.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

function pickTopTwo(subjectLists: string[][]): string | null {
  const counts = new Map<string, { count: number; order: number }>();
  let order = 0;

  for (const subjects of subjectLists) {
    const seenInThisEdition = new Set<string>();

    for (const raw of subjects) {
      const subject = raw.toLowerCase();
      for (const [pattern, label] of GENRES) {
        if (pattern.test(subject) && !seenInThisEdition.has(label)) {
          seenInThisEdition.add(label);
          const entry = counts.get(label);
          if (entry) entry.count++;
          else counts.set(label, { count: 1, order: order++ });
        }
      }
    }
  }

  const top = [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].order - b[1].order)
    .slice(0, 2)
    .map(([label]) => label);

  return top.length > 0 ? top.join(", ") : null;
}

async function lookup(book: Target): Promise<string | null> {
  const params = new URLSearchParams({
    title: cleanTitle(book.title),
    fields: "subject",
    limit: "5",
  });

  if (book.author && book.author !== "Unknown author") {
    params.set("author", book.author);
  }

  const response = await fetch(
    `https://openlibrary.org/search.json?${params.toString()}`
  );

  if (response.status === 429) throw new Error("rate-limited");
  if (!response.ok) return null;

  const json: { docs?: { subject?: string[] }[] } = await response.json();
  const lists = (json.docs ?? []).map((doc) => doc.subject ?? []);

  return pickTopTwo(lists);
}

export default function FindGenres() {
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const stopRef = useRef(false);

  async function check() {
    setError("");
    setResult("");
    setTargets(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please log in again.");
      return;
    }

    const { data, error: loadError } = await supabase
      .from("books")
      .select("id, title, author, genre")
      .eq("owner_id", user.id);

    if (loadError) {
      setError("Couldn't load your library: " + loadError.message);
      return;
    }

    setTargets(
      (data ?? [])
        .filter((book) => !(book.genre as string | null)?.trim())
        .map((book) => ({
          id: book.id as string,
          title: book.title as string,
          author: book.author as string,
        }))
    );
  }

  async function run() {
    if (!targets || busy) return;

    stopRef.current = false;
    setBusy(true);
    setError("");
    setResult("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please log in again.");
      setBusy(false);
      return;
    }

    let saved = 0;
    let none = 0;
    let processed = 0;

    for (const book of targets) {
      if (stopRef.current) break;

      setProgress(`Looking up ${processed + 1} of ${targets.length}...`);

      try {
        const genre = await lookup(book);

        if (genre) {
          const { error: updateError } = await supabase
            .from("books")
            .update({ genre })
            .eq("id", book.id)
            .eq("owner_id", user.id);

          if (updateError) console.error("Couldn't save genre:", updateError.message);
          else saved++;
        } else {
          none++;
        }
      } catch {
        setError(
          `Open Library asked us to slow down, so the lookup paused after ${processed} books. Wait a minute and run it again. Genres already found are kept.`
        );
        break;
      }

      processed++;
      await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
    }

    setBusy(false);
    setProgress("");
    setTargets(null);
    setResult(`Done. ${saved} books got genres, ${none} had no clear genre.`);
  }

  return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
      <h2 className="font-serif text-2xl">Find genres</h2>
      <p className="mt-2 text-sm text-[#786956]">
        Goodreads doesn&apos;t export genres, so they&apos;re looked up on Open
        Library. Each book without a genre gets its two most common genres.
        Genres you&apos;ve set yourself are never changed.
      </p>

      <button
        type="button"
        onClick={() => void check()}
        disabled={busy}
        className="mt-4 rounded-full border border-[#D8CCBA] px-5 py-3 text-sm hover:bg-[#EEE6D9] disabled:opacity-50"
      >
        Check my library
      </button>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {targets && (
        <div className="mt-5 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-4 text-sm">
          {targets.length === 0 ? (
            <p>Every book already has a genre.</p>
          ) : (
            <>
              <p>
                <strong>{targets.length}</strong>{" "}
                {targets.length === 1 ? "book has" : "books have"} no genre.
                About {Math.max(1, Math.ceil((targets.length * 0.8) / 60))}{" "}
                minute(s). Keep this page open.
              </p>
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => void run()}
                  disabled={busy}
                  className="rounded-full bg-[#65795A] px-5 py-3 text-white hover:bg-[#536849] disabled:opacity-50"
                >
                  {busy ? progress : `Find genres for ${targets.length} books`}
                </button>
                {busy && (
                  <button
                    type="button"
                    onClick={() => {
                      stopRef.current = true;
                    }}
                    className="rounded-full border border-[#D8CCBA] px-5 py-3"
                  >
                    Stop
                  </button>
                )}
              </div>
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