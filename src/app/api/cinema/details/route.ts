import { authorize } from "@/lib/tmdbAuth";

type Person = { name: string; job?: string };

export async function GET(request: Request) {
  const auth = await authorize(request);
  if (auth instanceof Response) return auth;

  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const id = Number(params.get("id"));

  if ((type !== "movie" && type !== "tv") || !Number.isInteger(id) || id <= 0) {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }

  const append = type === "movie" ? "credits" : "aggregate_credits";
  const response = await fetch(
    `https://api.themoviedb.org/3/${type}/${id}?${new URLSearchParams({
      api_key: auth.key,
      append_to_response: append,
    })}`
  );

  if (!response.ok) {
    return Response.json({ error: "The film database didn't answer." }, { status: 502 });
  }

  const d = await response.json();
  const cast: Person[] = (d.credits ?? d.aggregate_credits)?.cast ?? [];
  const crew: Person[] = d.credits?.crew ?? [];

  const director =
    type === "movie"
      ? crew.filter((p) => p.job === "Director").map((p) => p.name).slice(0, 3).join(", ")
      : ((d.created_by ?? []) as Person[]).map((p) => p.name).slice(0, 3).join(", ");

  const seasons = ((d.seasons ?? []) as { season_number: number; episode_count: number }[])
    .filter((s) => s.season_number > 0)
    .map((s) => s.episode_count);

  const date: string = d.release_date ?? d.first_air_date ?? "";

  return Response.json({
    title: d.title ?? d.name ?? null,
    year: date ? Number(date.slice(0, 4)) || null : null,
    poster_path: d.poster_path ?? null,
    overview: String(d.overview ?? "").slice(0, 3000),
    director: director || null,
    cast: cast.slice(0, 8).map((p) => p.name),
    runtime: type === "movie" ? (d.runtime ?? null) : ((d.episode_run_time ?? [])[0] ?? null),
    season_episodes: type === "tv" && seasons.length > 0 ? seasons : null,
    genres: ((d.genres ?? []) as { name: string }[]).map((g) => g.name).slice(0,6),
        vote:
      typeof d.vote_average === "number" && (d.vote_count ?? 0) >= 20
        ? Math.round(d.vote_average * 10) / 10
        : null,
  });
}