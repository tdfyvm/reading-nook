import { authorize } from "@/lib/tmdbAuth";

type Hit = {
  id: number;
  name: string;
  profile_path?: string | null;
  known_for_department?: string;
  known_for?: { title?: string; name?: string }[];
};

export async function GET(request: Request) {
  const auth = await authorize(request);
  if (auth instanceof Response) return auth;

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 120);
  if (!q) return Response.json({ results: [] });

  const response = await fetch(
    `https://api.themoviedb.org/3/search/person?${new URLSearchParams({
      api_key: auth.key,
      query: q,
      include_adult: "false",
    })}`
  );

  if (!response.ok) {
    return Response.json({ error: "The film database didn't answer." }, { status: 502 });
  }

  const json: { results?: Hit[] } = await response.json();

  return Response.json({
    results: (json.results ?? []).slice(0, 10).map((p) => ({
      tmdb_id: p.id,
      name: p.name,
      profile_path: p.profile_path ?? null,
      department: p.known_for_department ?? null,
      known_for: (p.known_for ?? [])
        .map((k) => k.title ?? k.name ?? "")
        .filter(Boolean)
        .slice(0, 3),
    })),
  });
}