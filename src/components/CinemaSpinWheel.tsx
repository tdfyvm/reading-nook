"use client";

import { useEffect, useRef, useState } from "react";
import { PALETTES, type Palette } from "@/lib/wheelPalettes";

function point(angle: number, r: number) {
  return [r * Math.sin(angle), -r * Math.cos(angle)];
}

export default function CinemaSpinWheel({
  items,
  palette,
  onResult,
}: {
  items: string[];
  palette: Palette;
  onResult: (item: string) => void;
}) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    []
  );

  const colors = PALETTES[palette];
  const n = items.length;
  const step = n > 0 ? (2 * Math.PI) / n : 0;
  const stepDeg = n > 0 ? 360 / n : 0;

  function colorOf(i: number) {
    let index = i % colors.length;
    if (i === n - 1 && n > 1 && index === 0) index = 1;
    return colors[index];
  }

  function spin() {
    if (spinning || n < 2) return;

    const winner = Math.floor(Math.random() * n);
    const offset = (Math.random() - 0.5) * stepDeg * 0.7;
    const center = (winner + 0.5) * stepDeg;
    const target = (((offset - center) % 360) + 360) % 360;
    const base = rotation - (((rotation % 360) + 360) % 360);

    setSpinning(true);
    setRotation(base + 360 * 5 + target);

    timer.current = window.setTimeout(() => {
      setSpinning(false);
      onResult(items[winner]);
    }, 4600);
  }

  const showLabels = n <= 40;
  const fontSize = n <= 8 ? 7 : n <= 16 ? 6 : n <= 28 ? 4.5 : 3.5;

  return (
    <div className="text-center">
      <div className="relative mx-auto aspect-square w-full max-w-xs">
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-[-4px] z-10 -translate-x-1/2"
          style={{
            width: 0,
            height: 0,
            borderLeft: "12px solid transparent",
            borderRight: "12px solid transparent",
            borderTop: "22px solid #8E1F2F",
          }}
        />
        <svg
          viewBox="-100 -100 200 200"
          className="h-full w-full drop-shadow-lg"
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: spinning ? "transform 4.5s cubic-bezier(0.17, 0.67, 0.12, 1)" : "none",
          }}
          role="img"
          aria-label="Wheel"
        >
          <circle r="98" fill="#fff" stroke="#E5D8C5" strokeWidth="2" />
          {n === 0 && <circle r="94" fill="#F1ECE2" />}
          {n === 1 && <circle r="94" fill={colors[0]} />}

          {n >= 2 &&
            items.map((item, i) => {
              const [x0, y0] = point(i * step, 94);
              const [x1, y1] = point((i + 1) * step, 94);
              const large = step > Math.PI ? 1 : 0;
              const mid = (i + 0.5) * stepDeg - 90;
              const label = item.length > 18 ? `${item.slice(0, 17)}…` : item;

              return (
                <g key={`${item}-${i}`}>
                  <path
                    d={`M0 0 L${x0} ${y0} A94 94 0 ${large} 1 ${x1} ${y1} Z`}
                    fill={colorOf(i)}
                    stroke="#fff"
                    strokeWidth="1"
                  />
                  {showLabels && (
                    <text
                      transform={`rotate(${mid})`}
                      x={88}
                      y={fontSize / 3}
                      textAnchor="end"
                      fontSize={fontSize}
                      fill="#3A2B30"
                      fontFamily="serif"
                    >
                      {label}
                    </text>
                  )}
                </g>
              );
            })}

          <circle r="9" fill="#fff" stroke="#E5D8C5" strokeWidth="2" />
        </svg>
      </div>

      <button
        type="button"
        onClick={spin}
        disabled={spinning || n < 2}
        className="mt-4 rounded-full bg-[#8E1F2F] px-8 py-3 text-sm font-medium text-white hover:bg-[#A62A3C] disabled:opacity-50"
      >
        {spinning ? "Spinning..." : "Spin!"}
      </button>
      {n < 2 && <p className="mt-2 text-xs opacity-70">Add at least two things to spin.</p>}
    </div>
  );
}