"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Alert = {
  from_user: string;
  username: string;
  cnt: number;
  last_kind: "text" | "book" | "series";
  last_title: string | null;
  last_body: string | null;
};

export default function MessageAlerts() {
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data, error } = await supabase.rpc("get_new_message_alerts");
      if (cancelled || error) return;
      setAlerts((data ?? []) as Alert[]);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  async function seen() {
    setAlerts([]);
    await supabase.rpc("mark_alerts_seen");
  }

  if (alerts.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-label="New messages"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#D9C9A8] bg-[#FFFAEE] p-5 shadow-xl"
    >
      <h3 className="font-serif text-xl">
        {alerts.length === 1 ? "New message" : "New messages"} ✉️
      </h3>

      <ul className="mt-3 space-y-3">
        {alerts.map((alert) => (
          <li key={alert.from_user} className="text-sm">
            <p>
              <strong>{alert.username}</strong>{" "}
              {alert.last_kind === "book"
                ? `recommended a book${alert.last_title ? `: ${alert.last_title}` : ""}`
                : alert.last_kind === "series"
                  ? `boosted a series${alert.last_title ? `: ${alert.last_title}` : ""}`
                  : "sent you a message"}
              {Number(alert.cnt) > 1 && ` (+${Number(alert.cnt) - 1} more)`}
            </p>
            {alert.last_kind === "text" && alert.last_body && (
              <p className="truncate italic text-[#786956]">“{alert.last_body}”</p>
            )}
            <Link
              href={`/profile#chat-${alert.from_user}`}
              onClick={() => void seen()}
              className="mt-1 inline-block rounded-full bg-[#65795A] px-4 py-1.5 text-xs text-white hover:bg-[#536849]"
            >
              Open
            </Link>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => void seen()}
        className="mt-4 text-xs underline"
      >
        Later
      </button>
    </div>
  );
}