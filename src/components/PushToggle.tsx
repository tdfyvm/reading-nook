"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

type State = "checking" | "unsupported" | "blocked" | "off" | "on";

function toKey(base64: string) {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export default function PushToggle() {
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function check() {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (!cancelled) setState("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        if (!cancelled) setState("blocked");
        return;
      }

      try {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const sub = await registration?.pushManager.getSubscription();
        if (!cancelled) setState(sub ? "on" : "off");
      } catch {
        if (!cancelled) setState("off");
      }
    }

    void check();

    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    if (busy) return;

    if (!PUBLIC_KEY) {
      setError("Push isn't set up yet (missing key).");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let sub = await registration.pushManager.getSubscription();

      if (!sub) {
        sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: toKey(PUBLIC_KEY),
        });
      }

      const json = sub.toJSON();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || !json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("Couldn't read the subscription. Please try again.");
      }

      const { error: saveError } = await supabase.from("push_subscriptions").upsert(
        {
          user_id: user.id,
          endpoint: json.endpoint,
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
        { onConflict: "user_id,endpoint" }
      );

      if (saveError) throw new Error(saveError.message);

      setState("on");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const sub = await registration?.pushManager.getSubscription();

      if (sub) {
        await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }

      setState("off");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
      <h2 className="font-serif text-2xl">Notifications</h2>

      {state === "checking" && <p className="mt-3 text-sm">Checking...</p>}

      {state === "unsupported" && (
        <p className="mt-3 text-sm text-[#786956]">
          This browser can&apos;t receive notifications. On an iPhone, install the
          app to your home screen (Safari → Share → Add to Home Screen) and open
          it from there. This needs iOS 16.4 or newer.
        </p>
      )}

      {state === "blocked" && (
        <p className="mt-3 text-sm text-[#786956]">
          Notifications are blocked for this site. Allow them in your phone or
          browser settings, then come back.
        </p>
      )}

      {(state === "off" || state === "on") && (
        <>
          <p className="mt-3 text-sm text-[#786956]">
            Get a notification on this device when a friend messages you or
            recommends a book, and when a club owner starts a poll.
          </p>

          <button
            type="button"
            onClick={() => void (state === "on" ? disable() : enable())}
            disabled={busy}
            className={`mt-4 rounded-full px-5 py-3 text-sm disabled:opacity-50 ${
              state === "on"
                ? "border border-[#D8CCBA] hover:bg-[#EEE6D9]"
                : "bg-[#65795A] text-white hover:bg-[#536849]"
            }`}
          >
            {busy
              ? "Working..."
              : state === "on"
                ? "Turn notifications off"
                : "Turn notifications on"}
          </button>

          {state === "on" && (
            <p className="mt-2 text-xs text-[#65795A]">
              On for this device. Each device needs to be turned on separately.
            </p>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}