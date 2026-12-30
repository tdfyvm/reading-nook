"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { loadFriends, type Friend } from "@/lib/friends";

export default function FilmClubFriends({ clubId, memberIds }: { clubId: string; memberIds: string[] }) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [invited, setInvited] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const result = await loadFriends();
    setFriends(result.friends);
    const { data } = await supabase.rpc("get_film_club_invited", { p_club: clubId });
    setInvited((data ?? []) as string[]);
  }, [clubId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function invite(friend: Friend) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");

    const { error: inviteError } = await supabase.rpc("invite_film_club_friend", {
      p_club: clubId,
      p_friend: friend.id,
    });

    setBusy(false);

    if (inviteError) return setError(inviteError.message);

    setMessage(`Invitation sent to ${friend.username}!`);
    await load();
  }

  const available = friends.filter((f) => !memberIds.includes(f.id));

  return (
    <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-5">
      <h2 className="font-serif text-xl">Invite your friends</h2>

      {available.length === 0 ? (
        <p className="mt-2 text-sm opacity-70">No friends available to invite right now.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {available.map((friend) => (
            <li key={friend.id} className="flex items-center justify-between rounded-xl bg-white/5 p-3">
              <span className="text-sm font-medium">{friend.username}</span>
              {invited.includes(friend.id) ? (
                <span className="text-xs opacity-70">Invited</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void invite(friend)}
                  disabled={busy}
                  className="rounded-full bg-[#E8B86A] px-4 py-1.5 text-sm text-[#2B2024] disabled:opacity-50"
                >
                  Invite
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
      {message && <p role="status" className="mt-2 text-sm text-green-300">{message}</p>}
    </section>
  );
}