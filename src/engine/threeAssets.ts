import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import type { CustomModelAsset, MaterialSpec, TexturePatternType } from "@/types/cad";
import type { Building3DSceneSpec, Furniture3DSpec } from "@/engine/scene3d";
import { getCatalogItemById } from "@/engine/furnitureCatalog";

const textureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates and caches procedural CanvasTextures for materials so
 * textures work 100% offline with zero network dependency or GPU leaks.
 */
export function getProceduralTexture(
  pattern: TexturePatternType,
  baseColor: string
): THREE.CanvasTexture | null {
  if (pattern === "solid") return null;
  if (typeof document === "undefined") return null;

  const key = `${pattern}_${baseColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    return null;
  }
  if (!ctx) return null;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  if (pattern === "wood") {
    ctx.strokeStyle = "rgba(0,0,0,0.14)";
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const y = (i * 19) % size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + 4, size * 0.7, y - 4, size, y);
      ctx.stroke();
    }
  } else if (pattern === "tile") {
    ctx.strokeStyle = "rgba(15,23,42,0.35)";
    ctx.lineWidth = 3;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else if (pattern === "brick") {
    ctx.strokeStyle = "rgba(226,232,240,0.35)";
    ctx.lineWidth = 3;
    const rowH = 32;
    const colW = 64;
    for (let r = 0; r < size / rowH; r++) {
      const y = r * rowH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      const off = r % 2 === 0 ? 0 : colW / 2;
      for (let c = off; c < size; c += colW) {
        ctx.beginPath();
        ctx.moveTo(c, y);
        ctx.lineTo(c, y + rowH);
        ctx.stroke();
      }
    }
  } else if (pattern === "marble") {
    ctx.strokeStyle = "rgba(100,116,139,0.22)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 47) % size, 0);
      ctx.bezierCurveTo(
        size * 0.4,
        (i * 71) % size,
        size * 0.6,
        (i * 93) % size,
        ((i + 3) * 53) % size,
        size
      );
      ctx.stroke();
    }
  } else if (pattern === "granite" || pattern === "concrete" || pattern === "grass") {
    for (let i = 0; i < 380; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      ctx.fillStyle =
        i % 2 === 0 ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.12)";
      ctx.fillRect(x, y, 3, 3);
    }
  } else if (pattern === "wallpaper") {
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    for (let x = 0; x < size; x += 24) {
      ctx.fillRect(x, 0, 6, size);
    }
  } else if (pattern === "shingle") {
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  } else if (pattern === "metal") {
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function getProceduralBumpTexture(
  pattern: TexturePatternType
): THREE.CanvasTexture | null {
  if (pattern === "solid") return null;
  if (typeof document === "undefined") return null;
  const key = `bump_${pattern}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    return null;
  }
  if (!ctx) return null;

  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "#303030";
  ctx.fillStyle = "#b8b8b8";

  if (pattern === "tile") {
    ctx.lineWidth = 4;
    for (let i = 0; i <= size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else if (pattern === "brick") {
    ctx.lineWidth = 4;
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      const off = r % 2 === 0 ? 0 : 32;
      for (let c = off; c < size; c += 64) {
        ctx.beginPath();
        ctx.moveTo(c, y);
        ctx.lineTo(c, y + 32);
        ctx.stroke();
      }
    }
  } else if (pattern === "wood" || pattern === "shingle") {
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 320; i++) {
      ctx.fillRect((i * 73) % size, (i * 137) % size, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function resolveMaterialProps(
  fallbackColor: string,
  materialSpec?: MaterialSpec,
  defaultRoughness = 0.72,
  defaultMetalness = 0.05
): {
  color: string;
  roughness: number;
  metalness: number;
  opacity: number;
  transparent: boolean;
  map: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
  bumpScale: number;
} {
  const color = materialSpec?.color ?? fallbackColor;
  const roughness = materialSpec?.roughness ?? defaultRoughness;
  const metalness = materialSpec?.metalness ?? defaultMetalness;
  const opacity = materialSpec?.opacity ?? 1;
  const map = materialSpec
    ? getProceduralTexture(materialSpec.textureType, color)
    : null;
  const bumpMap = materialSpec
    ? getProceduralBumpTexture(materialSpec.textureType)
    : null;
  return {
    color: map ? "#ffffff" : color,
    roughness,
    metalness,
    opacity,
    transparent: opacity < 0.99,
    map,
    bumpMap,
    bumpScale: bumpMap ? 0.025 : 0,
  };
}

/**
 * Builds a real multi-part Three.js Group for any catalog furniture item.
 * Used BOTH by React Three Fiber rendering AND GLB/GLTF export.
 */
export function buildFurnitureThreeGroup(spec: Furniture3DSpec): THREE.Group {
  const group = new THREE.Group();
  const cat = getCatalogItemById(spec.catalogId);
  const shapeKind = cat?.shapeKind ?? "cabinet";
  const w = spec.width;
  const d = spec.depth;
  const h = spec.height;

  const primaryProps = resolveMaterialProps(spec.color, spec.materialSpec, 0.65, 0.05);
  const mainMat = new THREE.MeshStandardMaterial({
    color: primaryProps.color,
    roughness: primaryProps.roughness,
    metalness: primaryProps.metalness,
    opacity: primaryProps.opacity,
    transparent: primaryProps.transparent,
    map: primaryProps.map,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cat?.accentColor ?? "#334155",
    roughness: 0.55,
    metalness: 0.15,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: "#94a3b8",
    roughness: 0.3,
    metalness: 0.8,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#7dd3fc",
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.42,
  });

  const addBox = (
    bw: number,
    bh: number,
    bd: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material = mainMat
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  if (shapeKind === "sofa" || shapeKind === "l-sofa" || shapeKind === "chair") {
    const seatH = h * 0.42;
    const armW = Math.min(0.16, w * 0.15);
    const backD = Math.min(0.18, d * 0.24);
    addBox(w, seatH, d, 0, seatH / 2, 0, mainMat);
    addBox(w, h - seatH, backD, 0, seatH + (h - seatH) / 2, -d / 2 + backD / 2, mainMat);
    addBox(armW, h * 0.68, d, -w / 2 + armW / 2, (h * 0.68) / 2, 0, accentMat);
    addBox(armW, h * 0.68, d, w / 2 - armW / 2, (h * 0.68) / 2, 0, accentMat);
    if (shapeKind === "l-sofa") {
      addBox(w * 0.42, seatH, d * 0.5, -w * 0.29, seatH / 2, d * 0.25, mainMat);
    }
  } else if (
    shapeKind === "coffee-table" ||
    shapeKind === "dining-table" ||
    shapeKind === "desk"
  ) {
    const topT = 0.05;
    addBox(w, topT, d, 0, h - topT / 2, 0, mainMat);
    const legW = 0.06;
    const lx = w / 2 - legW;
    const lz = d / 2 - legW;
    addBox(legW, h - topT, legW, -lx, (h - topT) / 2, -lz, accentMat);
    addBox(legW, h - topT, legW, lx, (h - topT) / 2, -lz, accentMat);
    addBox(legW, h - topT, legW, -lx, (h - topT) / 2, lz, accentMat);
    addBox(legW, h - topT, legW, lx, (h - topT) / 2, lz, accentMat);
  } else if (
    shapeKind === "bed-single" ||
    shapeKind === "bed-double" ||
    shapeKind === "bed-king"
  ) {
    const baseH = h * 0.35;
    const mattH = h * 0.22;
    addBox(w, baseH, d, 0, baseH / 2, 0, accentMat); // frame
    addBox(w * 0.94, mattH, d * 0.92, 0, baseH + mattH / 2, 0.03, mainMat); // mattress
    addBox(w, h, 0.1, 0, h / 2, -d / 2 + 0.05, accentMat); // headboard
    const pillowW = shapeKind === "bed-single" ? w * 0.55 : w * 0.36;
    if (shapeKind === "bed-single") {
      addBox(pillowW, 0.12, 0.35, 0, baseH + mattH + 0.06, -d / 2 + 0.32, new THREE.MeshStandardMaterial({ color: "#f8fafc" }));
    } else {
      addBox(pillowW, 0.12, 0.35, -w * 0.22, baseH + mattH + 0.06, -d / 2 + 0.32, new THREE.MeshStandardMaterial({ color: "#f8fafc" }));
      addBox(pillowW, 0.12, 0.35, w * 0.22, baseH + mattH + 0.06, -d / 2 + 0.32, new THREE.MeshStandardMaterial({ color: "#f8fafc" }));
    }
  } else if (shapeKind === "tv-unit") {
    addBox(w, h * 0.36, d, 0, (h * 0.36) / 2, 0, mainMat);
    addBox(w * 0.72, h * 0.52, 0.05, 0, h * 0.72, 0, accentMat);
  } else if (shapeKind === "toilet") {
    addBox(w * 0.9, h * 0.95, d * 0.28, 0, (h * 0.95) / 2, -d * 0.34, mainMat); // tank
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.42, w * 0.34, h * 0.52, 16),
      mainMat
    );
    bowl.position.set(0, h * 0.26, d * 0.1);
    bowl.castShadow = true;
    group.add(bowl);
  } else if (shapeKind === "washbasin" || shapeKind === "sink") {
    addBox(w, h * 0.88, d, 0, (h * 0.88) / 2, 0, mainMat);
    addBox(w * 0.65, 0.04, d * 0.65, 0, h * 0.9, 0, accentMat);
    addBox(0.05, 0.16, 0.05, 0, h * 0.96, -d * 0.35, metalMat); // faucet
  } else if (shapeKind === "shower") {
    addBox(w, 0.06, d, 0, 0.03, 0, accentMat);
    addBox(w, h, 0.03, 0, h / 2, -d / 2 + 0.015, glassMat);
    addBox(0.03, h, d, w / 2 - 0.015, h / 2, 0, glassMat);
    addBox(0.03, h, d, -w / 2 + 0.015, h / 2, 0, glassMat);
  } else if (shapeKind === "bathtub") {
    addBox(w, h, d, 0, h / 2, 0, mainMat);
    addBox(w * 0.86, 0.04, d * 0.78, 0, h - 0.02, 0, glassMat);
  } else if (shapeKind === "plant" || shapeKind === "tree") {
    const potH = shapeKind === "tree" ? h * 0.42 : h * 0.32;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.18, w * 0.14, potH, 14),
      accentMat
    );
    trunk.position.set(0, potH / 2, 0);
    trunk.castShadow = true;
    group.add(trunk);
    const foliage = new THREE.Mesh(
      new THREE.SphereGeometry(Math.min(w, d) * 0.48, 16, 12),
      mainMat
    );
    foliage.position.set(0, potH + (h - potH) * 0.45, 0);
    foliage.castShadow = true;
    group.add(foliage);
  } else if (shapeKind === "lamp") {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.035, h * 0.8, 12),
      accentMat
    );
    pole.position.set(0, h * 0.4, 0);
    group.add(pole);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.25, w * 0.45, h * 0.22, 16),
      new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.45,
      })
    );
    shade.position.set(0, h * 0.88, 0);
    group.add(shade);
  } else if (shapeKind === "fan") {
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, h * 0.6, 16),
      accentMat
    );
    hub.position.set(0, h * 0.5, 0);
    group.add(hub);
    addBox(w, 0.025, 0.12, 0, h * 0.35, 0, mainMat);
    addBox(0.12, 0.025, d, 0, h * 0.35, 0, mainMat);
  } else if (shapeKind === "cooktop") {
    addBox(w, h, d, 0, h / 2, 0, mainMat);
    for (const bx of [-w * 0.22, w * 0.22]) {
      for (const bz of [-d * 0.2, d * 0.2]) {
        const burner = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14),
          accentMat
        );
        burner.position.set(bx, h + 0.01, bz);
        group.add(burner);
      }
    }
  } else if (shapeKind === "washer") {
    addBox(w, h, d, 0, h / 2, 0, mainMat);
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.3, w * 0.3, 0.04, 18),
      accentMat
    );
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, h * 0.5, d / 2 + 0.01);
    group.add(drum);
  } else if (shapeKind === "gate") {
    addBox(0.12, h, d, -w / 2 + 0.06, h / 2, 0, accentMat);
    addBox(0.12, h, d, w / 2 - 0.06, h / 2, 0, accentMat);
    for (let i = -4; i <= 4; i++) {
      addBox(0.04, h * 0.85, 0.04, (i / 5) * (w * 0.45), h * 0.45, 0, metalMat);
    }
    addBox(w - 0.2, 0.06, 0.05, 0, h * 0.82, 0, mainMat);
    addBox(w - 0.2, 0.06, 0.05, 0, h * 0.2, 0, mainMat);
  } else {
    // Wardrobe, cabinet, fridge, oven, shelf, mirror, painting, curtain, lawn, parking, etc.
    addBox(w, h, d, 0, h / 2, 0, mainMat);
    if (
      shapeKind === "wardrobe" ||
      shapeKind === "fridge" ||
      shapeKind === "cabinet" ||
      shapeKind === "kitchen-cabinet"
    ) {
      addBox(0.02, h * 0.9, 0.02, 0, h * 0.5, d / 2 + 0.01, accentMat);
    }
  }

  return group;
}

const parsedCustomCache = new Map<string, THREE.Object3D>();

/**
 * Loads a user-provided GLB, GLTF, or OBJ asset and scales it cleanly
 * to the target furniture bounding box dimensions (width x height x depth in metres).
 */
export async function loadCustomAssetNormalized(
  asset: CustomModelAsset
): Promise<THREE.Object3D> {
  const cached = parsedCustomCache.get(asset.id);
  if (cached) return cached.clone();

  let root: THREE.Object3D;
  if (asset.format === "obj") {
    const loader = new OBJLoader();
    root = loader.parse(asset.dataUrlOrText);
  } else {
    const loader = new GLTFLoader();
    const res = await fetch(asset.dataUrlOrText);
    const buf = await res.arrayBuffer();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(buf, "", resolve, reject);
    });
    root = gltf.scene;
  }

  // Normalize bottom-center to (0,0,0) and unit size (1x1x1) so scaling matches width/height/depth
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const normGroup = new THREE.Group();
  root.position.set(-center.x, -box.min.y, -center.z);
  const sx = size.x > 1e-4 ? 1 / size.x : 1;
  const sy = size.y > 1e-4 ? 1 / size.y : 1;
  const sz = size.z > 1e-4 ? 1 / size.z : 1;

  const scaleWrapper = new THREE.Group();
  scaleWrapper.add(root);
  scaleWrapper.scale.set(sx, sy, sz);
  normGroup.add(scaleWrapper);

  parsedCustomCache.set(asset.id, normGroup);
  return normGroup.clone();
}

/**
 * Builds an exportable Three.js Group of the entire building for GLTFExporter (.glb / .gltf).
 */
export function buildExportableThreeGroup(spec: Building3DSceneSpec): THREE.Group {
  const root = new THREE.Group();
  root.name = "HouseCraftStudio_Building";

  for (const wb of spec.wallBoxes) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(wb.width, wb.height, wb.depth),
      new THREE.MeshStandardMaterial({
        color: wb.materialSpec?.color ?? "#cbd5e1",
        roughness: wb.materialSpec?.roughness ?? 0.75,
        metalness: wb.materialSpec?.metalness ?? 0.05,
      })
    );
    m.name = wb.id;
    m.position.set(wb.cx, wb.cy, wb.cz);
    m.rotation.set(0, wb.rotationY, 0);
    root.add(m);
  }

  for (const slab of spec.slabs) {
    if (slab.pointsM.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(slab.pointsM[0].x, -slab.pointsM[0].y);
    for (let i = 1; i < slab.pointsM.length; i++) {
      shape.lineTo(slab.pointsM[i].x, -slab.pointsM[i].y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: slab.thicknessM,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: slab.overrideColor ?? slab.materialSpec?.color ?? "#475569",
        roughness: 0.8,
      })
    );
    mesh.position.set(0, slab.elevationM, 0);
    root.add(mesh);
  }

  for (const col of spec.columns) {
    const geo =
      col.shape === "circular"
        ? new THREE.CylinderGeometry(col.width / 2, col.width / 2, col.height, 24)
        : new THREE.BoxGeometry(col.width, col.height, col.depth);
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: col.materialSpec?.color ?? "#94a3b8",
      })
    );
    m.position.set(col.cx, col.cy, col.cz);
    m.rotation.set(0, col.rotationY, 0);
    root.add(m);
  }

  for (const bm of spec.beams) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(bm.width, bm.height, bm.depth),
      new THREE.MeshStandardMaterial({
        color: bm.materialSpec?.color ?? "#94a3b8",
      })
    );
    m.position.set(bm.cx, bm.cy, bm.cz);
    m.rotation.set(0, bm.rotationY, 0);
    root.add(m);
  }

  for (const door of spec.doors) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(door.width, door.height, 0.06),
      new THREE.MeshStandardMaterial({
        color: door.materialSpec?.color ?? "#b45309",
      })
    );
    m.position.set(door.cx, door.cy, door.cz);
    m.rotation.set(0, door.rotationY, 0);
    root.add(m);
  }

  for (const win of spec.windows) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(win.width, win.height, 0.04),
      new THREE.MeshStandardMaterial({
        color: win.materialSpec?.color ?? "#38bdf8",
        transparent: true,
        opacity: 0.4,
      })
    );
    m.position.set(win.cx, win.cy, win.cz);
    m.rotation.set(0, win.rotationY, 0);
    root.add(m);
  }

  for (const stair of spec.stairs) {
    const stGroup = new THREE.Group();
    for (const st of stair.steps) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(st.treadDepth, st.riserHeight, st.width),
        new THREE.MeshStandardMaterial({
          color: stair.materialSpec?.color ?? "#a16207",
        })
      );
      m.position.set(st.cx, st.cy, st.cz);
      m.rotation.set(0, st.rotationY, 0);
      stGroup.add(m);
    }
    root.add(stGroup);
  }

  for (const f of spec.furniture) {
    const fg = buildFurnitureThreeGroup(f);
    fg.position.set(f.cx, f.cy, f.cz);
    fg.rotation.set(0, f.rotationY, 0);
    root.add(fg);
  }

  for (const rf of spec.roofFraming) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(rf.width, rf.height, rf.depth),
      new THREE.MeshStandardMaterial({ color: "#b45309", roughness: 0.75 })
    );
    m.position.set(rf.cx, rf.cy, rf.cz);
    m.rotation.set(rf.rotationX, rf.rotationY, rf.rotationZ);
    root.add(m);
  }

  for (const mp of spec.mepBoxes) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(mp.width, mp.height, mp.depth),
      new THREE.MeshStandardMaterial({
        color: mp.materialSpec?.color ?? "#facc15",
        metalness: 0.55,
        roughness: 0.35,
      })
    );
    m.position.set(mp.cx, mp.cy, mp.cz);
    m.rotation.set(0, mp.rotationY, 0);
    root.add(m);
  }

  return root;
}
