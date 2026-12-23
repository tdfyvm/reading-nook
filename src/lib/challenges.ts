export type Challenge = {
  id: string;
  title: string;
  description: string | null;
  genre: string |null;
  goal_type: "books" | "pages";
  goal_amount: number;
  my_goal_amount: number;
  start_date: string;
  end_date: string;
  is_public: boolean;
  is_owner: boolean;
  progress: number;
  participants: number;
  formats: string[] | null;
  genres_include: string[] | null;
  genres_exclude: string[] | null;
};

export function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function todayKey() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function unit(type: "books" | "pages", amount: number) {
  if (type === "pages") return amount === 1 ? "page" : "pages";
  return amount === 1 ? "book" : "books";
}

export function phase(start: string, end: string): "upcoming" | "active" | "ended" {
  const today = todayKey();
  if (today < start) return "upcoming";
  if (today > end) return "ended";
  return "active";
}

export const FORMAT_OPTIONS: { value: string; label: string }[] = [
  { value: "Physical copy", label: "Physical copy" },
  { value: "Ebook", label: "Ebook" },
  { value: "Audiobook", label: "Audiobook" },
  { value: "Library book", label: "Library book" },
  { value: "Immersive reading", label: "Immersive reading" },
  { value: "none", label: "No format set" },
];

export function formatsLabel(formats: string[] | null | undefined) {
  if (!formats || formats.length === 0) return "";
  return formats
    .map((value) => FORMAT_OPTIONS.find((option) => option.value === value)?.label ?? value)
    .join(", ");
}

export function genresLabel(list: string[] | null | undefined) {
  return (list ?? []).join(", ");
}