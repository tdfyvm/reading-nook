export type SeasonKey =
  | "christmas" | "newyear" | "winter" | "spring" | "easter"
  | "summer" | "school" | "autumn" | "halloween";

export type Theme = {
  label: string;
  title: string;
  tagline: string;
  bg: string;
  image: string;
  border: string;
  ink: string;
  accent: string;
  deco: [string, string, string, string];
};

// Days before Easter Sunday that the bunny theme starts (0 = on Easter Sunday)
const EASTER_LEAD_DAYS = 0;
// Days after Easter Sunday that the bunny theme lasts
const EASTER_LENGTH_DAYS = 14;

export const SEASON_KEYS: SeasonKey[] = [
  "christmas", "newyear", "winter", "spring", "easter",
  "summer", "school", "autumn", "halloween",
];

export const THEMES: Record<SeasonKey, Theme> = {
  christmas: {
    label: "Christmas", title: "Cozy Christmas TBR", tagline: "Books to unwrap by the fire",
    bg: "linear-gradient(135deg,#FDECEC 0%,#F3FAF1 100%)", border: "#C0504D",
    image: "/decorations/christmasstall.png",
    ink: "#4A2B2B", accent: "#B3402F", deco: ["🎄", "⛄", "🎁", "❄️"],
  },
  newyear: {
    label: "New year", title: "New year, new books", tagline: "A fresh stack for a fresh start",
    bg: "linear-gradient(135deg,#FFF7DB 0%,#E8E6FA 100%)", border: "#C9A64A",
    image: "/decorations/newyearbg.png",
    ink: "#3B3358", accent: "#8E6FC9", deco: ["🎆", "🥂", "✨", "🎉"],
  },
  winter: {
    label: "Winter", title: "Winter reading stack", tagline: "Blankets, tea and long evenings",
    bg: "linear-gradient(135deg,#EAF2FA 0%,#F8FBFF 100%)", border: "#9DB9D6",
    image: "/decorations/wintericonsbg.png",
    ink: "#33475B", accent: "#5C86B0", deco: ["❄️", "🧣", "☕", "🧤"],
  },
  spring: {
    label: "Spring", title: "Spring TBR", tagline: "Books for blossom season",
    bg: "linear-gradient(135deg,#F1F9E8 0%,#FDEFF3 100%)", border: "#A9CF8E",
    image: "/decorations/springbg.png",
    ink: "#3E5238", accent: "#6FA35A", deco: ["🌸", "🌷", "🐝", "🌱"],
  },
  easter: {
    label: "Easter bunny", title: "Easter bunny TBR", tagline: "Hop into a good book",
    bg: "linear-gradient(135deg,#FFF8D8 0%,#F3E8FB 100%)", border: "#C9B2E8",
    image: "/decorations/bunnycouple.png",
    ink: "#4B3B66", accent: "#A47CD6", deco: ["🐰", "🥚", "🌷", "🐣"],
  },
  summer: {
    label: "Summer", title: "Summer TBR", tagline: "Sun, sand and one more chapter",
    bg: "linear-gradient(135deg,#FFF3D6 0%,#E1F4FA 100%)", border: "#F0B95A",
    image: "/decorations/summerbg.jpg",
    ink: "#5A4320", accent: "#E8963A", deco: ["☀️", "🏖️", "🍉", "🕶️"],
  },
  school: {
    label: "Back to school", title: "Back to school TBR", tagline: "Required reading, but make it fun",
    bg: "linear-gradient(135deg,#FFF6D8 0%,#E7EDF8 100%)", border: "#8FA8D6",
    image: "/decorations/unicastle.png",
    ink: "#33415C", accent: "#4F6FB0", deco: ["🎒", "✏️", "📐", "🍎"],
  },
  autumn: {
    label: "Autumn", title: "Autumn TBR", tagline: "Falling leaves, rising stacks",
    bg: "linear-gradient(135deg,#FBE9D5 0%,#F5E3D0 100%)", border: "#D9A06B",
    image: "/decorations/autumnbgcute.jpg",
    ink: "#5A3A1E", accent: "#C2702F", deco: ["🍂", "🍁", "🌰", "🍄"],
  },
  halloween: {
    label: "Halloween", title: "Spooky TBR", tagline: "Read it if you dare",
    bg: "linear-gradient(135deg,#2B2233 0%,#4A2B4F 100%)", border: "#E8892A",
    image: "/decorations/witchybookcase.png",
    ink: "#F5E9FF", accent: "#F2A33A", deco: ["🎃", "🦇", "👻", "🕸️"],
  },
};

function ordinal(y: number, m: number, d: number) {
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

// Western (Gregorian) Easter Sunday
function easterSunday(year: number): [number, number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

/** dateKey looks like "2027-03-28" */
export function seasonFor(dateKey: string): SeasonKey {
  const [y, m, d] = dateKey.split("-").map(Number);
  const md = m * 100 + d;
  const t = ordinal(y, m, d);

  if (md >= 1201 && md <= 1228) return "christmas";
  if (md >= 1229 || md <= 102) return "newyear";

  const [em, ed] = easterSunday(y);
  const easter = ordinal(y, em, ed);
  if (t >= easter - EASTER_LEAD_DAYS && t <= easter + EASTER_LENGTH_DAYS) return "easter";

  if (md <= 321) return "winter";
  if (md <= 621) return "spring";
  if (md <= 914) return "summer";
  if (md <= 925) return "school";
  if (md <= 1020) return "autumn";
  if (md <= 1031) return "halloween";
  return "autumn"; // 1 to 30 November
}