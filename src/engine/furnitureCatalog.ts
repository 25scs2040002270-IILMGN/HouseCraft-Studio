import type { FurnitureCategory, FurnitureMountType } from "@/types/cad";

export interface FurnitureCatalogItem {
  id: string;
  name: string;
  category: FurnitureCategory;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  mountType: FurnitureMountType;
  defaultColor: string;
  accentColor: string;
  shapeKind:
    | "sofa"
    | "l-sofa"
    | "chair"
    | "coffee-table"
    | "tv-unit"
    | "shelf"
    | "cabinet"
    | "bed-single"
    | "bed-double"
    | "bed-king"
    | "wardrobe"
    | "bedside"
    | "dressing-table"
    | "desk"
    | "kitchen-cabinet"
    | "counter"
    | "sink"
    | "fridge"
    | "oven"
    | "cooktop"
    | "toilet"
    | "washbasin"
    | "shower"
    | "bathtub"
    | "mirror"
    | "dining-table"
    | "plant"
    | "lamp"
    | "fan"
    | "curtain"
    | "decor"
    | "painting"
    | "washer"
    | "gate"
    | "carport"
    | "lawn"
    | "tree";
}

export const FURNITURE_CATEGORY_LABELS: Record<
  FurnitureCategory | "all",
  string
> = {
  all: "All Categories",
  living: "Living Room",
  bedroom: "Bedroom",
  kitchen: "Kitchen",
  bathroom: "Bathroom",
  dining: "Dining",
  lighting: "Lighting & Fans",
  decor: "Decor & Appliances",
  exterior: "Exterior & Yard",
};

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  // Living Room
  {
    id: "living-sofa-3",
    name: "3-Seater Sofa",
    category: "living",
    widthMm: 2100,
    depthMm: 900,
    heightMm: 820,
    mountType: "floor",
    defaultColor: "#475569",
    accentColor: "#94a3b8",
    shapeKind: "sofa",
  },
  {
    id: "living-sofa-l",
    name: "L-Sectional Sofa",
    category: "living",
    widthMm: 2600,
    depthMm: 1700,
    heightMm: 820,
    mountType: "floor",
    defaultColor: "#334155",
    accentColor: "#cbd5e1",
    shapeKind: "l-sofa",
  },
  {
    id: "living-armchair",
    name: "Lounge Armchair",
    category: "living",
    widthMm: 850,
    depthMm: 820,
    heightMm: 800,
    mountType: "floor",
    defaultColor: "#7c5841",
    accentColor: "#a8795b",
    shapeKind: "chair",
  },
  {
    id: "living-coffee-table",
    name: "Coffee Table",
    category: "living",
    widthMm: 1200,
    depthMm: 650,
    heightMm: 420,
    mountType: "floor",
    defaultColor: "#8b5e3c",
    accentColor: "#334155",
    shapeKind: "coffee-table",
  },
  {
    id: "living-tv-unit",
    name: "TV Console & Screen",
    category: "living",
    widthMm: 1800,
    depthMm: 450,
    heightMm: 1350,
    mountType: "floor",
    defaultColor: "#5c4033",
    accentColor: "#0f172a",
    shapeKind: "tv-unit",
  },
  {
    id: "living-bookshelf",
    name: "Bookshelf Unit",
    category: "living",
    widthMm: 1000,
    depthMm: 360,
    heightMm: 1950,
    mountType: "floor",
    defaultColor: "#78533a",
    accentColor: "#cbd5e1",
    shapeKind: "shelf",
  },
  {
    id: "living-cabinet",
    name: "Display Cabinet",
    category: "living",
    widthMm: 1200,
    depthMm: 450,
    heightMm: 1100,
    mountType: "floor",
    defaultColor: "#64748b",
    accentColor: "#e2e8f0",
    shapeKind: "cabinet",
  },

  // Bedroom
  {
    id: "bed-single",
    name: "Single Bed",
    category: "bedroom",
    widthMm: 1000,
    depthMm: 2000,
    heightMm: 950,
    mountType: "floor",
    defaultColor: "#cbd5e1",
    accentColor: "#5c4033",
    shapeKind: "bed-single",
  },
  {
    id: "bed-double",
    name: "Double / Queen Bed",
    category: "bedroom",
    widthMm: 1600,
    depthMm: 2050,
    heightMm: 1050,
    mountType: "floor",
    defaultColor: "#e2e8f0",
    accentColor: "#475569",
    shapeKind: "bed-double",
  },
  {
    id: "bed-king",
    name: "King-Size Bed",
    category: "bedroom",
    widthMm: 1950,
    depthMm: 2100,
    heightMm: 1100,
    mountType: "floor",
    defaultColor: "#f1f5f9",
    accentColor: "#334155",
    shapeKind: "bed-king",
  },
  {
    id: "bed-wardrobe",
    name: "Wardrobe Closet",
    category: "bedroom",
    widthMm: 1800,
    depthMm: 620,
    heightMm: 2200,
    mountType: "floor",
    defaultColor: "#8b6343",
    accentColor: "#cbd5e1",
    shapeKind: "wardrobe",
  },
  {
    id: "bed-nightstand",
    name: "Bedside Table",
    category: "bedroom",
    widthMm: 500,
    depthMm: 450,
    heightMm: 550,
    mountType: "floor",
    defaultColor: "#78533a",
    accentColor: "#e2e8f0",
    shapeKind: "bedside",
  },
  {
    id: "bed-dressing",
    name: "Dressing Table",
    category: "bedroom",
    widthMm: 1100,
    depthMm: 480,
    heightMm: 1450,
    mountType: "floor",
    defaultColor: "#d6ccc2",
    accentColor: "#93c5fd",
    shapeKind: "dressing-table",
  },
  {
    id: "bed-study-desk",
    name: "Study Table & Chair",
    category: "bedroom",
    widthMm: 1400,
    depthMm: 700,
    heightMm: 760,
    mountType: "floor",
    defaultColor: "#9a6b48",
    accentColor: "#334155",
    shapeKind: "desk",
  },

  // Kitchen
  {
    id: "kit-modular-cabinet",
    name: "Modular Cabinet",
    category: "kitchen",
    widthMm: 900,
    depthMm: 600,
    heightMm: 880,
    mountType: "floor",
    defaultColor: "#cbd5e1",
    accentColor: "#475569",
    shapeKind: "kitchen-cabinet",
  },
  {
    id: "kit-counter",
    name: "Kitchen Counter Island",
    category: "kitchen",
    widthMm: 2200,
    depthMm: 900,
    heightMm: 900,
    mountType: "floor",
    defaultColor: "#e2e8f0",
    accentColor: "#334155",
    shapeKind: "counter",
  },
  {
    id: "kit-sink",
    name: "Kitchen Sink Unit",
    category: "kitchen",
    widthMm: 900,
    depthMm: 600,
    heightMm: 900,
    mountType: "floor",
    defaultColor: "#94a3b8",
    accentColor: "#e2e8f0",
    shapeKind: "sink",
  },
  {
    id: "kit-fridge",
    name: "Double-Door Refrigerator",
    category: "kitchen",
    widthMm: 900,
    depthMm: 740,
    heightMm: 1850,
    mountType: "floor",
    defaultColor: "#94a3b8",
    accentColor: "#475569",
    shapeKind: "fridge",
  },
  {
    id: "kit-oven",
    name: "Built-In Oven Tower",
    category: "kitchen",
    widthMm: 650,
    depthMm: 600,
    heightMm: 1500,
    mountType: "floor",
    defaultColor: "#334155",
    accentColor: "#0f172a",
    shapeKind: "oven",
  },
  {
    id: "kit-cooktop",
    name: "4-Burner Cooktop",
    category: "kitchen",
    widthMm: 800,
    depthMm: 600,
    heightMm: 880,
    mountType: "floor",
    defaultColor: "#1e293b",
    accentColor: "#e2e8f0",
    shapeKind: "cooktop",
  },
  {
    id: "kit-pantry",
    name: "Kitchen Storage Pantry",
    category: "kitchen",
    widthMm: 900,
    depthMm: 600,
    heightMm: 2100,
    mountType: "floor",
    defaultColor: "#64748b",
    accentColor: "#cbd5e1",
    shapeKind: "cabinet",
  },

  // Bathroom
  {
    id: "bath-toilet",
    name: "Toilet (WC)",
    category: "bathroom",
    widthMm: 420,
    depthMm: 680,
    heightMm: 780,
    mountType: "floor",
    defaultColor: "#f8fafc",
    accentColor: "#cbd5e1",
    shapeKind: "toilet",
  },
  {
    id: "bath-washbasin",
    name: "Washbasin Vanity",
    category: "bathroom",
    widthMm: 850,
    depthMm: 500,
    heightMm: 850,
    mountType: "floor",
    defaultColor: "#f1f5f9",
    accentColor: "#94a3b8",
    shapeKind: "washbasin",
  },
  {
    id: "bath-shower",
    name: "Glass Shower Enclosure",
    category: "bathroom",
    widthMm: 1000,
    depthMm: 1000,
    heightMm: 2100,
    mountType: "floor",
    defaultColor: "#7dd3fc",
    accentColor: "#cbd5e1",
    shapeKind: "shower",
  },
  {
    id: "bath-tub",
    name: "Freestanding Bathtub",
    category: "bathroom",
    widthMm: 1700,
    depthMm: 800,
    heightMm: 580,
    mountType: "floor",
    defaultColor: "#f8fafc",
    accentColor: "#94a3b8",
    shapeKind: "bathtub",
  },
  {
    id: "bath-mirror",
    name: "Wall Vanity Mirror",
    category: "bathroom",
    widthMm: 900,
    depthMm: 50,
    heightMm: 800,
    mountType: "wall",
    defaultColor: "#bae6fd",
    accentColor: "#475569",
    shapeKind: "mirror",
  },
  {
    id: "bath-cabinet",
    name: "Bathroom Linen Cabinet",
    category: "bathroom",
    widthMm: 600,
    depthMm: 400,
    heightMm: 1650,
    mountType: "floor",
    defaultColor: "#e2e8f0",
    accentColor: "#94a3b8",
    shapeKind: "cabinet",
  },

  // Dining
  {
    id: "dining-table-6",
    name: "6-Seater Dining Table",
    category: "dining",
    widthMm: 1900,
    depthMm: 1050,
    heightMm: 760,
    mountType: "floor",
    defaultColor: "#8b5e3c",
    accentColor: "#475569",
    shapeKind: "dining-table",
  },
  {
    id: "dining-chair",
    name: "Dining Chair",
    category: "dining",
    widthMm: 480,
    depthMm: 500,
    heightMm: 880,
    mountType: "floor",
    defaultColor: "#78533a",
    accentColor: "#cbd5e1",
    shapeKind: "chair",
  },
  {
    id: "dining-sideboard",
    name: "Dining Sideboard",
    category: "dining",
    widthMm: 1600,
    depthMm: 460,
    heightMm: 850,
    mountType: "floor",
    defaultColor: "#6c4b34",
    accentColor: "#94a3b8",
    shapeKind: "cabinet",
  },

  // Lighting & Fans
  {
    id: "light-floor-lamp",
    name: "Standing Floor Lamp",
    category: "lighting",
    widthMm: 420,
    depthMm: 420,
    heightMm: 1680,
    mountType: "floor",
    defaultColor: "#fde68a",
    accentColor: "#334155",
    shapeKind: "lamp",
  },
  {
    id: "light-ceiling-fan",
    name: "Ceiling Fan w/ Light",
    category: "lighting",
    widthMm: 1200,
    depthMm: 1200,
    heightMm: 380,
    mountType: "ceiling",
    defaultColor: "#cbd5e1",
    accentColor: "#78533a",
    shapeKind: "fan",
  },

  // Decor & Appliances
  {
    id: "decor-plant",
    name: "Indoor Potted Plant",
    category: "decor",
    widthMm: 500,
    depthMm: 500,
    heightMm: 1250,
    mountType: "floor",
    defaultColor: "#2e7d32",
    accentColor: "#a16207",
    shapeKind: "plant",
  },
  {
    id: "decor-curtains",
    name: "Window Curtains",
    category: "decor",
    widthMm: 1600,
    depthMm: 160,
    heightMm: 2300,
    mountType: "wall",
    defaultColor: "#94a3b8",
    accentColor: "#475569",
    shapeKind: "curtain",
  },
  {
    id: "decor-painting",
    name: "Framed Wall Painting",
    category: "decor",
    widthMm: 1100,
    depthMm: 45,
    heightMm: 750,
    mountType: "wall",
    defaultColor: "#eab308",
    accentColor: "#1e293b",
    shapeKind: "painting",
  },
  {
    id: "decor-sculpture",
    name: "Decorative Pedestal",
    category: "decor",
    widthMm: 420,
    depthMm: 420,
    heightMm: 1050,
    mountType: "floor",
    defaultColor: "#e2e8f0",
    accentColor: "#f59e0b",
    shapeKind: "decor",
  },
  {
    id: "app-washer",
    name: "Washing Machine",
    category: "decor",
    widthMm: 620,
    depthMm: 620,
    heightMm: 860,
    mountType: "floor",
    defaultColor: "#f1f5f9",
    accentColor: "#334155",
    shapeKind: "washer",
  },

  // Exterior & Landscaping
  {
    id: "ext-gate",
    name: "Driveway Entrance Gate",
    category: "exterior",
    widthMm: 3600,
    depthMm: 180,
    heightMm: 1800,
    mountType: "floor",
    defaultColor: "#334155",
    accentColor: "#94a3b8",
    shapeKind: "gate",
  },
  {
    id: "ext-parking",
    name: "Carport / Parking Bay",
    category: "exterior",
    widthMm: 2800,
    depthMm: 5200,
    heightMm: 80,
    mountType: "floor",
    defaultColor: "#475569",
    accentColor: "#facc15",
    shapeKind: "carport",
  },
  {
    id: "ext-lawn",
    name: "Landscaped Lawn Patch",
    category: "exterior",
    widthMm: 4000,
    depthMm: 3000,
    heightMm: 40,
    mountType: "floor",
    defaultColor: "#3f7d47",
    accentColor: "#2d5a33",
    shapeKind: "lawn",
  },
  {
    id: "ext-tree",
    name: "Garden Tree",
    category: "exterior",
    widthMm: 1800,
    depthMm: 1800,
    heightMm: 3600,
    mountType: "floor",
    defaultColor: "#2e7d32",
    accentColor: "#6d4c41",
    shapeKind: "tree",
  },
];

export function getCatalogItemById(id: string): FurnitureCatalogItem | undefined {
  return FURNITURE_CATALOG.find((item) => item.id === id);
}
