export function countGenres(genres: (string | null | undefined)[]) {
  const counts = new Map<string, { label: string; count: number }>();

  for (const value of genres) {
    const seen = new Set<string>();

    for (const part of (value ?? "").split(/[,;]/)) {
      const label = part.trim().replace(/\s+/g, " ");
      if (!label) continue;

      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const entry = counts.get(key);
      if (entry) entry.count++;
      else counts.set(key, { label, count: 1 });
    }
  }

  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label)
  );
}