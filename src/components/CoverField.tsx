"use client";

import { useEffect, useState } from "react";

type CoverFieldProps = {
  title: string;
  customUrl: string | null;
  coverId: number | null;
  file: File | null;
  remove: boolean;
  onFileChange: (file: File | null) => void;
  onRemoveChange: (remove: boolean) => void;
  url?: string;
  onUrlChange?: (url: string) => void;
};

function looksLikeImageUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export default function CoverField({
  title,
  customUrl,
  coverId,
  file,
  remove,
  onFileChange,
  onRemoveChange,
  url = "",
  onUrlChange,
}: CoverFieldProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [brokenUrl, setBrokenUrl] = useState("");

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const typedUrl = url.trim();
  const typedValid = looksLikeImageUrl(typedUrl);

  const automaticUrl =
    coverId != null && coverId > 0
      ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
      : null;

  const shownUrl = previewUrl
    ? previewUrl
    : typedValid
      ? typedUrl
      : remove
        ? automaticUrl
        : (customUrl ?? automaticUrl);

  const source = previewUrl
    ? "New cover (not saved yet)"
    : typedValid
      ? "Cover from link (not saved yet)"
      : !remove && customUrl
        ? "Your custom cover"
        : automaticUrl
          ? "Automatic cover"
          : "No cover";

  return (
    <div className="block text-sm">
      <p className="mb-1">Cover</p>

      <div className="flex items-start gap-4 rounded-lg border border-[#d9cbb8] bg-white p-3">
        <div className="flex h-24 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-[#E8DDCC] text-center text-xs text-[#554536]">
          {shownUrl ? (
            <img
              src={shownUrl}
              alt={`Cover of ${title}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              onError={() => setBrokenUrl(shownUrl)}
            />
          ) : (
            <span className="p-1">No cover</span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-xs text-[#806b55]">{source}</p>

          <div>
            <p className="mb-1 text-xs text-[#806b55]">Upload an image</p>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null;
                onFileChange(chosen);
                onRemoveChange(false);
                if (chosen && onUrlChange) onUrlChange("");
              }}
              className="block w-full text-xs"
            />
          </div>

          {onUrlChange && (
            <div>
              <p className="mb-1 text-xs text-[#806b55]">
                Or paste an image link
              </p>
              <input
                type="url"
                value={url}
                onChange={(event) => {
                  onUrlChange(event.target.value);
                  onRemoveChange(false);
                  if (event.target.value.trim()) onFileChange(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
                placeholder="https://example.com/cover.jpg"
                className="w-full rounded-lg border border-[#d9cbb8] px-3 py-2 text-xs"
              />
              {typedUrl && !typedValid && (
                <p className="mt-1 text-xs text-red-700">
                  The link must start with https://
                </p>
              )}
              {typedValid && brokenUrl === typedUrl && (
                <p className="mt-1 text-xs text-red-700">
                  That link didn&apos;t load as an image. Try &quot;Copy image
                  address&quot; instead of the page address, or upload the file.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3 text-xs">
            {file && (
              <button
                type="button"
                onClick={() => onFileChange(null)}
                className="underline"
              >
                Undo new image
              </button>
            )}

            {typedUrl && (
              <button
                type="button"
                onClick={() => onUrlChange?.("")}
                className="underline"
              >
                Clear link
              </button>
            )}

            {customUrl && !file && !typedUrl && !remove && (
              <button
                type="button"
                onClick={() => onRemoveChange(true)}
                className="text-red-700 underline"
              >
                Remove custom cover
              </button>
            )}

            {remove && (
              <button
                type="button"
                onClick={() => onRemoveChange(false)}
                className="underline"
              >
                Keep custom cover
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}