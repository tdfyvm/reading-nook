"use client";

import { useCallback, useEffect, useState } from "react";

const KEY = "reading-nook-timer";

type Saved = {
  status: "idle" | "running" | "paused" | "stopped";
  accMs: number;
  since: number | null;
  startedAt: string | null;
  endedAt: string | null;
  bookId: string;
};

const IDLE: Saved = {
  status: "idle",
  accMs: 0,
  since: null,
  startedAt: null,
  endedAt: null,
  bookId: "",
};

function valid(value: unknown): value is Saved {
  if (!value || typeof value !== "object") return false;
  const s = value as Saved;
  return (
    ["idle", "running", "paused", "stopped"].includes(s.status) &&
    typeof s.accMs === "number" &&
    typeof s.bookId === "string"
  );
}

export function useReadingTimer() {
  const [s, setS] = useState<Saved>(IDLE);
  const [now, setNow] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (valid(parsed)) setS(parsed);
      }
    } catch {
      // Storage unavailable: start fresh
    }
    setNow(Date.now());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      // ignore
    }
  }, [s, ready]);

  useEffect(() => {
    if (s.status !== "running") return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [s.status]);

  const elapsedMs =
    s.accMs + (s.status === "running" && s.since !== null ? Math.max(0, now - s.since) : 0);

  const start = useCallback(() => {
    const t = Date.now();
    setNow(t);
    setS((c) => ({
      ...IDLE,
      bookId: c.bookId,
      status: "running",
      since: t,
      startedAt: new Date(t).toISOString(),
    }));
  }, []);

  const pause = useCallback(() => {
    const t = Date.now();
    setS((c) => ({
      ...c,
      status: "paused",
      accMs: c.accMs + (c.since !== null ? t - c.since : 0),
      since: null,
    }));
  }, []);

  const resume = useCallback(() => {
    const t = Date.now();
    setNow(t);
    setS((c) => ({ ...c, status: "running", since: t }));
  }, []);

  const stop = useCallback(() => {
    const t = Date.now();
    setS((c) => ({
      ...c,
      status: "stopped",
      accMs: c.accMs + (c.status === "running" && c.since !== null ? t - c.since : 0),
      since: null,
      endedAt: new Date(t).toISOString(),
    }));
  }, []);

  const reset = useCallback(() => setS(IDLE), []);
  const setBookId = useCallback((bookId: string) => setS((c) => ({ ...c, bookId })), []);

  return {
    ready,
    status: s.status,
    bookId: s.bookId,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    elapsedMs,
    start,
    pause,
    resume,
    stop,
    reset,
    setBookId,
  };
}

export type ReadingTimer = ReturnType<typeof useReadingTimer>;