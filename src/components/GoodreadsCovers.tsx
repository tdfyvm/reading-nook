"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { supabase } from "@/lib/supabase";
import { normalize, parseCsv } from "@/components/GoodreadsImport";

type Target = { id: string; title: string; isbns: string[] };

const DELAY_MS = 350;

function cleanIsbn(value: string) {
  // Goodreads writes ISBNs like ="0439023483"
  const digits = value.replace(/[^0-9Xx]/g, "").toUpperCase();
  return digits.length === 10 || digits.length === 13 ? digits : "";
}

async function findCoverId(isbns: string[]): Promise<number | null> {
  for (const isbn of isbns) {
    const params = new URLSearchParams({
      q: `isbn:${isbn}`,
      fields: "cover_i",
      limit: "5",
    });

    const response = await fetch(
      `https://openlibrary.org/search.json?${params.toString()}`
    );

    if (response.status === 429) throw new Error("rate-limited");
    if (!response.ok) continue;

    const json: { docs?: { cover_i?: number }[] } = await response.json();
    const doc = json.docs?.find((item) => typeof item.cover_i === "number");

    if (doc?.cover_i) return doc.cover_i;
  }

  return null;
}

export default function GoodreadsCovers() {
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [noCover, setNoCover] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const stopRef = useRef(false);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setResult("");
    setTargets(null);

    if (file.size > 10 * 1024 * 1024) {
      setError("That file is too large for a Goodreads export.");
      return;
    }

    const rows = parseCsv(await file.text());
    const header = rows[0]?.map((name) => name.trim()) ?? [];

    if (!header.includes("Title") || !header.includes("Author")) {
      setError("This doesn't look like a Goodreads export CSV.");
      return;
    }

    const col = (name: string) => header.indexOf(name);
    const isbnMap = new Map<string, string[]>();

    for (const row of rows.slice(1)) {
      const title = (row[col("Title")] ?? "").trim();
      const author = (row[col("Author")] ?? "").trim() || "Unknown author";
      if (!title) continue;

      const isbns = [
        cleanIsbn(row[col("ISBN13")] ?? ""),
        cleanIsbn(row[col("ISBN")] ?? ""),
      ].filter(Boolean);

      if (isbns.length === 0) continue;

      const key = `${normalize(title)}|${normalize(author)}`;
      const merged = new Set([...(isbnMap.get(key) ?? []), ...isbns]);
      isbnMap.set(key, [...merged]);
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please log in again.");
      return;
    }

    const { data: mine, error: mineError } = await supabase
      .from("books")
      .select("id, title, author, cover_id, custom_cover_url")
      .eq("owner_id", user.id);

    if (mineError) {
      setError("Couldn't load your library: " + mineError.message);
      return;
    }

    const missing = (mine ?? []).filter(
      (book) => book.cover_id == null && !book.custom_cover_url
    );

    const found: Target[] = [];

    for (const book of missing) {
      const key = `${normalize(book.title as string)}|${normalize(
        book.author as string
      )}`;
      const isbns = isbnMap.get(key);
      if (isbns) {
        found.push({ id: book.id as string, title: book.title as string, isbns });
      }
    }

    setNoCover(missing.length);
    setTargets(found);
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
    let notFound = 0;
    let processed = 0;

    for (const target of targets) {
      if (stopRef.current) break;

      setProgress(`Looking up ${processed + 1} of ${targets.length}...`);

      try {
        const coverId = await findCoverId(target.isbns);

        if (coverId) {
          const { error: updateError } = await supabase
            .from("books")
            .update({ cover_id: coverId })
            .eq("id", target.id)
            .eq("owner_id", user.id);

          if (updateError) {
            console.error("Couldn't save cover:", updateError.message);
          } else {
            saved++;
          }
        } else {
          notFound++;
        }
      } catch {
        setError(
          `Open Library asked us to slow down, so the lookup paused after ${processed} books. Wait a minute, choose the file again and continue. Covers already found are kept.`
        );
        break;
      }

      processed++;
      await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
    }

    setBusy(false);
    setProgress("");
    setTargets(null);
    setResult(
      `Done. ${saved} covers added, ${notFound} not available on Open Library.`
    );
  }

  return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
      <h2 className="font-serif text-2xl">Find covers with Goodreads data</h2>
      <p className="mt-2 text-sm text-[#786956]">
        Goodreads doesn&apos;t export cover images, but it does export each
        book&apos;s ISBN. Choose the same CSV file again and covers are looked
        up on Open Library by ISBN, for books that have none yet. Custom covers
        are never replaced.
      </p>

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

      {targets && (
        <div className="mt-5 rounded-xl border border-[#EEE2D1] bg-[#FAF5ED] p-4 text-sm">
          <p>
            {noCover} {noCover === 1 ? "book has" : "books have"} no cover.{" "}
            <strong>{targets.length}</strong> of them have an ISBN in this file.
          </p>

          {targets.length > 0 && (
            <>
              <p className="mt-2 text-xs text-[#8C7D6A]">
                About {Math.max(1, Math.ceil((targets.length * 0.6) / 60))}{" "}
                minute(s). Keep this page open.
              </p>
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => void run()}
                  disabled={busy}
                  className="rounded-full bg-[#65795A] px-5 py-3 text-white hover:bg-[#536849] disabled:opacity-50"
                >
                  {busy ? progress : `Find ${targets.length} covers`}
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