import { authorize } from "@/lib/tmdbAuth";

type Credit = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  character?: string;
  job?: string;
  overview?: string;
  genre_ids?: number[];
};

export async function GET(request: Request) {
  const auth = await authorize(request);
  if (auth instanceof Response) return auth;

  const params = new URL(request.url).searchParams;
  const id = Number(params.get("id"));
  const role = params.get("role");

  if (!Number.isInteger(id) || id <= 0 || (role !== "actor" && role !== "director")) {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }

  const response = await fetch(
    `https://api.themoviedb.org/3/person/${id}?${new URLSearchParams({
      api_key: auth.key,
      append_to_response: "combined_credits",
    })}`
  );

  if (!response.ok) {
    return Response.json({ error: "The film database didn't answer." }, { status: 502 });
  }

  const d = await response.json();
  const cast: Credit[] = d.combined_credits?.cast ?? [];
  const crew: Credit[] = d.combined_credits?.crew ?? [];
  const today = new Date().toISOString().slice(0, 10);

  const raw =
    role === "director"
      ? crew.filter((c) => c.job === "Director")
      : cast.filter(
          (c) =>
            !/\b(self|himself|herself|themselves)\b/i.test(c.character ?? "") &&
            !(c.genre_ids ?? []).some((g) => [10767, 10763, 10764].includes(g))
        );

  const seen = new Set<string>();
  const credits = raw
    .filter((c) => c.media_type === "movie" || c.media_type === "tv")
    .flatMap((c) => {
      const date = c.release_date ?? c.first_air_date ?? "";
      const key = `${c.media_type}-${c.id}`;
      if (!date || date > today || seen.has(key)) return [];
      seen.add(key);
      return [
        {
          media_type: c.media_type as "movie" | "tv",
          tmdb_id: c.id,
          title: c.title ?? c.name ?? "Untitled",
          year: Number(date.slice(0, 4)) || null,
          poster_path: c.poster_path ?? null,
          overview: (c.overview ?? "").slice(0, 500),
          role: c.character || null,
        },
      ];
    })
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
    .slice(0, 400);

  return Response.json({
    name: d.name,
    profile_path: d.profile_path ?? null,
    birthday: d.birthday ?? null,
    deathday: d.deathday ?? null,
    place_of_birth: d.place_of_birth ?? null,
    biography: String(d.biography ?? "").slice(0, 1500),
    credits,
  });
}