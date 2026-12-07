"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import BookThumb from "@/components/BookThumb";
import { loadFriends, type Friend } from "@/lib/friends";
import { isHttpsUrl, normalizeKey } from "@/lib/library";

type Summary = {
  friend_id: string;
  last_at: string;
  unread: number;
  preview: string | null;
};

type Payload = {
  title?: string;
  name?: string;
  author?: string | null;
  genre?: string | null;
  cover_id?: number | null;
  cover_url?: string | null;
  rating?: number | null;
  total_books?: number | null;
  book_count?: number;
};

type Msg = {
  id: string;
  mine: boolean;
  kind: "text" | "book" | "series";
  body: string | null;
  payload: Payload | null;
  created_at: string;
};

function when(value: string) {
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function RecCard({ msg, who }: { msg: Msg; who: string }) {
  const p = msg.payload ?? {};
  const isSeries = msg.kind === "series";
  const title = (isSeries ? p.name : p.title) ?? "Untitled";
  const src =
    p.cover_url && isHttpsUrl(p.cover_url)
      ? p.cover_url
      : p.cover_id
        ? `https://covers.openlibrary.org/b/id/${p.cover_id}-M.jpg`
        : null;

  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function addBook() {
    if (busy) return;
    setBusy(true);
    setNote("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setBusy(false);
      setNote("Please log in again.");
      return;
    }

    const { data: mine } = await supabase
      .from("books")
      .select("title")
      .eq("owner_id", user.id);

    const key = normalizeKey(title);

    if ((mine ?? []).some((book) => normalizeKey(book.title as string) === key)) {
      setBusy(false);
      setNote("You already have this book.");
      return;
    }

    const { error } = await supabase.from("books").insert({
      owner_id: user.id,
      title: title.slice(0, 300),
      author: (p.author || "Unknown author").slice(0, 300),
      status: "Want to read",
      rating: 0,
      cover_id: p.cover_id ?? null,
      genre: p.genre ? p.genre.slice(0, 200) : null,
    });

    setBusy(false);
    setNote(error ? error.message : "Added to your want-to-read shelf.");
  }

  const rating =
    p.rating && p.rating > 0
      ? `★ ${p.rating} / 5 · ${who} rating${isSeries ? " (average)" : ""}`
      : `${who} hasn't rated it`;

  return (
    <div className="flex gap-3 rounded-xl border border-[#E4D9C8] bg-white p-3 text-[#453B32]">
      <BookThumb title={title} src={src} className="h-28 w-20 shrink-0 rounded shadow" />

      <div className="min-w-0 flex-1">
        <p className="text-[10px] uppercase tracking-wider text-[#9B866A]">
          {isSeries ? "Series recommendation" : "Book recommendation"}
        </p>
        <p className="font-serif text-lg leading-snug">{title}</p>
        {p.author && <p className="text-sm text-[#75634D]">{p.author}</p>}
        {!isSeries && p.genre && (
          <p className="mt-1 text-xs text-[#8C7D6A]">{p.genre}</p>
        )}
        {isSeries && (
          <p className="mt-1 text-xs text-[#8C7D6A]">
            {p.total_books ? `${p.total_books} books` : `${p.book_count ?? 0} books`}
          </p>
        )}
        <p className="mt-1 text-xs text-[#AA8650]">{rating}</p>

        {!msg.mine && !isSeries && (
          <button
            type="button"
            onClick={() => void addBook()}
            disabled={busy}
            className="mt-2 rounded-full bg-[#65795A] px-3 py-1 text-xs text-white hover:bg-[#536849] disabled:opacity-50"
          >
            Add to my want-to-read
          </button>
        )}
        {!msg.mine && isSeries && (
          <a href="/series" className="mt-2 inline-block text-xs underline">
            Open on my Series page
          </a>
        )}
        {note && <p className="mt-1 text-xs text-[#65795A]">{note}</p>}
      </div>
    </div>
  );
}

export default function Messages() {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [thread, setThread] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const selectedRef = useRef<string | null>(null);
  const friendsRef = useRef<Friend[]>([]);
  const wantedRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const refreshSummary = useCallback(async () => {
    const { data } = await supabase.rpc("get_message_summary");
    setSummaries((data ?? []) as Summary[]);
  }, []);

  const openThread = useCallback(
    async (friendId: string) => {
      setSelected(friendId);
      selectedRef.current = friendId;

      const { data, error: threadError } = await supabase.rpc("get_thread", {
        p_friend_id: friendId,
      });

      if (threadError) {
        setError(threadError.message);
        return;
      }

      setError("");
      setThread((data ?? []) as Msg[]);
      await refreshSummary();
    },
    [refreshSummary]
  );

  function readHash() {
    const match = window.location.hash.match(/^#chat-([0-9a-f-]{36})$/i);
    wantedRef.current = match ? match[1] : null;
  }

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const result = await loadFriends();
      if (cancelled) return;

      setFriends(result.friends);
      friendsRef.current = result.friends;
      await refreshSummary();

      readHash();
      const wanted = wantedRef.current;

      if (wanted && result.friends.some((friend) => friend.id === wanted)) {
        wantedRef.current = null;
        await openThread(wanted);
        document
          .getElementById("messages")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }

      setLoaded(true);
    }

    void init();

    function onHash() {
      readHash();
      const wanted = wantedRef.current;
      if (wanted && friendsRef.current.some((friend) => friend.id === wanted)) {
        wantedRef.current = null;
        void openThread(wanted);
      }
    }

    window.addEventListener("hashchange", onHash);

    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void refreshSummary();
      if (selectedRef.current) void openThread(selectedRef.current);
    }, 20000);

    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", onHash);
      window.clearInterval(timer);
    };
  }, [openThread, refreshSummary]);

  useEffect(() => {
    const element = listRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [thread]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const text = draft.trim();
    if (!text || !selected || busy) return;

    setBusy(true);
    setError("");

    const { error: sendError } = await supabase.rpc("send_message", {
      p_to: selected,
      p_body: text,
    });

    setBusy(false);

    if (sendError) {
      setError(sendError.message);
      return;
    }

    setDraft("");
    await openThread(selected);
  }

  const summaryOf = (id: string) => summaries.find((item) => item.friend_id === id);

  const ordered = [...friends].sort((a, b) => {
    const sa = summaryOf(a.id)?.last_at ?? "";
    const sb = summaryOf(b.id)?.last_at ?? "";
    if (sa !== sb) return sb.localeCompare(sa);
    return a.username.localeCompare(b.username);
  });

  const current = friends.find((friend) => friend.id === selected) ?? null;
  const totalUnread = summaries.reduce((sum, item) => sum + Number(item.unread), 0);

  return (
    <section
      id="messages"
      className="scroll-mt-6 rounded-2xl border border-[#E5D8C5] bg-white/80 p-6"
    >
      <h2 className="font-serif text-2xl">
        Messages
        {totalUnread > 0 && (
          <span className="ml-2 rounded-full bg-[#B46D51] px-2 py-0.5 text-xs text-white">
            {totalUnread} new
          </span>
        )}
      </h2>

      {!loaded ? (
        <p className="mt-3 text-sm">Loading...</p>
      ) : friends.length === 0 ? (
        <p className="mt-3 text-sm italic text-[#786956]">
          Add friends to start messaging them.
        </p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-[13rem_1fr]">
          <ul className="space-y-1">
            {ordered.map((friend) => {
              const info = summaryOf(friend.id);
              const unread = Number(info?.unread ?? 0);

              return (
                <li key={friend.id}>
                  <button
                    type="button"
                    onClick={() => void openThread(friend.id)}
                    className={`w-full rounded-xl px-3 py-2 text-left text-sm transition ${
                      selected === friend.id
                        ? "bg-[#E3D8C5]"
                        : "hover:bg-[#F0E8DB]"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium">{friend.username}</span>
                      {unread > 0 && (
                        <span className="rounded-full bg-[#B46D51] px-2 py-0.5 text-[10px] text-white">
                          {unread}
                        </span>
                      )}
                    </span>
                    {info?.preview && (
                      <span className="block truncate text-xs text-[#8C7D6A]">
                        {info.preview}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="min-w-0">
            {!current ? (
              <p className="text-sm italic text-[#786956]">
                Choose a friend to open the conversation.
              </p>
            ) : (
              <>
                <p className="mb-2 text-sm font-medium">{current.username}</p>

                <div
                  ref={listRef}
                  className="max-h-96 space-y-3 overflow-y-auto rounded-xl bg-[#FAF5ED] p-3"
                >
                  {thread.length === 0 && (
                    <p className="text-sm italic text-[#8C7D6A]">
                      No messages yet. Say hello!
                    </p>
                  )}

                  {thread.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.mine ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] space-y-2 rounded-2xl p-3 text-sm ${
                          msg.mine
                            ? "bg-[#DCE6D2]"
                            : "border border-[#E4D9C8] bg-white"
                        }`}
                      >
                        {msg.kind !== "text" && (
                          <RecCard
                            msg={msg}
                            who={msg.mine ? "Your" : `${current.username}'s`}
                          />
                        )}
                        {msg.body && (
                          <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                        )}
                        <p className="text-[10px] text-[#8C7D6A]">{when(msg.created_at)}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={send} className="mt-3 space-y-2">
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={1000}
                    rows={2}
                    placeholder={`Message ${current.username}...`}
                    className="w-full rounded-xl border border-[#DCCFBD] bg-white p-3 text-sm outline-none focus:border-[#8B6F47]"
                  />
                  <div className="flex items-center justify-between">
                    <button
                      type="submit"
                      disabled={busy || !draft.trim()}
                      className="rounded-full bg-[#65795A] px-5 py-2 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
                    >
                      Send
                    </button>
                    <span className="text-xs text-[#8C7D6A]">{draft.length}/1000</span>
                  </div>
                </form>
              </>
            )}

            {error && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}