import { authorize } from "@/lib/tmdbAuth";

type Hit = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
};

export async function GET(request: Request) {
  const auth = await authorize(request);
  if (auth instanceof Response) return auth;

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 120);
  if (!q) return Response.json({ results: [] });

  const response = await fetch(
    `https://api.themoviedb.org/3/search/multi?${new URLSearchParams({
      api_key: auth.key,
      query: q,
      include_adult: "false",
    })}`
  );

  if (!response.ok) {
    return Response.json({ error: "The film database didn't answer." }, { status: 502 });
  }

  const json: { results?: Hit[] } = await response.json();

  const results = (json.results ?? [])
    .filter((hit) => hit.media_type === "movie" || hit.media_type === "tv")
    .slice(0, 10)
    .map((hit) => {
      const date = hit.release_date ?? hit.first_air_date ?? "";
      return {
        tmdb_id: hit.id,
        media_type: hit.media_type as "movie" | "tv",
        title: hit.title ?? hit.name ?? "Untitled",
        year: date ? Number(date.slice(0, 4)) || null : null,
        poster_path: hit.poster_path ?? null,
        overview: (hit.overview ?? "").slice(0, 2000),
      };
    });

  return Response.json({ results });
}