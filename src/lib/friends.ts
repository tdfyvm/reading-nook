import { supabase } from "@/lib/supabase";

export type Friend = { id: string; username: string };

export async function loadFriends(): Promise<{
  userId: string | null;
  friends: Friend[];
}> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { userId: null, friends: [] };

  const { data: rows } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id")
    .eq("status", "accepted")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

  const ids = (rows ?? []).map((row) =>
    row.requester_id === user.id ? row.addressee_id : row.requester_id
  ) as string[];

  if (ids.length === 0) return { userId: user.id, friends: [] };

  const { data: people } = await supabase
    .from("profiles")
    .select("id, username")
    .in("id", ids)
    .order("username", { ascending: true });

  return { userId: user.id, friends: (people ?? []) as Friend[] };
}