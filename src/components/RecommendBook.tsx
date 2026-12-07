"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { loadFriends, type Friend } from "@/lib/friends";

export default function RecommendBook({ bookId }: { bookId: string }) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [friendId, setFriendId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const result = await loadFriends();
      if (cancelled) return;
      setFriends(result.friends);
      setLoaded(true);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  async function send() {
    if (!friendId || busy) return;

    const friend = friends.find((item) => item.id === friendId);

    setBusy(true);
    setError("");
    setMessage("");

    const { error: sendError } = await supabase.rpc("recommend_book", {
      p_book_id: bookId,
      p_friend_id: friendId,
      p_note: note.trim() || null,
    });

    setBusy(false);

    if (sendError) {
      setError(sendError.message);
      return;
    }

    setMessage(
      `Sent to ${friend?.username ?? "your friend"}. They'll see a pop-up next time they open the homepage.`
    );
    setNote("");
    setFriendId("");
  }

  if (!loaded) return null;

  return (
    <section className="mt-8 rounded-2xl border border-[#E5D8C5] bg-[#fffdf8] p-6">
      <h2 className="font-serif text-xl">Recommend to a friend</h2>

      {friends.length === 0 ? (
        <p className="mt-2 text-sm italic text-[#806b55]">
          Add friends on the Friends page to recommend books to them.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          <select
            value={friendId}
            onChange={(event) => setFriendId(event.target.value)}
            className="w-full rounded-lg border border-[#d9cbb8] bg-white p-3 text-sm"
          >
            <option value="">Choose a friend...</option>
            {friends.map((friend) => (
              <option key={friend.id} value={friend.id}>
                {friend.username}
              </option>
            ))}
          </select>

          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Why will they love it? (optional)"
            className="w-full rounded-lg border border-[#d9cbb8] bg-white p-3 text-sm"
          />

          <button
            type="button"
            onClick={() => void send()}
            disabled={busy || !friendId}
            className="rounded-full bg-[#725640] px-5 py-2 text-sm text-white hover:bg-[#5b4432] disabled:opacity-50"
          >
            {busy ? "Sending..." : "Send recommendation"}
          </button>

          <p className="text-xs text-[#806b55]">
            They see the cover, title, author, genre and your rating. Never
            your notes.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-green-800">
          {message}
        </p>
      )}
    </section>
  );
}