"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Footprints, Move, RotateCw, Maximize } from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import {
  Box3DSpec,
  Column3DSpec,
  Door3DSpec,
  FramingMember3DSpec,
  Furniture3DSpec,
  Light3DSpec,
  PolygonSlab3DSpec,
  Roof3DSpec,
  Stair3DSpec,
  Window3DSpec,
  buildBuilding3DSpec,
} from "@/engine/scene3d";
import { detectMepClashes } from "@/engine/mep";
import {
  buildFurnitureThreeGroup,
  loadCustomAssetNormalized,
  resolveMaterialProps,
} from "@/engine/threeAssets";
import { projectPointOntoWall } from "@/engine/walls";
import { resolveWalkthroughMove } from "@/engine/walkthrough";
import { getObjectBoundingBox, translateObject } from "@/engine/geometry";
import type {
  CadObject,
  Camera3DPreset,
  Camera3DProjection,
  CustomModelAsset,
  TransformGizmoMode,
  WallObject,
} from "@/types/cad";

const MATERIAL_COLORS: Record<string, string> = {
  brick: "#b45348",
  concrete: "#94a3b8",
  drywall: "#e2e8f0",
  wood: "#a16207",
  stone: "#78716c",
  steel: "#64748b",
  tile: "#475569",
  marble: "#cbd5e1",
  carpet: "#4b5563",
  shingle: "#475569",
  metal: "#64748b",
};

function getMatColor(mat: string, fallback = "#cbd5e1"): string {
  return MATERIAL_COLORS[mat] ?? fallback;
}

const M_TO_MM = 1000;
const MM_TO_M = 0.001;

/**
 * Interactive 3D Gizmo Controller using Three.js TransformControls.
 * Reads selected object world position/rotation and commits exact updates
 * back into the shared Zustand store (immediately syncing 2D & 3D).
 */
function SelectionGizmo3D({
  selectedObj,
  floorElevationM,
  gizmoMode,
  orbitRef,
}: {
  selectedObj: CadObject | null;
  floorElevationM: number;
  gizmoMode: TransformGizmoMode;
  orbitRef: React.MutableRefObject<OrbitControls | null>;
}) {
  const { camera, gl, scene } = useThree();
  const targetRef = useRef<THREE.Group>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const snapshotRef = useRef<CadObject[] | null>(null);
  const startPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const startScaleRef = useRef<THREE.Vector3>(new THREE.Vector3(1, 1, 1));
  const startRotYRef = useRef<number>(0);

  // Sync dummy target group transform to selected object
  useEffect(() => {
    const g = targetRef.current;
    if (!g || !selectedObj) return;
    const objects = useCadStore.getState().history.present;
    const bb = getObjectBoundingBox(selectedObj, objects);

    let yM = floorElevationM;
    if (selectedObj.type === "furniture") {
      yM = floorElevationM + selectedObj.elevationMm * MM_TO_M;
    } else if (selectedObj.type === "light") {
      yM = floorElevationM + selectedObj.elevationMm * MM_TO_M;
    } else if (selectedObj.type === "beam" || selectedObj.type === "slab" || selectedObj.type === "roof" || selectedObj.type === "mep") {
      yM = floorElevationM + selectedObj.elevationMm * MM_TO_M;
    }

    g.position.set(bb.cx * MM_TO_M, yM, bb.cy * MM_TO_M);
    g.rotation.set(0, (-selectedObj.rotation * Math.PI) / 180, 0);
    g.scale.set(1, 1, 1);

    startPosRef.current.copy(g.position);
    startScaleRef.current.set(1, 1, 1);
    startRotYRef.current = g.rotation.y;
  }, [selectedObj, floorElevationM]);

  useEffect(() => {
    const controls = new TransformControls(camera, gl.domElement);
    controls.setSize(0.75);
    const helper = controls.getHelper();
    scene.add(helper);
    transformRef.current = controls;

    const onDraggingChanged = (event: { value: unknown }) => {
      const dragging = Boolean(event.value);
      if (orbitRef.current) {
        orbitRef.current.enabled = !dragging;
      }
      const s = useCadStore.getState();
      if (dragging) {
        snapshotRef.current = structuredClone(s.history.present);
        if (targetRef.current) {
          startPosRef.current.copy(targetRef.current.position);
          startScaleRef.current.copy(targetRef.current.scale);
          startRotYRef.current = targetRef.current.rotation.y;
        }
      } else if (snapshotRef.current) {
        s.commitObjectsWithHistory(s.history.present, snapshotRef.current);
        snapshotRef.current = null;
      }
    };

    const onObjectChange = () => {
      const g = targetRef.current;
      const snap = snapshotRef.current;
      const selId = useCadStore.getState().selectedIds[0];
      if (!g || !snap || !selId) return;

      const orig = snap.find((o) => o.id === selId);
      if (!orig || orig.locked) return;

      const dxMm = (g.position.x - startPosRef.current.x) * M_TO_MM;
      const dyMm = (g.position.y - startPosRef.current.y) * M_TO_MM;
      const dzMm = (g.position.z - startPosRef.current.z) * M_TO_MM;
      const dRotDeg = -((g.rotation.y - startRotYRef.current) * 180) / Math.PI;
      const sx = Math.max(0.2, g.scale.x);
      const sy = Math.max(0.2, g.scale.y);
      const sz = Math.max(0.2, g.scale.z);

      const mode = useCadStore.getState().gizmoMode;
      const nextObjects = snap.map((obj) => {
        if (obj.id !== selId) return obj;

        if (mode === "translate") {
          if (obj.type === "door" || obj.type === "window") {
            const host = snap.find(
              (w): w is WallObject => w.type === "wall" && w.id === obj.wallId
            );
            if (!host) return obj;
            const proj = projectPointOntoWall(host, {
              x: g.position.x * M_TO_MM,
              y: g.position.z * M_TO_MM,
            });
            return { ...obj, offsetRatio: proj.offsetRatio };
          }
          const shifted = translateObject(obj, dxMm, dzMm);
          if (
            shifted.type === "furniture" ||
            shifted.type === "light" ||
            shifted.type === "beam" ||
            shifted.type === "slab" ||
            shifted.type === "roof"
          ) {
            return {
              ...shifted,
              elevationMm: Math.max(0, shifted.elevationMm + dyMm),
            };
          }
          return shifted;
        }

        if (mode === "rotate") {
          if (obj.type === "door" || obj.type === "window") return obj;
          if (obj.type === "furniture" || obj.type === "column" || obj.type === "staircase") {
            return { ...obj, rotation: obj.rotation + dRotDeg };
          }
          // Rotate walls/rooms around their center
          const bb = getObjectBoundingBox(obj, snap);
          const rad = (dRotDeg * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const rotPt = (px: number, py: number) => ({
            x: bb.cx + (px - bb.cx) * cos - (py - bb.cy) * sin,
            y: bb.cy + (px - bb.cx) * sin + (py - bb.cy) * cos,
          });
          if (obj.type === "wall" || obj.type === "beam") {
            const p1 = rotPt(obj.x1, obj.y1);
            const p2 = rotPt(obj.x2, obj.y2);
            return {
              ...obj,
              x1: p1.x,
              y1: p1.y,
              x2: p2.x,
              y2: p2.y,
              rotation: obj.rotation + dRotDeg,
            };
          }
          return obj;
        }

        if (mode === "scale") {
          if (obj.type === "furniture") {
            return {
              ...obj,
              width: Math.max(150, obj.width * sx),
              height: Math.max(100, obj.height * sy),
              depth: Math.max(100, obj.depth * sz),
            };
          }
          if (obj.type === "column") {
            return {
              ...obj,
              width: Math.max(100, obj.width * sx),
              height: Math.max(300, obj.height * sy),
              depth: Math.max(100, obj.depth * sz),
            };
          }
          if (obj.type === "wall") {
            const cx = (obj.x1 + obj.x2) / 2;
            const cy = (obj.y1 + obj.y2) / 2;
            return {
              ...obj,
              x1: cx + (obj.x1 - cx) * sx,
              y1: cy + (obj.y1 - cy) * sz,
              x2: cx + (obj.x2 - cx) * sx,
              y2: cy + (obj.y2 - cy) * sz,
              height: Math.max(300, obj.height * sy),
            };
          }
          if (obj.type === "door" || obj.type === "window") {
            return {
              ...obj,
              width: Math.max(300, obj.width * sx),
              height: Math.max(300, obj.height * sy),
            };
          }
          if (obj.type === "staircase") {
            return {
              ...obj,
              runLength: Math.max(1000, obj.runLength * sx),
              totalHeight: Math.max(600, obj.totalHeight * sy),
              width: Math.max(600, obj.width * sz),
            };
          }
        }
        return obj;
      });

      useCadStore.getState().setObjectsWithoutHistory(nextObjects);
    };

    controls.addEventListener("dragging-changed", onDraggingChanged);
    controls.addEventListener("objectChange", onObjectChange);

    return () => {
      controls.removeEventListener("dragging-changed", onDraggingChanged);
      controls.removeEventListener("objectChange", onObjectChange);
      scene.remove(helper);
      controls.dispose();
      transformRef.current = null;
    };
  }, [camera, gl, scene, orbitRef]);

  useEffect(() => {
    const controls = transformRef.current;
    const g = targetRef.current;
    if (!controls || !g) return;
    if (selectedObj && !selectedObj.locked) {
      controls.attach(g);
      controls.setMode(gizmoMode);
    } else {
      controls.detach();
    }
  }, [selectedObj, gizmoMode]);

  return <group ref={targetRef} />;
}

function CameraAndControls({
  projection,
  preset,
  trigger,
  orbitRef,
  walkthroughMode,
}: {
  projection: Camera3DProjection;
  preset: Camera3DPreset;
  trigger: number;
  orbitRef: React.MutableRefObject<OrbitControls | null>;
  walkthroughMode: boolean;
}) {
  const { camera, gl, size } = useThree();

  useEffect(() => {
    if (walkthroughMode) return;
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(0, 1.2, 0);
    controls.update();
    orbitRef.current = controls;
    return () => {
      controls.dispose();
      orbitRef.current = null;
    };
  }, [camera, gl, orbitRef, walkthroughMode]);

  useEffect(() => {
    if (walkthroughMode) return;
    const controls = orbitRef.current;
    if (!controls) return;
    const dist = 16;
    if (preset === "top") {
      camera.position.set(0, dist * 1.3, 0.01);
      controls.target.set(0, 0, 0);
    } else if (preset === "front") {
      camera.position.set(0, 2.5, dist);
      controls.target.set(0, 1.5, 0);
    } else if (preset === "side") {
      camera.position.set(dist, 2.5, 0);
      controls.target.set(0, 1.5, 0);
    } else {
      camera.position.set(dist * 0.72, dist * 0.55, dist * 0.72);
      controls.target.set(0, 1.2, 0);
    }
    camera.lookAt(controls.target);
    controls.update();
  }, [preset, trigger, camera, size.width, size.height, orbitRef, walkthroughMode]);

  useEffect(() => {
    if (projection === "orthographic" && camera instanceof THREE.OrthographicCamera) {
      const aspect = size.width / Math.max(1, size.height);
      const halfH = 8;
      camera.left = -halfH * aspect;
      camera.right = halfH * aspect;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();
    }
  }, [projection, camera, size]);

  useFrame(() => {
    if (!walkthroughMode) {
      orbitRef.current?.update();
    }
  });

  return null;
}

/**
 * First-Person Walkthrough Controller:
 * WASD / Arrow keys + mouse look (Pointer Lock or click-drag) + collision + stair climbing.
 */
function WalkthroughController({
  eyeHeightM,
  onRoomChange,
}: {
  eyeHeightM: number;
  onRoomChange: (room: string | null) => void;
}) {
  const { camera, gl } = useThree();
  const keysRef = useRef<Set<string>>(new Set());
  const yawRef = useRef<number>(0);
  const pitchRef = useRef<number>(0);
  const draggingRef = useRef<boolean>(false);
  const posRef = useRef<{ x: number; z: number; floorId: string }>({
    x: 0,
    z: 2.5,
    floorId: useCadStore.getState().activeFloorId,
  });

  useEffect(() => {
    const startFloor = useCadStore.getState().activeFloorId;
    posRef.current = { x: 0, z: 2.2, floorId: startFloor };
    yawRef.current = 0;
    pitchRef.current = 0;
    camera.position.set(0, eyeHeightM, 2.2);

    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onMouseDown = () => {
      draggingRef.current = true;
    };
    const onMouseUp = () => {
      draggingRef.current = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === gl.domElement || draggingRef.current) {
        yawRef.current -= e.movementX * 0.0028;
        pitchRef.current = Math.max(
          -1.2,
          Math.min(1.2, pitchRef.current - e.movementY * 0.0028)
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    gl.domElement.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("mousemove", onMouseMove);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      gl.domElement.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, [camera, gl, eyeHeightM]);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    const speed = 3.4; // m/s walking pace
    const keys = keysRef.current;

    let forward = 0;
    let strafe = 0;
    if (keys.has("w") || keys.has("arrowup")) forward += 1;
    if (keys.has("s") || keys.has("arrowdown")) forward -= 1;
    if (keys.has("d") || keys.has("arrowright")) strafe += 1;
    if (keys.has("a") || keys.has("arrowleft")) strafe -= 1;

    const sinY = Math.sin(yawRef.current);
    const cosY = Math.cos(yawRef.current);

    const dx = (-sinY * forward + cosY * strafe) * speed * dt;
    const dz = (-cosY * forward - sinY * strafe) * speed * dt;

    const state = useCadStore.getState();
    const res = resolveWalkthroughMove(
      posRef.current.x,
      posRef.current.z,
      posRef.current.x + dx,
      posRef.current.z + dz,
      posRef.current.floorId,
      state.history.present,
      state.floors
    );

    posRef.current.x = res.xM;
    posRef.current.z = res.zM;
    onRoomChange(res.roomLabel);

    const targetY = res.floorElevationM + res.stairClimbOffsetM + eyeHeightM;
    camera.position.set(res.xM, targetY, res.zM);
    const euler = new THREE.Euler(pitchRef.current, yawRef.current, 0, "YXZ");
    camera.quaternion.setFromEuler(euler);
  });

  return null;
}

function WallSegmentMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: Box3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const mat = resolveMaterialProps(
    getMatColor(spec.material, "#cbd5e1"),
    spec.materialSpec,
    0.78,
    0.05
  );
  return (
    <mesh
      position={[spec.cx, spec.cy, spec.cz]}
      rotation={[0, spec.rotationY, 0]}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      <boxGeometry args={[spec.width, spec.height, spec.depth]} />
      <meshStandardMaterial
        color={selected ? "#38bdf8" : mat.color}
        roughness={mat.roughness}
        metalness={mat.metalness}
        opacity={mat.opacity}
        transparent={mat.transparent}
        map={selected ? null : mat.map}
        bumpMap={selected ? null : mat.bumpMap}
        bumpScale={mat.bumpScale}
      />
    </mesh>
  );
}

function Door3DMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: Door3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const baseColor = spec.materialSpec?.color ?? "#b45309";
  const frameColor = selected ? "#38bdf8" : "#92400e";
  const leafColor = selected ? "#7dd3fc" : baseColor;
  const frameT = 0.05;
  const leafThick = 0.045;
  const isSliding = spec.doorStyle === "sliding" || spec.doorStyle === "pocket";
  const isDouble = spec.doorStyle === "double";

  const hingeLeft = spec.swingDirection.startsWith("left");
  const openIn = spec.swingDirection.endsWith("in");
  const openAngle = openIn ? -0.6 : 0.6;

  return (
    <group
      position={[spec.cx, spec.cy, spec.cz]}
      rotation={[0, spec.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      <mesh position={[-spec.width / 2 + frameT / 2, 0, 0]} castShadow>
        <boxGeometry args={[frameT, spec.height, spec.thickness + 0.02]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} />
      </mesh>
      <mesh position={[spec.width / 2 - frameT / 2, 0, 0]} castShadow>
        <boxGeometry args={[frameT, spec.height, spec.thickness + 0.02]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} />
      </mesh>
      <mesh position={[0, spec.height / 2 - frameT / 2, 0]} castShadow>
        <boxGeometry args={[spec.width, frameT, spec.thickness + 0.02]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} />
      </mesh>

      {isSliding ? (
        <mesh position={[-spec.width * 0.22, -frameT / 2, 0.02]} castShadow>
          <boxGeometry
            args={[spec.width * 0.52, spec.height - frameT, leafThick]}
          />
          <meshStandardMaterial color={leafColor} roughness={0.5} />
        </mesh>
      ) : isDouble ? (
        <>
          <group
            position={[-spec.width / 2 + frameT, 0, 0]}
            rotation={[0, openAngle, 0]}
          >
            <mesh position={[spec.width * 0.24, -frameT / 2, 0]} castShadow>
              <boxGeometry
                args={[spec.width * 0.46, spec.height - frameT, leafThick]}
              />
              <meshStandardMaterial color={leafColor} roughness={0.5} />
            </mesh>
          </group>
          <group
            position={[spec.width / 2 - frameT, 0, 0]}
            rotation={[0, -openAngle, 0]}
          >
            <mesh position={[-spec.width * 0.24, -frameT / 2, 0]} castShadow>
              <boxGeometry
                args={[spec.width * 0.46, spec.height - frameT, leafThick]}
              />
              <meshStandardMaterial color={leafColor} roughness={0.5} />
            </mesh>
          </group>
        </>
      ) : (
        <group
          position={[
            hingeLeft ? -spec.width / 2 + frameT : spec.width / 2 - frameT,
            0,
            0,
          ]}
          rotation={[0, hingeLeft ? openAngle : -openAngle, 0]}
        >
          <mesh
            position={[
              hingeLeft
                ? (spec.width - frameT * 2) / 2
                : -(spec.width - frameT * 2) / 2,
              -frameT / 2,
              0,
            ]}
            castShadow
          >
            <boxGeometry
              args={[spec.width - frameT * 2, spec.height - frameT, leafThick]}
            />
            <meshStandardMaterial color={leafColor} roughness={0.5} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function Window3DMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: Window3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const frameColor = selected ? "#38bdf8" : "#cbd5e1";
  const glassColor = spec.materialSpec?.color ?? "#38bdf8";
  const glassOpacity = spec.materialSpec?.opacity ?? 0.38;
  const frameT = 0.05;
  const panes = Math.max(1, spec.paneCount);

  return (
    <group
      position={[spec.cx, spec.cy, spec.cz]}
      rotation={[0, spec.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      <mesh position={[0, spec.height / 2 - frameT / 2, 0]}>
        <boxGeometry args={[spec.width, frameT, spec.thickness + 0.02]} />
        <meshStandardMaterial color={frameColor} roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[0, -spec.height / 2 + frameT / 2, 0]}>
        <boxGeometry args={[spec.width, frameT, spec.thickness + 0.04]} />
        <meshStandardMaterial color={frameColor} roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[-spec.width / 2 + frameT / 2, 0, 0]}>
        <boxGeometry args={[frameT, spec.height, spec.thickness + 0.02]} />
        <meshStandardMaterial color={frameColor} roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[spec.width / 2 - frameT / 2, 0, 0]}>
        <boxGeometry args={[frameT, spec.height, spec.thickness + 0.02]} />
        <meshStandardMaterial color={frameColor} roughness={0.4} metalness={0.3} />
      </mesh>

      {Array.from({ length: panes - 1 }).map((_, idx) => {
        const xOff = -spec.width / 2 + ((idx + 1) / panes) * spec.width;
        return (
          <mesh key={idx} position={[xOff, 0, 0]}>
            <boxGeometry
              args={[0.035, spec.height - frameT * 2, spec.thickness * 0.6]}
            />
            <meshStandardMaterial color={frameColor} roughness={0.4} />
          </mesh>
        );
      })}

      <mesh>
        <boxGeometry
          args={[spec.width - frameT * 2, spec.height - frameT * 2, 0.02]}
        />
        <meshStandardMaterial
          color={glassColor}
          transparent
          opacity={glassOpacity}
          roughness={0.08}
          metalness={0.2}
        />
      </mesh>
    </group>
  );
}

function Column3DMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: Column3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const mat = resolveMaterialProps(
    getMatColor(spec.material, "#94a3b8"),
    spec.materialSpec,
    0.7,
    0.1
  );
  return (
    <mesh
      position={[spec.cx, spec.cy, spec.cz]}
      rotation={[0, spec.rotationY, 0]}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      {spec.shape === "circular" ? (
        <cylinderGeometry args={[spec.width / 2, spec.width / 2, spec.height, 24]} />
      ) : (
        <boxGeometry args={[spec.width, spec.height, spec.depth]} />
      )}
      <meshStandardMaterial
        color={selected ? "#38bdf8" : mat.color}
        roughness={mat.roughness}
        metalness={mat.metalness}
        map={selected ? null : mat.map}
        bumpMap={selected ? null : mat.bumpMap}
        bumpScale={mat.bumpScale}
      />
    </mesh>
  );
}

function PolygonSlab3DMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: PolygonSlab3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const geometry = useMemo(() => {
    if (spec.pointsM.length < 3) return null;
    const shape = new THREE.Shape();
    shape.moveTo(spec.pointsM[0].x, -spec.pointsM[0].y);
    for (let i = 1; i < spec.pointsM.length; i++) {
      shape.lineTo(spec.pointsM[i].x, -spec.pointsM[i].y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: spec.thicknessM,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [spec.pointsM, spec.thicknessM]);

  if (!geometry) return null;
  const fallback =
    spec.overrideColor ??
    getMatColor(
      spec.material,
      spec.slabKind === "room-floor" ? "#334155" : "#475569"
    );
  const mat = resolveMaterialProps(fallback, spec.materialSpec, 0.8, 0.04);

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      <mesh
        geometry={geometry}
        position={[0, spec.elevationM, 0]}
        receiveShadow
        castShadow={spec.slabKind !== "room-floor"}
      >
        <meshStandardMaterial
          color={selected ? "#38bdf8" : mat.color}
          roughness={mat.roughness}
          metalness={mat.metalness}
          map={selected ? null : mat.map}
          bumpMap={selected ? null : mat.bumpMap}
          bumpScale={mat.bumpScale}
          side={THREE.DoubleSide}
        />
      </mesh>

      {spec.hasRailing &&
        spec.pointsM.map((p1, idx) => {
          const p2 = spec.pointsM[(idx + 1) % spec.pointsM.length];
          const dx = p2.x - p1.x;
          const dz = p2.y - p1.y;
          const len = Math.hypot(dx, dz);
          if (len < 0.05) return null;
          const rotY = -Math.atan2(dz, dx);
          const railY = spec.elevationM + spec.thicknessM + spec.railingHeightM;
          return (
            <group key={idx}>
              <mesh
                position={[(p1.x + p2.x) / 2, railY, (p1.y + p2.y) / 2]}
                rotation={[0, rotY, 0]}
              >
                <boxGeometry args={[len, 0.04, 0.04]} />
                <meshStandardMaterial
                  color="#cbd5e1"
                  metalness={0.5}
                  roughness={0.3}
                />
              </mesh>
              <mesh
                position={[
                  p1.x,
                  spec.elevationM + spec.thicknessM + spec.railingHeightM / 2,
                  p1.y,
                ]}
              >
                <boxGeometry args={[0.04, spec.railingHeightM, 0.04]} />
                <meshStandardMaterial
                  color="#94a3b8"
                  metalness={0.5}
                  roughness={0.3}
                />
              </mesh>
            </group>
          );
        })}
    </group>
  );
}

function Stair3DMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: Stair3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const mat = resolveMaterialProps(
    getMatColor(spec.material, "#a16207"),
    spec.materialSpec,
    0.68,
    0.05
  );
  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      {spec.steps.map((st, idx) => (
        <mesh
          key={idx}
          position={[st.cx, st.cy, st.cz]}
          rotation={[0, st.rotationY, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[st.treadDepth, st.riserHeight, st.width]} />
          <meshStandardMaterial
            color={selected ? "#38bdf8" : mat.color}
            roughness={mat.roughness}
            metalness={mat.metalness}
            map={selected ? null : mat.map}
            bumpMap={selected ? null : mat.bumpMap}
            bumpScale={mat.bumpScale}
          />
        </mesh>
      ))}
    </group>
  );
}

function Roof3DMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: Roof3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const roofData = useMemo(() => {
    if (spec.pointsM.length < 3) return null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of spec.pointsM) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minZ) minZ = p.y;
      if (p.y > maxZ) maxZ = p.y;
    }
    minX -= spec.overhangM;
    maxX += spec.overhangM;
    minZ -= spec.overhangM;
    maxZ += spec.overhangM;
    const w = Math.max(0.5, maxX - minX);
    const d = Math.max(0.5, maxZ - minZ);
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const pitchRad = (spec.pitchDeg * Math.PI) / 180;
    const rise =
      spec.roofType === "flat"
        ? 0
        : Math.max(0.25, Math.min(4.5, (Math.min(w, d) / 2) * Math.tan(pitchRad)));

    return { minX, maxX, minZ, maxZ, w, d, cx, cz, rise };
  }, [spec]);

  const hw = (roofData?.w ?? 1) / 2;
  const hd = (roofData?.d ?? 1) / 2;
  const rise = roofData?.rise ?? 0.5;
  const ridgeAlongX = (roofData?.w ?? 1) >= (roofData?.d ?? 1);
  const hipInset = spec.roofType === "hip" ? Math.min(hw, hd) * 0.65 : 0;

  const rGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const rLenX = ridgeAlongX ? Math.max(0.1, hw - hipInset) : 0;
    const rLenZ = !ridgeAlongX ? Math.max(0.1, hd - hipInset) : 0;

    const fl: [number, number, number] = [-hw, 0, hd];
    const fr: [number, number, number] = [hw, 0, hd];
    const br: [number, number, number] = [hw, 0, -hd];
    const bl: [number, number, number] = [-hw, 0, -hd];
    const r1: [number, number, number] = ridgeAlongX
      ? [-rLenX, rise, 0]
      : [0, rise, rLenZ];
    const r2: [number, number, number] = ridgeAlongX
      ? [rLenX, rise, 0]
      : [0, rise, -rLenZ];

    const tris: number[] = [];
    const pushTri = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number]
    ) => {
      tris.push(...a, ...b, ...c);
    };

    if (ridgeAlongX) {
      pushTri(fl, fr, r2);
      pushTri(fl, r2, r1);
      pushTri(br, bl, r1);
      pushTri(br, r1, r2);
      pushTri(bl, fl, r1);
      pushTri(fr, br, r2);
    } else {
      pushTri(fr, br, r2);
      pushTri(fr, r2, r1);
      pushTri(bl, fl, r1);
      pushTri(bl, r1, r2);
      pushTri(fl, fr, r1);
      pushTri(br, bl, r2);
    }
    pushTri(fl, bl, br);
    pushTri(fl, br, fr);

    g.setAttribute("position", new THREE.Float32BufferAttribute(tris, 3));
    g.computeVertexNormals();
    return g;
  }, [hw, hd, rise, ridgeAlongX, hipInset]);

  if (!roofData) return null;
  const mat = resolveMaterialProps(
    getMatColor(spec.material, "#475569"),
    spec.materialSpec,
    0.85,
    0.04
  );

  if (spec.roofType === "flat" || spec.pitchDeg <= 1) {
    return (
      <mesh
        position={[roofData.cx, spec.elevationM + spec.thicknessM / 2, roofData.cz]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect(spec.sourceId);
        }}
      >
        <boxGeometry args={[roofData.w, spec.thicknessM, roofData.d]} />
        <meshStandardMaterial
          color={selected ? "#38bdf8" : mat.color}
          roughness={mat.roughness}
          metalness={mat.metalness}
          map={selected ? null : mat.map}
          bumpMap={selected ? null : mat.bumpMap}
          bumpScale={mat.bumpScale}
        />
      </mesh>
    );
  }

  if (spec.roofType === "shed") {
    const slopeAngle = Math.atan2(roofData.rise, roofData.d);
    const slopeLen = Math.hypot(roofData.rise, roofData.d);
    return (
      <mesh
        position={[roofData.cx, spec.elevationM + roofData.rise / 2, roofData.cz]}
        rotation={[slopeAngle, 0, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect(spec.sourceId);
        }}
      >
        <boxGeometry args={[roofData.w, spec.thicknessM, slopeLen]} />
        <meshStandardMaterial
          color={selected ? "#38bdf8" : mat.color}
          roughness={mat.roughness}
          metalness={mat.metalness}
          map={selected ? null : mat.map}
          bumpMap={selected ? null : mat.bumpMap}
          bumpScale={mat.bumpScale}
        />
      </mesh>
    );
  }

  return (
    <mesh
      geometry={rGeo}
      position={[roofData.cx, spec.elevationM, roofData.cz]}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      <meshStandardMaterial
        color={selected ? "#38bdf8" : mat.color}
        roughness={mat.roughness}
        metalness={mat.metalness}
        map={selected ? null : mat.map}
        bumpMap={selected ? null : mat.bumpMap}
        bumpScale={mat.bumpScale}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function Furniture3DMesh({
  spec,
  customModels,
  selected,
  onSelect,
}: {
  spec: Furniture3DSpec;
  customModels: CustomModelAsset[];
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const [customObj, setCustomObj] = useState<THREE.Object3D | null>(null);

  useEffect(() => {
    let active = true;
    if (!spec.customModelId) {
      setCustomObj(null);
      return;
    }
    const asset = customModels.find((m) => m.id === spec.customModelId);
    if (!asset) return;
    loadCustomAssetNormalized(asset)
      .then((obj) => {
        if (active) setCustomObj(obj);
      })
      .catch(() => {
        if (active) setCustomObj(null);
      });
    return () => {
      active = false;
    };
  }, [spec.customModelId, customModels]);

  const proceduralGroup = useMemo(() => {
    if (spec.customModelId) return null;
    return buildFurnitureThreeGroup(spec);
  }, [spec]);

  return (
    <group
      position={[spec.cx, spec.cy, spec.cz]}
      rotation={[0, spec.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      {customObj ? (
        <primitive
          object={customObj}
          scale={[spec.width, spec.height, spec.depth]}
        />
      ) : (
        proceduralGroup && <primitive object={proceduralGroup} />
      )}

      {selected && (
        <mesh position={[0, spec.height / 2, 0]}>
          <boxGeometry args={[spec.width + 0.04, spec.height + 0.04, spec.depth + 0.04]} />
          <meshBasicMaterial color="#38bdf8" wireframe />
        </mesh>
      )}
    </group>
  );
}

function FramingMember3DMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: FramingMember3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <mesh
      position={[spec.cx, spec.cy, spec.cz]}
      rotation={[spec.rotationX, spec.rotationY, spec.rotationZ]}
      castShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      <boxGeometry args={[spec.width, spec.height, spec.depth]} />
      <meshStandardMaterial
        color={selected ? "#38bdf8" : "#d97706"}
        roughness={0.78}
        metalness={0.04}
      />
    </mesh>
  );
}

function EnvironmentLightEffect({
  renderQuality,
  intensity,
}: {
  renderQuality: "draft" | "standard" | "realistic";
  intensity: number;
}) {
  const { gl, scene } = useThree();

  useEffect(() => {
    if (renderQuality === "draft" || intensity <= 0.01) {
      scene.environment = null;
      return;
    }

    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const target = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = target.texture;
    if ("environmentIntensity" in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity =
        intensity;
    }

    return () => {
      scene.environment = null;
      target.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, renderQuality, intensity]);

  return null;
}

function Light3DMesh({
  spec,
  selected,
  onSelect,
}: {
  spec: Light3DSpec;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <group
      position={[spec.cx, spec.cy, spec.cz]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec.sourceId);
      }}
    >
      {/* Physical fixture orb */}
      <mesh>
        <sphereGeometry args={[0.12, 14, 14]} />
        <meshStandardMaterial
          color={selected ? "#38bdf8" : spec.color}
          emissive={spec.isOn ? spec.color : "#000000"}
          emissiveIntensity={spec.isOn ? 1.4 : 0}
        />
      </mesh>
      {spec.isOn &&
        (spec.lightKind === "spot" ? (
          <spotLight
            color={spec.color}
            intensity={spec.intensity * 3}
            distance={spec.rangeM}
            angle={spec.coneAngleRad}
            penumbra={0.45}
            castShadow={spec.castShadow}
          />
        ) : (
          <pointLight
            color={spec.color}
            intensity={spec.intensity * 2.5}
            distance={spec.rangeM}
            decay={1.6}
            castShadow={spec.castShadow}
          />
        ))}
    </group>
  );
}

function DropPlaneHelper({
  floorElevationM,
  onBindCamera,
}: {
  floorElevationM: number;
  onBindCamera: (cam: THREE.Camera, dom: HTMLElement) => void;
}) {
  const { camera, gl } = useThree();
  useEffect(() => {
    onBindCamera(camera, gl.domElement);
  }, [camera, gl, onBindCamera, floorElevationM]);
  return null;
}

export function Viewport3D({ compact = false }: { compact?: boolean }) {
  const projectId = useCadStore((s) => s.projectId);
  const projectName = useCadStore((s) => s.projectName);
  const createdAt = useCadStore((s) => s.createdAt);
  const updatedAt = useCadStore((s) => s.updatedAt);
  const settings = useCadStore((s) => s.settings);
  const layers = useCadStore((s) => s.layers);
  const floors = useCadStore((s) => s.floors);
  const activeFloorId = useCadStore((s) => s.activeFloorId);
  const objects = useCadStore((s) => s.history.present);
  const customModels = useCadStore((s) => s.customModels);
  const viewport = useCadStore((s) => s.viewport);
  const showAllFloorsIn3D = useCadStore((s) => s.showAllFloorsIn3D);
  const selectedIds = useCadStore((s) => s.selectedIds);
  const camera3dProjection = useCadStore((s) => s.camera3dProjection);
  const camera3dPreset = useCadStore((s) => s.camera3dPreset);
  const camera3dTrigger = useCadStore((s) => s.camera3dTrigger);
  const gizmoMode = useCadStore((s) => s.gizmoMode);
  const walkthroughMode = useCadStore((s) => s.walkthroughMode);
  const walkthroughEyeHeightM = useCadStore((s) => s.walkthroughEyeHeightM);

  const setSelectedIds = useCadStore((s) => s.setSelectedIds);
  const setCamera3DProjection = useCadStore((s) => s.setCamera3DProjection);
  const setCamera3DPreset = useCadStore((s) => s.setCamera3DPreset);
  const setShowAllFloorsIn3D = useCadStore((s) => s.setShowAllFloorsIn3D);
  const setGizmoMode = useCadStore((s) => s.setGizmoMode);
  const setWalkthroughMode = useCadStore((s) => s.setWalkthroughMode);
  const setWalkthroughEyeHeight = useCadStore((s) => s.setWalkthroughEyeHeight);
  const placeCatalogFurnitureAt = useCadStore((s) => s.placeCatalogFurnitureAt);
  const placeCustomModelAt = useCadStore((s) => s.placeCustomModelAt);

  const orbitRef = useRef<OrbitControls | null>(null);
  const threeCamRef = useRef<{ cam: THREE.Camera; dom: HTMLElement } | null>(null);
  const [walkRoom, setWalkRoom] = useState<string | null>(null);

  const sceneSpec = useMemo(
    () =>
      buildBuilding3DSpec(
        {
          id: projectId,
          name: projectName,
          schemaVersion: 3,
          createdAt,
          updatedAt,
          settings,
          layers,
          floors,
          activeFloorId,
          objects,
          viewport,
        } as Parameters<typeof buildBuilding3DSpec>[0],
        showAllFloorsIn3D
      ),
    [
      projectId,
      projectName,
      createdAt,
      updatedAt,
      settings,
      layers,
      floors,
      activeFloorId,
      objects,
      viewport,
      showAllFloorsIn3D,
    ]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const mepClashes = useMemo(
    () => detectMepClashes(objects, activeFloorId),
    [objects, activeFloorId]
  );
  const selectedSingle =
    selectedIds.length === 1
      ? objects.find((o) => o.id === selectedIds[0]) ?? null
      : null;

  const activeFloor = floors.find((f) => f.id === activeFloorId) ?? floors[0];
  const activeFloorElevM = (activeFloor?.elevationMm ?? 0) * MM_TO_M;

  const lighting = settings.lighting;
  const azRad = (lighting.sunAzimuthDeg * Math.PI) / 180;
  const elRad = (lighting.sunElevationDeg * Math.PI) / 180;
  const sunDist = 26;
  const sunPos: [number, number, number] = [
    sunDist * Math.cos(elRad) * Math.sin(azRad),
    Math.max(1.5, sunDist * Math.sin(elRad)),
    sunDist * Math.cos(elRad) * Math.cos(azRad),
  ];

  const skyBg =
    lighting.timeOfDay === "night"
      ? "#050811"
      : lighting.timeOfDay === "sunset"
      ? "#1b1420"
      : "#0c131f";

  const handleSelect3D = (sourceId: string) => {
    if (walkthroughMode) return;
    setSelectedIds([sourceId]);
  };

  const handleDrop3D = (e: React.DragEvent<HTMLDivElement>) => {
    const catalogId = e.dataTransfer.getData("application/housecraft-furniture");
    const customId = e.dataTransfer.getData(
      "application/housecraft-custom-model"
    );
    if ((!catalogId && !customId) || !threeCamRef.current) return;
    e.preventDefault();

    const { cam, dom } = threeCamRef.current;
    const rect = dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, cam);
    const floorPlane = new THREE.Plane(
      new THREE.Vector3(0, 1, 0),
      -activeFloorElevM
    );
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(floorPlane, hit)) {
      const worldPt = { x: hit.x * M_TO_MM, y: hit.z * M_TO_MM };
      if (customId) placeCustomModelAt(customId, worldPt);
      else placeCatalogFurnitureAt(catalogId, worldPt, { snapToWall: !e.altKey });
    }
  };

  return (
    <div
      className="relative flex-1 bg-cad-canvas overflow-hidden select-none min-w-0"
      data-testid="viewport-3d"
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes("application/housecraft-furniture") ||
          e.dataTransfer.types.includes("application/housecraft-custom-model")
        ) {
          e.preventDefault();
        }
      }}
      onDrop={handleDrop3D}
    >
      {/* Top 3D Controls Overlay */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 bg-cad-panel/90 border border-cad-borderBright rounded-md px-2 py-1.5 text-[11px] shadow-lg pointer-events-auto">
          <span className="font-semibold text-sky-400 pr-1.5 border-r border-cad-border">
            3D Studio
          </span>

          {!walkthroughMode && (
            <>
              {(["iso", "top", "front", "side"] as Camera3DPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCamera3DPreset(p)}
                  className={`px-2 py-0.5 rounded uppercase text-[10px] font-medium transition-colors ${
                    camera3dPreset === p
                      ? "bg-sky-500 text-slate-950 font-semibold"
                      : "bg-cad-bg text-cad-muted hover:text-cad-text border border-cad-border"
                  }`}
                >
                  {p}
                </button>
              ))}

              <div className="h-3.5 w-px bg-cad-border mx-0.5" />

              <button
                type="button"
                onClick={() =>
                  setCamera3DProjection(
                    camera3dProjection === "perspective"
                      ? "orthographic"
                      : "perspective"
                  )
                }
                className="px-2 py-0.5 rounded bg-cad-bg hover:bg-[#1f2937] border border-cad-border text-cad-text text-[10px] font-medium"
              >
                {camera3dProjection === "perspective"
                  ? "Perspective"
                  : "Orthographic"}
              </button>

              {!compact && (
                <button
                  type="button"
                  onClick={() => setShowAllFloorsIn3D(!showAllFloorsIn3D)}
                  className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                    showAllFloorsIn3D
                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                      : "bg-cad-bg border-cad-border text-cad-muted"
                  }`}
                >
                  {showAllFloorsIn3D ? "All Floors" : "Active Floor"}
                </button>
              )}
            </>
          )}

          {/* Walkthrough Toggle */}
          <button
            type="button"
            onClick={() => setWalkthroughMode(!walkthroughMode)}
            className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold transition-colors ${
              walkthroughMode
                ? "bg-amber-500 text-slate-950 border-amber-400"
                : "bg-cad-bg hover:bg-[#1f2937] border-cad-border text-amber-300"
            }`}
          >
            <Footprints className="w-3 h-3" />
            <span>{walkthroughMode ? "Exit Walkthrough" : "Walkthrough"}</span>
          </button>
        </div>

        {/* 3D Gizmo Toolbar (visible when an object is selected in 3D) */}
        {!walkthroughMode && selectedSingle && (
          <div className="flex items-center gap-1 bg-cad-panel/90 border border-sky-500/40 rounded-md px-2 py-1 text-[11px] shadow-lg pointer-events-auto">
            <span className="text-[10px] text-cad-muted pr-1">Gizmo:</span>
            <button
              type="button"
              onClick={() => setGizmoMode("translate")}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
                gizmoMode === "translate"
                  ? "bg-sky-500 text-slate-950 font-semibold"
                  : "text-cad-muted hover:text-cad-text"
              }`}
            >
              <Move className="w-3 h-3" /> Move
            </button>
            <button
              type="button"
              onClick={() => setGizmoMode("rotate")}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
                gizmoMode === "rotate"
                  ? "bg-sky-500 text-slate-950 font-semibold"
                  : "text-cad-muted hover:text-cad-text"
              }`}
            >
              <RotateCw className="w-3 h-3" /> Rotate
            </button>
            <button
              type="button"
              onClick={() => setGizmoMode("scale")}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
                gizmoMode === "scale"
                  ? "bg-sky-500 text-slate-950 font-semibold"
                  : "text-cad-muted hover:text-cad-text"
              }`}
            >
              <Maximize className="w-3 h-3" /> Resize
            </button>
          </div>
        )}
      </div>

      {/* Walkthrough HUD Overlay */}
      {walkthroughMode && (
        <div className="absolute bottom-10 left-3 z-10 bg-cad-panel/95 border border-amber-400/50 rounded-md px-3 py-2 text-xs space-y-1.5 shadow-xl max-w-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold text-amber-300">
              First-Person Walkthrough
            </span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
              {walkRoom ?? "Exterior"}
            </span>
          </div>
          <div className="text-[11px] text-cad-muted">
            Move: <kbd className="text-cad-text">WASD</kbd> / Arrows · Look: Drag mouse
          </div>
          <div className="flex items-center gap-2 text-[10px] text-cad-muted">
            <span>Eye Height ({walkthroughEyeHeightM.toFixed(2)}m)</span>
            <input
              type="range"
              min={1.2}
              max={2.0}
              step={0.05}
              value={walkthroughEyeHeightM}
              onChange={(e) => setWalkthroughEyeHeight(Number(e.target.value))}
              className="flex-1"
            />
          </div>
        </div>
      )}

      {/* Stats Badge */}
      <div className="absolute bottom-3 left-3 z-10 pointer-events-none text-[10px] font-mono-tabular text-cad-muted bg-cad-panel/80 border border-cad-border rounded px-2 py-0.5">
        {sceneSpec.wallBoxes.length} wall segs · {sceneSpec.doors.length} doors ·{" "}
        {sceneSpec.windows.length} windows · {sceneSpec.furniture.length} furniture ·{" "}
        {lighting.renderQuality}
      </div>

      <Canvas
        id="housecraft-3d-canvas"
        key={`${camera3dProjection}_${walkthroughMode ? "walk" : "orbit"}`}
        shadows={lighting.shadowsEnabled && lighting.renderQuality !== "draft"}
        gl={{
          preserveDrawingBuffer: true,
          antialias: lighting.renderQuality !== "draft",
          toneMapping:
            lighting.renderQuality === "realistic"
              ? THREE.ACESFilmicToneMapping
              : THREE.NoToneMapping,
        }}
        orthographic={!walkthroughMode && camera3dProjection === "orthographic"}
        camera={
          !walkthroughMode && camera3dProjection === "orthographic"
            ? { position: [12, 10, 12], zoom: 45, near: -100, far: 200 }
            : { position: [11, 9, 11], fov: 50, near: 0.1, far: 500 }
        }
        onPointerMissed={() => {
          if (!walkthroughMode) setSelectedIds([]);
        }}
      >
        <color attach="background" args={[skyBg]} />
        <EnvironmentLightEffect
          renderQuality={lighting.renderQuality}
          intensity={lighting.environmentIntensity ?? 0.75}
        />
        <ambientLight intensity={lighting.ambientIntensity} />
        <directionalLight
          position={sunPos}
          intensity={lighting.sunIntensity}
          color={lighting.timeOfDay === "sunset" ? "#fdba74" : "#ffffff"}
          castShadow={lighting.shadowsEnabled && lighting.renderQuality !== "draft"}
          shadow-mapSize-width={lighting.renderQuality === "realistic" ? 2048 : 1024}
          shadow-mapSize-height={lighting.renderQuality === "realistic" ? 2048 : 1024}
        />
        <directionalLight position={[-12, 8, -10]} intensity={0.25} />
        <gridHelper args={[60, 60, "#334155", "#172030"]} />

        <DropPlaneHelper
          floorElevationM={activeFloorElevM}
          onBindCamera={(cam, dom) => {
            threeCamRef.current = { cam, dom };
          }}
        />

        <CameraAndControls
          projection={camera3dProjection}
          preset={camera3dPreset}
          trigger={camera3dTrigger}
          orbitRef={orbitRef}
          walkthroughMode={walkthroughMode}
        />

        {walkthroughMode && (
          <WalkthroughController
            eyeHeightM={walkthroughEyeHeightM}
            onRoomChange={setWalkRoom}
          />
        )}

        {!walkthroughMode && (
          <SelectionGizmo3D
            selectedObj={selectedSingle}
            floorElevationM={activeFloorElevM}
            gizmoMode={gizmoMode}
            orbitRef={orbitRef}
          />
        )}

        {sceneSpec.slabs.map((slab) => (
          <PolygonSlab3DMesh
            key={slab.id}
            spec={slab}
            selected={selectedSet.has(slab.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.wallBoxes.map((wb) => (
          <WallSegmentMesh
            key={wb.id}
            spec={wb}
            selected={selectedSet.has(wb.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.beams.map((bm) => (
          <WallSegmentMesh
            key={bm.id}
            spec={bm}
            selected={selectedSet.has(bm.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.columns.map((col) => (
          <Column3DMesh
            key={col.id}
            spec={col}
            selected={selectedSet.has(col.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.doors.map((door) => (
          <Door3DMesh
            key={door.id}
            spec={door}
            selected={selectedSet.has(door.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.windows.map((win) => (
          <Window3DMesh
            key={win.id}
            spec={win}
            selected={selectedSet.has(win.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.stairs.map((stair) => (
          <Stair3DMesh
            key={stair.id}
            spec={stair}
            selected={selectedSet.has(stair.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.roofs.map((roof) => (
          <Roof3DMesh
            key={roof.id}
            spec={roof}
            selected={selectedSet.has(roof.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.roofFraming.map((fm) => (
          <FramingMember3DMesh
            key={fm.id}
            spec={fm}
            selected={selectedSet.has(fm.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.mepBoxes.map((mb) => (
          <WallSegmentMesh
            key={mb.id}
            spec={mb}
            selected={selectedSet.has(mb.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {mepClashes.map((cl) => (
          <mesh
            key={cl.id}
            position={[
              cl.point.x * MM_TO_M,
              activeFloorElevM + cl.elevationMm * MM_TO_M,
              cl.point.y * MM_TO_M,
            ]}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedIds([cl.objectAId, cl.objectBId]);
            }}
          >
            <sphereGeometry args={[0.14, 16, 16]} />
            <meshStandardMaterial
              color={cl.severity === "high" ? "#ef4444" : "#f59e0b"}
              emissive={cl.severity === "high" ? "#ef4444" : "#f59e0b"}
              emissiveIntensity={1.6}
              transparent
              opacity={0.88}
            />
          </mesh>
        ))}

        {sceneSpec.furniture.map((furn) => (
          <Furniture3DMesh
            key={furn.id}
            spec={furn}
            customModels={customModels}
            selected={selectedSet.has(furn.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}

        {sceneSpec.lights.map((lt) => (
          <Light3DMesh
            key={lt.id}
            spec={lt}
            selected={selectedSet.has(lt.sourceId)}
            onSelect={handleSelect3D}
          />
        ))}
      </Canvas>
    </div>
  );
}
