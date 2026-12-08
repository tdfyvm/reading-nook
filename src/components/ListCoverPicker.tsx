"use client";

import { useEffect, useState } from "react";
import { isHttpsUrl } from "@/lib/library";

export default function ListCoverPicker({
  currentUrl,
  file,
  url,
  onFile,
  onUrl,
}: {
  currentUrl: string | null;
  file: File | null;
  url: string;
  onFile: (file: File | null) => void;
  onUrl: (url: string) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const typed = url.trim();
  const shown = preview ?? (isHttpsUrl(typed) ? typed : currentUrl);

  return (
    <div className="flex items-start gap-4">
      <div className="flex h-28 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#E8DDCC] text-center text-xs text-[#8C7D6A]">
        {shown ? (
          <img
            src={shown}
            alt="List cover preview"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="p-1">No cover</span>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2 text-sm">
        <div>
          <p className="mb-1 text-xs text-[#806b55]">Upload an image</p>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              onFile(chosen);
              if (chosen) onUrl("");
            }}
            className="block w-full text-xs"
          />
        </div>
        <div>
          <p className="mb-1 text-xs text-[#806b55]">Or paste an image link</p>
          <input
            type="url"
            value={url}
            onChange={(event) => {
              onUrl(event.target.value);
              if (event.target.value.trim()) onFile(null);
            }}
            placeholder="https://..."
            className="w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-xs"
          />
          {typed && !isHttpsUrl(typed) && (
            <p className="mt-1 text-xs text-red-700">The link must start with https://</p>
          )}
        </div>
      </div>
    </div>
  );
}