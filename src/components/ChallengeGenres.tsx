"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

function Tags({
  title,
  help,
  value,
  onChange,
  listId,
  tone,
}: {
  title: string;
  help: string;
  value: string[];
  onChange: (next: string[]) => void;
  listId: string;
  tone: "include" | "exclude";
}) {
  const [text, setText] = useState("");

  function add() {
    const clean = text.trim().toLowerCase().slice(0, 40);
    setText("");
    if (!clean || value.includes(clean) || value.length >= 20) return;
    onChange([...value, clean]);
  }

  return (
    <div>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs text-[#8C7D6A]">{help}</p>

      <div className="mt-2 flex flex-wrap gap-2">
        {value.map((genre) => (
          <span
            key={genre}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm capitalize ${
              tone === "include" ? "bg-[#DCE6D2] text-[#3E5238]" : "bg-[#F6D9D5] text-[#7A2E24]"
            }`}
          >
            {genre}
            <button
              type="button"
              onClick={() => onChange(value.filter((item) => item !== genre))}
              aria-label={`Remove ${genre}`}
              className="text-xs"
            >
              ✕
            </button>
          </span>
        ))}
      </div>

      <div className="mt-2 flex gap-2">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              add();
            }
          }}
          list={listId}
          maxLength={40}
          placeholder="Type a genre..."
          className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm font-normal"
        />
        <button
          type="button"
          onClick={add}
          className="rounded-xl border border-[#DCCFBD] px-4 py-2 text-sm hover:bg-[#F0E8DB]"
        >
          Add
        </button>
      </div>
    </div>
  );
}

export default function ChallengeGenres({
  include,
  exclude,
  onInclude,
  onExclude,
}: {
  include: string[];
  exclude: string[];
  onInclude: (next: string[]) => void;
  onExclude: (next: string[]) => void;
}) {
  const [suggestions, setSuggestions] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data } = await supabase.from("books").select("genre").not("genre", "is", null);
      if (cancelled) return;

      const set = new Set<string>();
      (data ?? []).forEach((row) =>
        String(row.genre ?? "")
          .split(/[,;]/)
          .map((part) => part.trim().toLowerCase())
          .filter(Boolean)
          .forEach((part) => set.add(part))
      );
      setSuggestions([...set].sort());
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <fieldset className="space-y-4">
      <legend className="text-sm font-medium">Genres</legend>

      <Tags
        title="Only count these genres"
        help="Leave empty to count every genre."
        value={include}
        onChange={onInclude}
        listId="genre-suggestions"
        tone="include"
      />
      <Tags
        title="Don't count these genres"
        help="A book with any of these genres is left out, even if it matches above."
        value={exclude}
        onChange={onExclude}
        listId="genre-suggestions"
        tone="exclude"
      />

      <datalist id="genre-suggestions">
        {suggestions.map((genre) => (
          <option key={genre} value={genre} />
        ))}
      </datalist>
    </fieldset>
  );
}