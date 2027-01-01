# HouseCraft Studio — Architectural 2D CAD & Interactive 3D Building Studio

**HouseCraft Studio** is a browser-based architectural design, 2D CAD drafting, and interactive 3D house-customization application built with **Next.js, React, TypeScript, Tailwind CSS, SVG, Three.js, React Three Fiber, Zustand, jsPDF, and IndexedDB**.

---

## Implemented Features (Stages 1 – 3)

### Stage 1: Foundation & 2D CAD Engine
- **Desktop CAD Workspace**: Top toolbar, left tool & library sidebar, SVG 2D canvas with adaptive infinite-feeling grid & unit-aware rulers, tabbed right inspector, bottom status bar, and right-click context menu.
- **Drawing Tools & Precision**: Select (`V`), Pan (`H`), Eraser (`E`), Line (`L`), Wall (`W`), Rectangle (`R`), Circle (`C`), Polyline (`P`), Dimension (`D`), Measure (`M`), Room (`O`), live keyboard numeric dimension input (`12ft`, `12' 6"`, `3500mm`, `12ft x 10ft`), Ortho (`F8` / `Shift`), and prioritized Endpoint, Intersection, Midpoint, Center, Nearest, and Grid snapping.
- **Units**: Exact internal precision in millimetres (`mm`) supporting `ft`, `in`, `mm`, `cm`, and `m`.

### Stage 2: Architectural Drawing Engine & Synchronized 2D/3D Structure
- **Advanced Wall System** (`src/engine/walls.ts`): Configurable thickness, height, material, alignment (`center`, `left`, `right`), mitered corner joining, **Join 2 Walls**, **Split**, **Trim**, **Extend**, and **Offset**.
- **Automatic Room Detection** (`src/engine/roomDetection.ts`): Planar half-edge cycle detection from connected/intersecting walls, room categories, floor finishes, false ceilings, and live area/dimension readouts.
- **Wall-Hosted Doors & Windows**: Single/Double/Sliding/Pocket doors and Sliding/Casement/Fixed/Awning windows that snap to walls and generate real geometric cutouts in both 2D and 3D.
- **Multi-Floor Building System**: Create, switch, duplicate (with re-parented openings), rename, set heights, hide/show in 3D, and delete levels (`Basement`, `Ground Floor`, `First Floor`, `Terrace`).
- **Architectural Layers & Synchronized Views**: 13 layers with Show/Hide, Lock/Unlock, and Rename; **2D Plan**, **Split 2D/3D**, and **3D View** powered by one shared Zustand store.

### Stage 3: Advanced 3D Editor, Furniture Library, Materials, Lighting & Walkthrough
- **3D Selection & Transform Gizmos** (`src/components/Viewport3D.tsx`): Click any object in 3D and manipulate it directly with Three.js `TransformControls` (**Move**, **Rotate**, **Resize**) synchronized back to 2D in real time.
- **Searchable 3D Furniture & Household Library** (`src/engine/furnitureCatalog.ts`): 41 categorized multi-part 3D models across Living Room, Bedroom, Kitchen, Bathroom, Dining, Lighting & Fans, Decor & Appliances, and Exterior & Yard (gates, parking bays, lawns, trees). Supports click-to-place, HTML5 drag-and-drop onto 2D or 3D, wall alignment, room awareness, collision warnings, and user-imported **`.glb` / `.gltf` / `.obj`** 3D models.
- **Material & Texture Editor** (`src/engine/materials.ts`, `src/engine/threeAssets.ts`): 21 presets across Wall Paints, Wallpaper, Wood, Floor Tiles, Marble, Granite, Concrete, Brick, Glass, Metal, Roofs, and Turf with procedural `CanvasTexture` generation, color, roughness, metalness, and opacity controls.
- **Lighting & Render Quality**: Day / Dusk / Night environment presets, Sun Azimuth & Elevation, Shadows toggle, Draft / Standard / Realistic (`ACESFilmicToneMapping`) quality modes, and placeable indoor/outdoor `Point` & `Spot` light fixtures.
- **First-Person House Walkthrough** (`src/engine/walkthrough.ts`): `WASD`/Arrow movement, mouse look, wall collision detection (passing cleanly through doorways), staircase floor climbing, eye-level height slider, and current room HUD.
- **Export Suite & Recovery**:
  - **JSON** (`.housecraft.json`) import/export
  - **SVG** 2D vector floor plan (`.svg`)
  - **DXF** multi-layer AutoCAD-compatible 2D CAD (`.dxf`)
  - **PDF** A3 architectural drawing sheet with title block, scale bar, room schedule & legend (`.pdf`)
  - **PNG / JPG** rendered snapshots (`.png`, `.jpg`)
  - **GLB / GLTF** 3D building models (`.glb`, `.gltf`)
  - **Auto-Save, Version History Snapshots & Crash Recovery** via IndexedDB (`housecraft-studio-db` v2).

### Enhancements: PBR Environment, BOM Costing, Roof Framing & MEP Clash Detection
- **PBR Environment Reflections & Procedural Bump Maps** (`Viewport3D.tsx`, `threeAssets.ts`): Uses `PMREMGenerator` + `RoomEnvironment` for HDRI-style reflections in `standard`/`realistic` modes alongside procedural height/bump `CanvasTexture`s (`brick`, `wood`, `tile`, `concrete`, `marble`, `granite`, `shingle`).
- **Live Bill of Materials (BOM) & Cost Estimation** (`src/engine/bom.ts`, `BomModal.tsx`): Computes itemized material quantities (walls net of doors/windows, flooring, false ceilings, slabs, beams, columns, stairs, pitched roofing + framing rafters, MEP linear runs/fixtures, furniture & lighting) and exports CSV spreadsheets.
- **Parametric Roof Framing**: Toggle `showFraming` with configurable `rafterSpacingMm` on any roof to generate 2D dashed rafter plans and 3D timber ridge + pitched rafter geometry (`roofFraming`).
- **MEP Disciplines & 3D Clash Detection** (`src/engine/mep.ts`): 10 Electrical, Plumbing & HVAC tools (`outlet`, `switch`, `panel`, `conduit`, `pipe`, `drain`, `valve`, `duct`, `vent`, `ac-unit`) on dedicated layers with DXF/3D export and live X/Y/Z clash detection against beams, columns, door/window openings, and cross-discipline runs.

---

## Architecture & Folder Structure

```text
src/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── BomModal.tsx              # Live Bill of Materials & CSV cost takeoff modal
│   ├── BottomStatusBar.tsx       # Coordinates, floor readout, unit/grid/snap/ortho
│   ├── CadCanvas.tsx             # 2D SVG workspace, wall cutouts, MEP & clash badges
│   ├── ContextMenu.tsx           # Right-click edit, mirror, group & wall-join menu
│   ├── ExportModal.tsx           # JSON, SVG, DXF, PDF Sheet, PNG/JPG & GLB/GLTF exports
│   ├── HouseCraftApp.tsx         # Synchronized shell, shortcuts, auto-save & recovery
│   ├── LeftSidebar.tsx           # CAD tools, Furniture Library & MEP + Clash panel
│   ├── ProjectManagerModal.tsx   # IndexedDB CRUD + Version History Snapshots
│   ├── ProjectSettingsModal.tsx  # Grid, unit, wall & snap settings
│   ├── RightPropertiesPanel.tsx  # Properties, Material Editor, Layers, Floors, Lighting
│   ├── TopToolbar.tsx            # File, Floor switcher, Detect Rooms, BOM, 2D/Split/3D view
│   └── Viewport3D.tsx            # R3F 3D Studio, PMREM Env, Framing, Clashes & Walkthrough
├── engine/
│   ├── bom.ts                    # Quantity takeoff, unit rates & CSV BOM export
│   ├── coordinates.ts            # Screen <-> world transforms, zoom/pan, rulers
│   ├── defaults.ts               # Schema v3 defaults, 16 layers (incl. MEP), floors
│   ├── furnitureCatalog.ts       # 41-item categorized 3D furniture & exterior catalog
│   ├── geometry.ts               # Hit-test, OBB, mirror, resize, room & collision checks
│   ├── history.ts                # Immutable undo/redo stack
│   ├── materials.ts              # 21 material & texture presets
│   ├── mep.ts                    # Electrical/Plumbing/HVAC catalog & 3D clash detection
│   ├── roomDetection.ts          # Planar half-edge room cycle detector
│   ├── scene3d.ts                # Shared 2D-to-3D building scene builder
│   ├── selection.ts              # Selection & cloning helpers
│   ├── snapping.ts               # Endpoint, midpoint, intersection, grid & ortho
│   ├── threeAssets.ts            # Procedural textures, 3D furniture & GLB/OBJ loaders
│   ├── units.ts                  # Unit conversions, parsing & formatting
│   ├── walkthrough.ts            # First-person collision & staircase climbing solver
│   └── walls.ts                  # Mitered corners, cutouts, join/split/trim/extend/offset
├── export/
│   ├── dxfExporter.ts            # Multi-layer ASCII DXF R12 generator
│   ├── gltfExporter.ts           # Three.js GLTF/GLB exporter
│   └── pdfSheetExporter.ts       # jsPDF A3 architectural drawing sheet generator
├── persistence/
│   └── indexedDb.ts              # IndexedDB v2 (projects, snapshots, crash recovery)
├── store/
│   └── useCadStore.ts            # Unified Zustand state store
└── types/
    └── cad.ts                    # Complete CAD/BIM TypeScript schema
```

---

## Installation & Running

### Prerequisites
- Node.js 20+ (verified with Node v24.18.0)
- npm 10+

### Commands
```bash
npm install
npm run dev         # Development server at http://localhost:3000
npm run typecheck   # Strict TypeScript check
npm test            # Run full Vitest suite
npm run build       # Production Next.js build
npm run start       # Serve production build at http://localhost:3000
```
