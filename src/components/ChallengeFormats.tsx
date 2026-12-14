"use client";

import { FORMAT_OPTIONS } from "@/lib/challenges";

export default function ChallengeFormats({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  function toggle(option: string) {
    onChange(
      value.includes(option) ? value.filter((item) => item !== option) : [...value, option]
    );
  }

  return (
    <fieldset>
      <legend className="text-sm font-medium">Which formats count?</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {FORMAT_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`cursor-pointer rounded-full border px-4 py-2 text-sm ${
              value.includes(option.value)
                ? "border-[#75634D] bg-[#75634D] text-white"
                : "border-[#DCCFBD] bg-white"
            }`}
          >
            <input
              type="checkbox"
              checked={value.includes(option.value)}
              onChange={() => toggle(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-[#8C7D6A]">
        {value.length === 0
          ? "Nothing ticked: every format counts."
          : "Only books with one of these reading versions count."}
      </p>
    </fieldset>
  );
}