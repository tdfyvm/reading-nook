export type Palette = "pastel" | "sunset" | "ocean" | "forest" | "candy";

export const PALETTES: Record<Palette, string[]> = {
  pastel: ["#F7C6C7", "#FBE0B5", "#FFF1B8", "#CDE8C6", "#BFE3E8", "#CFCBF0", "#EBCBEF", "#F9D1E3"],
  sunset: ["#F9A26C", "#F76C6C", "#FFD166", "#EF476F", "#FF9E7A", "#FFB86B"],
  ocean: ["#9AD0EC", "#5FA8D3", "#B8E0F6", "#6FB1C8", "#A3D5D3", "#7FB7E6"],
  forest: ["#A8C686", "#7BA05B", "#C9D8A5", "#88B09A", "#B5C99A", "#6F9C6E"],
  candy: ["#FFB3D1", "#C3B1FF", "#A8E6CF", "#FFE29A", "#FFAAA5", "#B5EAEA"],
};

export const PALETTE_NAMES: Palette[] = ["pastel", "sunset", "ocean", "forest", "candy"];