import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "crypto";
import webpush from "web-push";

export const runtime = "nodejs";

type Hook = {
  type?: string;
  table?: string;
  record?: Record<string, unknown>;
};

type Note = { userIds: string[]; title: string; body: string; url: string; tag: string };

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: Request) {
  const secret = process.env.PUSH_WEBHOOK_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;

  if (!secret || !supabaseUrl || !serviceKey || !publicKey || !privateKey || !subject) {
    return Response.json({ error: "Push isn't configured." }, { status: 500 });
  }

  if (!same(request.headers.get("x-push-secret") ?? "", secret)) {
    return Response.json({ error: "Not allowed." }, { status: 401 });
  }

  let hook: Hook;
  try {
    hook = (await request.json()) as Hook;
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }

  if (hook.type !== "INSERT" || !hook.record) return Response.json({ ok: true });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  let note: Note | null = null;
  const r = hook.record;

  if (hook.table === "messages") {
    // Series messages are created already marked as seen: their boost card is the alert
    if (r.notified === true || r.read_at) return Response.json({ ok: true });

    const { data: sender } = await admin
      .from("profiles")
      .select("username")
      .eq("id", r.from_user as string)
      .maybeSingle();

    const name = (sender?.username as string | undefined) ?? "A friend";
    const payload = (r.payload ?? null) as { title?: string } | null;

    note = {
      userIds: [r.to_user as string],
      title: r.kind === "book" ? `${name} recommended a book` : name,
      body:
        r.kind === "book"
          ? (payload?.title ?? "Open your messages to see it.")
          : String(r.body ?? "Sent you a message").slice(0, 120),
      url: `/profile#chat-${r.from_user as string}`,
      tag: `chat-${r.from_user as string}`,
    };
  }

  if (hook.table === "club_polls") {
    const { data: club } = await admin
      .from("book_clubs")
      .select("name")
      .eq("id", r.club_id as string)
      .maybeSingle();

    const { data: members } = await admin
      .from("book_club_members")
      .select("user_id")
      .eq("club_id", r.club_id as string);

    note = {
      userIds: (members ?? [])
        .map((member) => member.user_id as string)
        .filter((id) => id !== (r.created_by as string)),
      title: `New poll in ${(club?.name as string | undefined) ?? "your book club"}`,
      body: String(r.question ?? "").slice(0, 120),
      url: `/book-clubs/${r.club_id as string}`,
      tag: `poll-${r.id as string}`,
    };
  }

  if (!note || note.userIds.length === 0) return Response.json({ ok: true });

  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", note.userIds);

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const message = JSON.stringify({
    title: note.title,
    body: note.body,
    url: note.url,
    tag: note.tag,
  });

  await Promise.all(
    (subs ?? []).map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint as string,
            keys: { p256dh: sub.p256dh as string, auth: sub.auth as string },
          },
          message,
          { TTL: 86400 }
        );
      } catch (problem) {
        const code = (problem as { statusCode?: number }).statusCode;

        // The device unsubscribed or the subscription expired
        if (code === 404 || code === 410) {
          await admin.from("push_subscriptions").delete().eq("id", sub.id as string);
        }
      }
    })
  );

  return Response.json({ ok: true, sent: subs?.length ?? 0 });
}