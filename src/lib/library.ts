export type Ownership = "owned" | "wishlist" | "yeeted";

export const OWNERSHIP_OPTIONS: { value: Ownership; label: string }[] = [
  { value: "owned", label: "I own it (physical copy)" },
  { value: "wishlist", label: "Want to buy" },
  { value: "yeeted", label: "Yeeted (gave away or sold)" },
];

// Change these to your own shops or country sites
const BOL_SEARCH = "https://www.bol.com/be/nl/s/?searchtext=";
const AMAZON_SEARCH = "https://www.amazon.nl/s?k=";

export const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function normalizeKey(value: string) {
  return value
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function formatMoney(value: number) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

export function todayKey() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function daysBetween(from: string, to: string) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000
  );
}

export function banStatus(
  start: string | null | undefined,
  end: string | null | undefined
): "none" | "upcoming" | "active" | "ended" {
  if (!start || !end) return "none";
  const today = todayKey();
  if (today < start) return "upcoming";
  if (today > end) return "ended";
  return "active";
}

export function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === "https:" && value.length <= 2000;
  } catch {
    return false;
  }
}

export function parseMoney(value: string): number | null | "invalid" {
  const text = value.trim().replace(",", ".");
  if (!text) return null;
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount < 0 || amount >= 100000) {
    return "invalid";
  }
  return Math.round(amount * 100) / 100;
}

function searchText(title: string, author: string) {
  const cleanTitle = title.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return author && author !== "Unknown author"
    ? `${cleanTitle} ${author}`
    : cleanTitle;
}

export function bolSearchUrl(title: string, author: string) {
  return BOL_SEARCH + encodeURIComponent(searchText(title, author));
}

export function amazonSearchUrl(title: string, author: string) {
  return AMAZON_SEARCH + encodeURIComponent(searchText(title, author));
}