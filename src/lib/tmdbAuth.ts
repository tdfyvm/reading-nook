import { createClient } from "@supabase/supabase-js";

/** Returns the TMDB key for logged-in users, or a ready-made error response. */
export async function authorize(request: Request): Promise<{ key: string } | Response> {
  const key = process.env.TMDB_API_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!key || !url || !anon) {
    return Response.json({ error: "The film database isn't set up yet." }, { status: 500 });
  }

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Please log in." }, { status: 401 });

  const supa = createClient(url, anon);
  const {
    data: { user },
  } = await supa.auth.getUser(token);

  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });

  return { key };
}