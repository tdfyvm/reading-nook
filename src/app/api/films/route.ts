import { createClient } from "@supabase/supabase-js";

type TmdbMovie = {
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
  overview?: string;
  popularity?: number;
};

export async function GET(request: Request) {
  const key = process.env.TMDB_API_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!key || !supabaseUrl || !anon) {
    return Response.json({ error: "The film search isn't set up yet." }, { status: 500 });
  }

  // Only logged-in users may use the search
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Please log in." }, { status: 401 });

  const supa = createClient(supabaseUrl, anon);
  const {
    data: { user },
  } = await supa.auth.getUser(token);

  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 120);
  if (!q) return Response.json({ results: [] });

  const search = await fetch(
    `https://api.themoviedb.org/3/search/movie?${new URLSearchParams({
      api_key: key,
      query: q,
      include_adult: "false",
    })}`
  );

  if (!search.ok) {
    return Response.json({ error: "The film database didn't answer." }, { status: 502 });
  }

  const json: { results?: TmdbMovie[] } = await search.json();
  const top = (json.results ?? []).slice(0, 6);

  // Films tagged as based on a book come first
  const results = await Promise.all(
    top.map(async (movie) => {
      let basedOnBook = false;

      try {
        const response = await fetch(
          `https://api.themoviedb.org/3/movie/${movie.id}/keywords?api_key=${key}`
        );
        if (response.ok) {
          const data: { keywords?: { name: string }[] } = await response.json();
          basedOnBook = (data.keywords ?? []).some((k) =>
            /based on .*(novel|book)/i.test(k.name)
          );
        }
      } catch {
        // Keywords are optional
      }

      return {
        tmdb_id: movie.id,
        title: movie.title,
        year: movie.release_date ? Number(movie.release_date.slice(0, 4)) || null : null,
        poster_path: movie.poster_path ?? null,
        overview: (movie.overview ?? "").slice(0, 1500),
        based_on_book: basedOnBook,
      };
    })
  );

  results.sort((a, b) => Number(b.based_on_book) - Number(a.based_on_book));

  return Response.json({ results });
}