import type { MaterialCategory, MaterialSpec, TexturePatternType } from "@/types/cad";

export interface MaterialPreset {
  id: string;
  name: string;
  category: MaterialCategory;
  color: string;
  roughness: number;
  metalness: number;
  opacity: number;
  textureType: TexturePatternType;
}

export const MATERIAL_PRESETS: MaterialPreset[] = [
  // Wall Paints
  {
    id: "paint-alabaster",
    name: "Warm Alabaster Paint",
    category: "paint",
    color: "#f1efe9",
    roughness: 0.85,
    metalness: 0.0,
    opacity: 1,
    textureType: "solid",
  },
  {
    id: "paint-sage",
    name: "Sage Green Paint",
    category: "paint",
    color: "#84a59d",
    roughness: 0.82,
    metalness: 0.0,
    opacity: 1,
    textureType: "solid",
  },
  {
    id: "paint-slate",
    name: "Architectural Slate Paint",
    category: "paint",
    color: "#475569",
    roughness: 0.8,
    metalness: 0.02,
    opacity: 1,
    textureType: "solid",
  },
  {
    id: "paint-terracotta",
    name: "Terracotta Accent Paint",
    category: "paint",
    color: "#c26d53",
    roughness: 0.85,
    metalness: 0.0,
    opacity: 1,
    textureType: "solid",
  },
  // Wallpaper
  {
    id: "wallpaper-linen",
    name: "Linen Stripe Wallpaper",
    category: "wallpaper",
    color: "#dfd9ce",
    roughness: 0.9,
    metalness: 0.0,
    opacity: 1,
    textureType: "wallpaper",
  },
  {
    id: "wallpaper-nordic",
    name: "Nordic Geometric Wallpaper",
    category: "wallpaper",
    color: "#7e95a3",
    roughness: 0.88,
    metalness: 0.0,
    opacity: 1,
    textureType: "wallpaper",
  },
  // Wood
  {
    id: "wood-oak",
    name: "Natural White Oak",
    category: "wood",
    color: "#b88a58",
    roughness: 0.62,
    metalness: 0.0,
    opacity: 1,
    textureType: "wood",
  },
  {
    id: "wood-walnut",
    name: "Dark American Walnut",
    category: "wood",
    color: "#5c3d28",
    roughness: 0.55,
    metalness: 0.0,
    opacity: 1,
    textureType: "wood",
  },
  {
    id: "wood-teak",
    name: "Golden Teak",
    category: "wood",
    color: "#9a6332",
    roughness: 0.58,
    metalness: 0.0,
    opacity: 1,
    textureType: "wood",
  },
  // Floor Tiles
  {
    id: "tile-porcelain",
    name: "Porcelain Matte Tile",
    category: "tile",
    color: "#cbd5e1",
    roughness: 0.42,
    metalness: 0.04,
    opacity: 1,
    textureType: "tile",
  },
  {
    id: "tile-charcoal",
    name: "Charcoal Ceramic Tile",
    category: "tile",
    color: "#334155",
    roughness: 0.45,
    metalness: 0.05,
    opacity: 1,
    textureType: "tile",
  },
  // Marble & Granite
  {
    id: "marble-carrara",
    name: "Carrara White Marble",
    category: "marble",
    color: "#eceef0",
    roughness: 0.18,
    metalness: 0.04,
    opacity: 1,
    textureType: "marble",
  },
  {
    id: "granite-black",
    name: "Black Galaxy Granite",
    category: "granite",
    color: "#272a30",
    roughness: 0.22,
    metalness: 0.08,
    opacity: 1,
    textureType: "granite",
  },
  // Concrete & Brick
  {
    id: "concrete-polished",
    name: "Polished Concrete",
    category: "concrete",
    color: "#8f99a6",
    roughness: 0.65,
    metalness: 0.03,
    opacity: 1,
    textureType: "concrete",
  },
  {
    id: "brick-red",
    name: "Classic Red Brick",
    category: "paint",
    color: "#a84c3f",
    roughness: 0.88,
    metalness: 0.0,
    opacity: 1,
    textureType: "brick",
  },
  // Glass & Metal
  {
    id: "glass-clear",
    name: "Architectural Clear Glass",
    category: "glass",
    color: "#7dd3fc",
    roughness: 0.08,
    metalness: 0.15,
    opacity: 0.38,
    textureType: "solid",
  },
  {
    id: "metal-brushed-steel",
    name: "Brushed Stainless Steel",
    category: "metal",
    color: "#94a3b8",
    roughness: 0.28,
    metalness: 0.85,
    opacity: 1,
    textureType: "metal",
  },
  {
    id: "metal-matte-black",
    name: "Anodized Matte Black",
    category: "metal",
    color: "#1e293b",
    roughness: 0.35,
    metalness: 0.78,
    opacity: 1,
    textureType: "metal",
  },
  // Roof & Exterior
  {
    id: "roof-shingle",
    name: "Charcoal Asphalt Shingle",
    category: "roof",
    color: "#434c59",
    roughness: 0.88,
    metalness: 0.04,
    opacity: 1,
    textureType: "shingle",
  },
  {
    id: "roof-terracotta",
    name: "Mediterranean Clay Tile",
    category: "roof",
    color: "#b4533c",
    roughness: 0.72,
    metalness: 0.02,
    opacity: 1,
    textureType: "tile",
  },
  {
    id: "exterior-lawn",
    name: "Garden Turf Grass",
    category: "foliage",
    color: "#3f7d47",
    roughness: 0.95,
    metalness: 0.0,
    opacity: 1,
    textureType: "grass",
  },
];

export function presetToMaterialSpec(preset: MaterialPreset): MaterialSpec {
  return {
    presetId: preset.id,
    category: preset.category,
    color: preset.color,
    roughness: preset.roughness,
    metalness: preset.metalness,
    opacity: preset.opacity,
    textureType: preset.textureType,
  };
}

export function createMaterialSpecById(id: string): MaterialSpec | undefined {
  const found = MATERIAL_PRESETS.find((p) => p.id === id);
  return found ? presetToMaterialSpec(found) : undefined;
}
