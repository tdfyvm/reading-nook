"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadChallengeOptions, type ChallengeOption } from "@/lib/ideas";

export default function ChallengeLinkSelect({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const [options, setOptions] = useState<ChallengeOption[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const result = await loadChallengeOptions();
      if (cancelled) return;
      setOptions(result.options);
      setError(result.error);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <label className="block text-sm">
      Link to a challenge
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="mt-1 w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm disabled:opacity-50"
      >
        <option value="">Not linked</option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="mt-1 block text-xs text-red-700">
          Couldn&apos;t load your challenges: {error}
        </span>
      )}
      {!error && options.length === 0 && (
        <span className="mt-1 block text-xs text-[#8C7D6A]">
          You&apos;re not in any challenges yet.{" "}
          <Link href="/challenges" className="underline">
            Create one
          </Link>
        </span>
      )}
    </label>
  );
}