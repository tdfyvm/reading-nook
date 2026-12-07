"use client";

import { useState } from "react";

export default function BookThumb({
  title,
  src,
  className,
}: {
  title: string;
  src: string | null;
  className: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex items-center justify-center overflow-hidden bg-[#E8DDCC] p-1 text-center font-serif text-[10px] leading-tight text-[#554536]`}
      >
        {title}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Cover of ${title}`}
      referrerPolicy="no-referrer"
      loading="lazy"
      className={`${className} object-cover`}
      onError={() => setFailed(true)}
    />
  );
}