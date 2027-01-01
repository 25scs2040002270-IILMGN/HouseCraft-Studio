"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCadStore } from "@/store/useCadStore";
import {
  BASE_ZOOM_PX_PER_MM,
  computeRulerTicks,
  getViewportWorldBounds,
  panByScreenDelta,
  screenToWorld,
  worldToScreen,
  zoomAtScreenPoint,
} from "@/engine/coordinates";
import {
  angleDegrees,
  boundingBoxFromPoints,
  detectObjectCollisions,
  distance,
  getBeamCorners,
  getColumnCorners,
  getDimensionLineEndpoints,
  getFurnitureCorners,
  getObjectBoundingBox,
  getRectangleCorners,
  getStaircaseCorners,
  mergeBoundingBoxes,
  normalizeAngle,
  polygonArea,
  polygonCentroid,
  resizeObjectByHandle,
  rotateObject,
  translateObject,
} from "@/engine/geometry";
import { applyOrthoConstraint, findSnapPoint } from "@/engine/snapping";
import { selectObjectAtPoint, selectObjectsInMarquee } from "@/engine/selection";
import { formatArea, formatDimension } from "@/engine/units";
import { getDefaultStyleForType, generateId } from "@/engine/defaults";
import {
  computeJoinedWallPolygons,
  computeWallSolidSpans,
  findNearestHostWall,
  getWallBasis,
  getWallOpenings,
  projectPointOntoWall,
} from "@/engine/walls";
import { detectMepClashes, getMepCatalogItem } from "@/engine/mep";
import type {
  BoundingBox,
  CadObject,
  DoorObject,
  Point2D,
  ResizeHandle,
  SnapType,
  WallObject,
  WindowObject,
} from "@/types/cad";

type InteractionState =
  | { kind: "none" }
  | { kind: "pan"; lastScreen: Point2D }
  | { kind: "marquee"; startWorld: Point2D; currentWorld: Point2D }
  | {
      kind: "move";
      startWorld: Point2D;
      snapshot: CadObject[];
      moved: boolean;
      openingId?: string;
    }
  | {
      kind: "resize";
      objectId: string;
      handle: ResizeHandle;
      snapshot: CadObject[];
      resized: boolean;
    }
  | {
      kind: "rotate";
      pivot: Point2D;
      startAngle: number;
      snapshot: CadObject[];
      rotated: boolean;
    };

export function CadCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<InteractionState>({ kind: "none" });
  const [spacePressed, setSpacePressed] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{
    start: Point2D;
    end: Point2D;
  } | null>(null);
  const [liveAngleDelta, setLiveAngleDelta] = useState<number | null>(null);
  const [hoveredHostWallId, setHoveredHostWallId] = useState<string | null>(
    null
  );

  const viewport = useCadStore((s) => s.viewport);
  const settings = useCadStore((s) => s.settings);
  const layers = useCadStore((s) => s.layers);
  const floors = useCadStore((s) => s.floors);
  const activeFloorId = useCadStore((s) => s.activeFloorId);
  const allObjects = useCadStore((s) => s.history.present);
  const activeTool = useCadStore((s) => s.activeTool);
  const selectedIds = useCadStore((s) => s.selectedIds);
  const hoveredId = useCadStore((s) => s.hoveredId);
  const cursorWorld = useCadStore((s) => s.cursorWorld);
  const activeSnap = useCadStore((s) => s.activeSnap);
  const draft = useCadStore((s) => s.draft);

  const setViewportSize = useCadStore((s) => s.setViewportSize);
  const setViewport = useCadStore((s) => s.setViewport);
  const setCursorWorld = useCadStore((s) => s.setCursorWorld);
  const setSelectedIds = useCadStore((s) => s.setSelectedIds);
  const toggleSelectId = useCadStore((s) => s.toggleSelectId);
  const setHoveredId = useCadStore((s) => s.setHoveredId);
  const addObject = useCadStore((s) => s.addObject);
  const deleteObjectById = useCadStore((s) => s.deleteObjectById);
  const setObjectsWithoutHistory = useCadStore(
    (s) => s.setObjectsWithoutHistory
  );
  const commitObjectsWithHistory = useCadStore(
    (s) => s.commitObjectsWithHistory
  );
  const splitWallAt = useCadStore((s) => s.splitWallAt);
  const extendWallAt = useCadStore((s) => s.extendWallAt);
  const trimWallAt = useCadStore((s) => s.trimWallAt);
  const offsetWallAt = useCadStore((s) => s.offsetWallAt);
  const setDraftPoints = useCadStore((s) => s.setDraftPoints);
  const setDraftPreview = useCadStore((s) => s.setDraftPreview);
  const setDraftMeasurement = useCadStore((s) => s.setDraftMeasurement);
  const setNumericInput = useCadStore((s) => s.setNumericInput);
  const commitNumericDraft = useCadStore((s) => s.commitNumericDraft);
  const finalizePolylineOrRoomDraft = useCadStore(
    (s) => s.finalizePolylineOrRoomDraft
  );
  const clearDraft = useCadStore((s) => s.clearDraft);
  const setContextMenu = useCadStore((s) => s.setContextMenu);
  const showToast = useCadStore((s) => s.showToast);
  const activeCatalogItemId = useCadStore((s) => s.activeCatalogItemId);
  const activeCustomModelId = useCadStore((s) => s.activeCustomModelId);
  const activeLightKind = useCadStore((s) => s.activeLightKind);
  const activeMepKind = useCadStore((s) => s.activeMepKind);
  const placeCatalogFurnitureAt = useCadStore(
    (s) => s.placeCatalogFurnitureAt
  );
  const placeCustomModelAt = useCadStore((s) => s.placeCustomModelAt);
  const placeLightAt = useCadStore((s) => s.placeLightAt);
  const placeMepFixtureAt = useCadStore((s) => s.placeMepFixtureAt);
  const finalizeMepRun = useCadStore((s) => s.finalizeMepRun);

  const rulerOffset = settings.showRulers ? 24 : 0;

  const layerMap = useMemo(
    () => new Map(layers.map((l) => [l.id, l])),
    [layers]
  );

  // Active floor visible objects
  const visibleFloorObjects = useMemo(
    () =>
      allObjects.filter((o) => {
        if (o.floorId !== activeFloorId || !o.visible) return false;
        const layer = layerMap.get(o.layerId);
        return layer ? layer.visible : true;
      }),
    [allObjects, activeFloorId, layerMap]
  );

  const floorWalls = useMemo(
    () =>
      visibleFloorObjects.filter((o): o is WallObject => o.type === "wall"),
    [visibleFloorObjects]
  );

  // Faint underlay of the floor immediately below (for multi-floor wall alignment)
  const belowFloorWalls = useMemo(() => {
    const activeFloor = floors.find((f) => f.id === activeFloorId);
    if (!activeFloor) return [];
    const lowerFloors = floors
      .filter((f) => f.order < activeFloor.order && f.visible)
      .sort((a, b) => b.order - a.order);
    const below = lowerFloors[0];
    if (!below) return [];
    return allObjects.filter(
      (o): o is WallObject =>
        o.type === "wall" && o.floorId === below.id && o.visible
    );
  }, [floors, activeFloorId, allObjects]);

  // Joined miter wall corner polygons
  const joinedWallPolys = useMemo(
    () => computeJoinedWallPolygons(floorWalls),
    [floorWalls]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setViewportSize(
        Math.max(100, Math.floor(rect.width - rulerOffset)),
        Math.max(100, Math.floor(rect.height - rulerOffset))
      );
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rulerOffset, setViewportSize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const getLocalScreenPoint = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const rect = containerRef.current?.getBoundingClientRect();
      const safeX = Number.isFinite(clientX) ? clientX : 0;
      const safeY = Number.isFinite(clientY) ? clientY : 0;
      if (!rect) return { x: safeX, y: safeY };
      return {
        x: safeX - rect.left - rulerOffset,
        y: safeY - rect.top - rulerOffset,
      };
    },
    [rulerOffset]
  );

  const computeSnappedPoint = useCallback(
    (
      screenPt: Point2D,
      shiftKey: boolean,
      anchorForOrtho?: Point2D,
      excludeIds?: Set<string>
    ) => {
      let rawWorld = screenToWorld(screenPt, viewport);
      if ((settings.orthoEnabled || shiftKey) && anchorForOrtho) {
        rawWorld = applyOrthoConstraint(anchorForOrtho, rawWorld);
      }
      const snap = findSnapPoint(
        rawWorld,
        visibleFloorObjects,
        settings,
        viewport.zoom,
        {
          excludeObjectIds: excludeIds,
          extraPoints: draft.points,
        }
      );
      return { rawWorld, snap };
    },
    [viewport, settings, visibleFloorObjects, draft.points]
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const screenPt = getLocalScreenPoint(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setViewport((prev) => zoomAtScreenPoint(prev, screenPt, factor));
    },
    [getLocalScreenPoint, setViewport]
  );

  const activeFloorHeight =
    floors.find((f) => f.id === activeFloorId)?.heightMm ??
    settings.defaultWallHeightMm;

  const finishDrawingSegment = useCallback(
    (p1: Point2D, p2: Point2D) => {
      if (distance(p1, p2) < 5) return;
      if (activeTool === "line") {
        addObject({
          id: generateId("line"),
          type: "line",
          name: "Line",
          layerId: "layer_arch",
          floorId: activeFloorId,
          visible: true,
          locked: false,
          rotation: 0,
          style: getDefaultStyleForType("line"),
          metadata: {},
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
        });
      } else if (activeTool === "wall") {
        addObject({
          id: generateId("wall"),
          type: "wall",
          name: "Wall",
          layerId: "layer_walls",
          floorId: activeFloorId,
          visible: true,
          locked: false,
          rotation: 0,
          style: getDefaultStyleForType("wall"),
          metadata: {},
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          thickness: settings.defaultWallThicknessMm,
          height: activeFloorHeight,
          wallType: "exterior",
          material: "brick",
          alignment: "center",
        });
      } else if (activeTool === "beam") {
        addObject({
          id: generateId("beam"),
          type: "beam",
          name: "Beam",
          layerId: "layer_beams",
          floorId: activeFloorId,
          visible: true,
          locked: false,
          rotation: 0,
          style: getDefaultStyleForType("beam"),
          metadata: {},
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          width: 250,
          depth: 350,
          elevationMm: activeFloorHeight - 350,
          material: "concrete",
        });
      } else if (activeTool === "dimension") {
        addObject({
          id: generateId("dim"),
          type: "dimension",
          name: "Dimension",
          layerId: "layer_dims",
          floorId: activeFloorId,
          visible: true,
          locked: false,
          rotation: 0,
          style: getDefaultStyleForType("dimension"),
          metadata: {},
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          offset: -300,
        });
      } else if (activeTool === "measure") {
        setDraftMeasurement({
          p1,
          p2,
          distanceMm: distance(p1, p2),
        });
        setDraftPoints([]);
        setDraftPreview(null);
        return;
      }
      clearDraft();
    },
    [
      activeFloorHeight,
      activeFloorId,
      activeTool,
      addObject,
      clearDraft,
      setDraftMeasurement,
      setDraftPoints,
      setDraftPreview,
      settings.defaultWallThicknessMm,
    ]
  );

  const isObjLocked = useCallback(
    (obj: CadObject) => {
      const layer = layerMap.get(obj.layerId);
      return obj.locked || Boolean(layer?.locked);
    },
    [layerMap]
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    setContextMenu(null);
    const screenPt = getLocalScreenPoint(e.clientX, e.clientY);

    if (
      e.button === 1 ||
      (e.button === 0 && (spacePressed || activeTool === "pan"))
    ) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      interactionRef.current = {
        kind: "pan",
        lastScreen: { x: e.clientX, y: e.clientY },
      };
      return;
    }

    if (e.button !== 0) return;

    const currentDraft = useCadStore.getState().draft;
    const anchor =
      currentDraft.points.length > 0
        ? currentDraft.points[currentDraft.points.length - 1]
        : undefined;
    const { rawWorld, snap } = computeSnappedPoint(screenPt, e.shiftKey, anchor);
    const pt = snap.point;

    // Eraser tool
    if (activeTool === "eraser") {
      const tolMm = 10 / Math.max(viewport.zoom, 1e-4);
      const hit = selectObjectAtPoint(
        visibleFloorObjects,
        rawWorld,
        tolMm,
        allObjects
      );
      if (hit) {
        deleteObjectById(hit.id);
      }
      return;
    }

    // Wall editing tools
    if (
      activeTool === "wall-split" ||
      activeTool === "wall-trim" ||
      activeTool === "wall-extend" ||
      activeTool === "wall-offset"
    ) {
      const tolMm = Math.max(150, 14 / Math.max(viewport.zoom, 1e-4));
      const nearest = findNearestHostWall(floorWalls, rawWorld, tolMm);
      if (!nearest) {
        showToast("Click directly on a wall.", "info");
        return;
      }
      if (activeTool === "wall-split") {
        splitWallAt(nearest.wall.id, rawWorld);
      } else if (activeTool === "wall-trim") {
        trimWallAt(nearest.wall.id, rawWorld);
      } else if (activeTool === "wall-extend") {
        extendWallAt(nearest.wall.id, rawWorld);
      } else if (activeTool === "wall-offset") {
        offsetWallAt(
          nearest.wall.id,
          Math.max(600, settings.gridSpacingMm * 4),
          rawWorld
        );
      }
      return;
    }

    // Door & Window host-wall attachment tools
    if (activeTool === "door" || activeTool === "window") {
      const tolMm = Math.max(250, 20 / Math.max(viewport.zoom, 1e-4));
      const nearest = findNearestHostWall(floorWalls, rawWorld, tolMm);
      if (!nearest) {
        showToast(
          `Hover over a wall to attach a ${activeTool}.`,
          "info"
        );
        return;
      }
      if (activeTool === "door") {
        const door: DoorObject = {
          id: generateId("door"),
          type: "door",
          name: "Door",
          layerId: "layer_doors",
          floorId: activeFloorId,
          visible: true,
          locked: false,
          rotation: 0,
          style: getDefaultStyleForType("door"),
          metadata: {},
          wallId: nearest.wall.id,
          offsetRatio: nearest.offsetRatio,
          width: 914.4, // 3 ft
          height: 2133.6, // 7 ft
          doorStyle: "single",
          swingDirection: "left-in",
        };
        addObject(door);
        setSelectedIds([door.id]);
      } else {
        const win: WindowObject = {
          id: generateId("win"),
          type: "window",
          name: "Window",
          layerId: "layer_windows",
          floorId: activeFloorId,
          visible: true,
          locked: false,
          rotation: 0,
          style: getDefaultStyleForType("window"),
          metadata: {},
          wallId: nearest.wall.id,
          offsetRatio: nearest.offsetRatio,
          width: 1219.2, // 4 ft
          height: 1219.2, // 4 ft
          sillHeight: 914.4, // 3 ft
          windowStyle: "casement",
          paneCount: 2,
        };
        addObject(win);
        setSelectedIds([win.id]);
      }
      return;
    }

    // 1-click placement for Column and Staircase
    if (activeTool === "column") {
      const colId = generateId("col");
      addObject({
        id: colId,
        type: "column",
        name: "Column",
        layerId: "layer_columns",
        floorId: activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("column"),
        metadata: {},
        cx: pt.x,
        cy: pt.y,
        width: 300,
        depth: 300,
        height: activeFloorHeight,
        shape: "rectangular",
        material: "concrete",
      });
      setSelectedIds([colId]);
      return;
    }

    if (activeTool === "staircase") {
      const stairId = generateId("stair");
      addObject({
        id: stairId,
        type: "staircase",
        name: "Staircase",
        layerId: "layer_staircases",
        floorId: activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("staircase"),
        metadata: {},
        x: pt.x,
        y: pt.y,
        width: 1000,
        runLength: 3600,
        totalHeight: activeFloorHeight,
        stepCount: 15,
        stairType: "straight",
        material: "wood",
      });
      setSelectedIds([stairId]);
      return;
    }

    if (activeTool === "furniture") {
      if (activeCustomModelId) {
        placeCustomModelAt(activeCustomModelId, pt);
      } else {
        placeCatalogFurnitureAt(activeCatalogItemId, pt, {
          snapToWall: !e.altKey,
        });
      }
      return;
    }

    if (activeTool === "light") {
      placeLightAt(activeLightKind, pt);
      return;
    }

    if (activeTool === "mep") {
      const cat = getMepCatalogItem(activeMepKind);
      if (!cat.isLinear) {
        placeMepFixtureAt(activeMepKind, pt);
        return;
      }
      const curDraft = useCadStore.getState().draft;
      if (curDraft.points.length === 0) {
        setDraftPoints([pt]);
        setDraftPreview(pt);
        setNumericInput("");
      } else {
        const last = curDraft.points[curDraft.points.length - 1];
        if (distance(last, pt) > 5) {
          setDraftPoints([...curDraft.points, pt]);
        }
      }
      return;
    }

    // Select tool
    if (activeTool === "select") {
      const tolMm = 10 / Math.max(viewport.zoom, 1e-4);
      const hit = selectObjectAtPoint(
        visibleFloorObjects,
        rawWorld,
        tolMm,
        allObjects
      );

      if (hit) {
        if (e.shiftKey) {
          toggleSelectId(hit.id);
          return;
        }
        if (!selectedIds.includes(hit.id)) {
          setSelectedIds([hit.id]);
        }
        if (isObjLocked(hit)) return;

        e.currentTarget.setPointerCapture(e.pointerId);
        const isOpening = hit.type === "door" || hit.type === "window";
        interactionRef.current = {
          kind: "move",
          startWorld: pt,
          snapshot: structuredClone(allObjects),
          moved: false,
          openingId: isOpening ? hit.id : undefined,
        };
      } else {
        if (!e.shiftKey) setSelectedIds([]);
        e.currentTarget.setPointerCapture(e.pointerId);
        interactionRef.current = {
          kind: "marquee",
          startWorld: rawWorld,
          currentWorld: rawWorld,
        };
        setMarqueeBox({ start: rawWorld, end: rawWorld });
      }
      return;
    }

    // 2-point Drawing tools
    if (
      activeTool === "line" ||
      activeTool === "wall" ||
      activeTool === "beam" ||
      activeTool === "dimension" ||
      activeTool === "measure"
    ) {
      if (currentDraft.points.length === 0) {
        setDraftMeasurement(null);
        setDraftPoints([pt]);
        setDraftPreview(pt);
      } else {
        finishDrawingSegment(currentDraft.points[0], pt);
      }
      return;
    }

    if (activeTool === "rectangle") {
      if (currentDraft.points.length === 0) {
        setDraftPoints([pt]);
        setDraftPreview(pt);
      } else {
        const p0 = currentDraft.points[0];
        const x = Math.min(p0.x, pt.x);
        const y = Math.min(p0.y, pt.y);
        const w = Math.abs(pt.x - p0.x);
        const h = Math.abs(pt.y - p0.y);
        if (w >= 5 && h >= 5) {
          addObject({
            id: generateId("rect"),
            type: "rectangle",
            name: "Rectangle",
            layerId: "layer_arch",
            floorId: activeFloorId,
            visible: true,
            locked: false,
            rotation: 0,
            style: getDefaultStyleForType("rectangle"),
            metadata: {},
            x,
            y,
            width: w,
            height: h,
          });
        }
        clearDraft();
      }
      return;
    }

    if (activeTool === "circle") {
      if (currentDraft.points.length === 0) {
        setDraftPoints([pt]);
        setDraftPreview(pt);
      } else {
        const center = currentDraft.points[0];
        const radius = distance(center, pt);
        if (radius >= 5) {
          addObject({
            id: generateId("circ"),
            type: "circle",
            name: "Circle",
            layerId: "layer_arch",
            floorId: activeFloorId,
            visible: true,
            locked: false,
            rotation: 0,
            style: getDefaultStyleForType("circle"),
            metadata: {},
            cx: center.x,
            cy: center.y,
            radius,
          });
        }
        clearDraft();
      }
      return;
    }

    // Polygon tools: Polyline, Room, Slab, Balcony, Ceiling, Roof
    if (
      activeTool === "polyline" ||
      activeTool === "room" ||
      activeTool === "slab" ||
      activeTool === "balcony" ||
      activeTool === "ceiling" ||
      activeTool === "roof"
    ) {
      if (currentDraft.points.length >= 3) {
        const first = currentDraft.points[0];
        const closeThresholdMm = 14 / Math.max(viewport.zoom, 1e-4);
        if (distance(pt, first) <= closeThresholdMm) {
          if (activeTool === "polyline") {
            addObject({
              id: generateId("poly"),
              type: "polyline",
              name: "Closed Polyline",
              layerId: "layer_arch",
              floorId: activeFloorId,
              visible: true,
              locked: false,
              rotation: 0,
              style: getDefaultStyleForType("polyline"),
              metadata: {},
              points: currentDraft.points,
              closed: true,
            });
            clearDraft();
          } else {
            finalizePolylineOrRoomDraft();
          }
          return;
        }
      }
      const last = currentDraft.points[currentDraft.points.length - 1];
      if (!last || distance(last, pt) > 1) {
        setDraftPoints([...currentDraft.points, pt]);
        setDraftPreview(pt);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const screenPt = getLocalScreenPoint(e.clientX, e.clientY);
    const interaction = interactionRef.current;

    if (interaction.kind === "pan") {
      const dx = e.clientX - interaction.lastScreen.x;
      const dy = e.clientY - interaction.lastScreen.y;
      interaction.lastScreen = { x: e.clientX, y: e.clientY };
      setViewport((prev) => panByScreenDelta(prev, dx, dy));
      return;
    }

    const currentDraft = useCadStore.getState().draft;
    const anchor =
      currentDraft.points.length > 0
        ? currentDraft.points[currentDraft.points.length - 1]
        : undefined;
    const excludeSet =
      interaction.kind === "move"
        ? new Set(selectedIds)
        : interaction.kind === "resize"
        ? new Set([interaction.objectId])
        : undefined;

    const { rawWorld, snap } = computeSnappedPoint(
      screenPt,
      e.shiftKey,
      anchor,
      excludeSet
    );
    setCursorWorld(snap.point, snap);

    if (interaction.kind === "marquee") {
      interaction.currentWorld = rawWorld;
      setMarqueeBox({ start: interaction.startWorld, end: rawWorld });
      return;
    }

    if (interaction.kind === "move") {
      if (interaction.openingId) {
        // Slide door/window along host wall or transfer to nearby host wall
        const tolMm = Math.max(300, 24 / Math.max(viewport.zoom, 1e-4));
        const nearest = findNearestHostWall(floorWalls, rawWorld, tolMm);
        if (nearest) {
          interaction.moved = true;
          const next = interaction.snapshot.map((obj) =>
            obj.id === interaction.openingId &&
            (obj.type === "door" || obj.type === "window")
              ? {
                  ...obj,
                  wallId: nearest.wall.id,
                  offsetRatio: nearest.offsetRatio,
                }
              : obj
          );
          setObjectsWithoutHistory(next);
        }
        return;
      }

      const dx = snap.point.x - interaction.startWorld.x;
      const dy = snap.point.y - interaction.startWorld.y;
      if (Math.hypot(dx, dy) > 1e-3) interaction.moved = true;
      const selSet = new Set(selectedIds);
      const next = interaction.snapshot.map((obj) =>
        selSet.has(obj.id) && !isObjLocked(obj)
          ? translateObject(obj, dx, dy)
          : obj
      );
      setObjectsWithoutHistory(next);
      return;
    }

    if (interaction.kind === "resize") {
      interaction.resized = true;
      const next = interaction.snapshot.map((obj) =>
        obj.id === interaction.objectId
          ? resizeObjectByHandle(obj, interaction.handle, snap.point)
          : obj
      );
      setObjectsWithoutHistory(next);
      return;
    }

    if (interaction.kind === "rotate") {
      const currentAngle = angleDegrees(interaction.pivot, rawWorld);
      let delta = currentAngle - interaction.startAngle;
      if (e.shiftKey) {
        delta = Math.round(delta / 15) * 15;
      }
      interaction.rotated = true;
      setLiveAngleDelta(delta);
      const selSet = new Set(selectedIds);
      const next = interaction.snapshot.map((obj) =>
        selSet.has(obj.id) && !isObjLocked(obj)
          ? rotateObject(obj, delta, interaction.pivot)
          : obj
      );
      setObjectsWithoutHistory(next);
      return;
    }

    // Highlight nearest host wall when placing Doors/Windows or using Wall Ops
    if (
      activeTool === "door" ||
      activeTool === "window" ||
      activeTool === "wall-split" ||
      activeTool === "wall-trim" ||
      activeTool === "wall-extend" ||
      activeTool === "wall-offset"
    ) {
      const tolMm = Math.max(250, 20 / Math.max(viewport.zoom, 1e-4));
      const nearest = findNearestHostWall(floorWalls, rawWorld, tolMm);
      setHoveredHostWallId(nearest ? nearest.wall.id : null);
    } else if (hoveredHostWallId !== null) {
      setHoveredHostWallId(null);
    }

    if (activeTool === "select" || activeTool === "eraser") {
      const tolMm = 10 / Math.max(viewport.zoom, 1e-4);
      const hit = selectObjectAtPoint(
        visibleFloorObjects,
        rawWorld,
        tolMm,
        allObjects
      );
      setHoveredId(hit ? hit.id : null);
    } else if (hoveredId !== null) {
      setHoveredId(null);
    }

    if (currentDraft.points.length > 0) {
      setDraftPreview(snap.point);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const interaction = interactionRef.current;
    if (interaction.kind === "none") return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (interaction.kind === "marquee") {
      const bb = boundingBoxFromPoints([
        interaction.startWorld,
        interaction.currentWorld,
      ]);
      if (bb.width > 5 / viewport.zoom || bb.height > 5 / viewport.zoom) {
        const crossing = interaction.currentWorld.x < interaction.startWorld.x;
        const hits = selectObjectsInMarquee(
          visibleFloorObjects,
          bb,
          crossing,
          allObjects
        );
        setSelectedIds(hits);
      }
      setMarqueeBox(null);
    } else if (interaction.kind === "move" && interaction.moved) {
      commitObjectsWithHistory(
        useCadStore.getState().history.present,
        interaction.snapshot
      );
    } else if (interaction.kind === "resize" && interaction.resized) {
      commitObjectsWithHistory(
        useCadStore.getState().history.present,
        interaction.snapshot
      );
    } else if (interaction.kind === "rotate" && interaction.rotated) {
      commitObjectsWithHistory(
        useCadStore.getState().history.present,
        interaction.snapshot
      );
      setLiveAngleDelta(null);
    }

    interactionRef.current = { kind: "none" };
  };

  const handleDoubleClick = () => {
    if (
      activeTool === "polyline" ||
      activeTool === "room" ||
      activeTool === "slab" ||
      activeTool === "balcony" ||
      activeTool === "ceiling" ||
      activeTool === "roof"
    ) {
      const pts = useCadStore.getState().draft.points;
      if (
        pts.length >= 2 &&
        distance(pts[pts.length - 1], pts[pts.length - 2]) < 5
      ) {
        setDraftPoints(pts.slice(0, -1));
      }
      finalizePolylineOrRoomDraft();
    } else if (activeTool === "mep" && getMepCatalogItem(activeMepKind).isLinear) {
      const pts = useCadStore.getState().draft.points;
      if (
        pts.length >= 2 &&
        distance(pts[pts.length - 1], pts[pts.length - 2]) < 5
      ) {
        setDraftPoints(pts.slice(0, -1));
      }
      finalizeMepRun();
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const screenPt = getLocalScreenPoint(e.clientX, e.clientY);
    const worldPoint = screenToWorld(screenPt, viewport);
    setContextMenu({
      screenX: e.clientX,
      screenY: e.clientY,
      worldPoint,
    });
  };

  const beginResize = (
    e: React.PointerEvent,
    objectId: string,
    handle: ResizeHandle
  ) => {
    e.stopPropagation();
    const svg = containerRef.current?.querySelector("svg");
    if (svg) svg.setPointerCapture(e.pointerId);
    interactionRef.current = {
      kind: "resize",
      objectId,
      handle,
      snapshot: structuredClone(allObjects),
      resized: false,
    };
  };

  const beginRotate = (e: React.PointerEvent, pivot: Point2D) => {
    e.stopPropagation();
    const svg = containerRef.current?.querySelector("svg");
    if (svg) svg.setPointerCapture(e.pointerId);
    const screenPt = getLocalScreenPoint(e.clientX, e.clientY);
    const worldPt = screenToWorld(screenPt, viewport);
    interactionRef.current = {
      kind: "rotate",
      pivot,
      startAngle: angleDegrees(pivot, worldPt),
      snapshot: structuredClone(allObjects),
      rotated: false,
    };
  };

  const gridLines = useMemo(() => {
    if (!settings.showGrid) return { minor: [], major: [] };
    const wb = getViewportWorldBounds(viewport);
    let step = settings.gridSpacingMm;
    if (step <= 0) step = 100;
    const majorMult = Math.max(2, settings.majorGridEvery);
    while (step * viewport.zoom < 12) {
      step *= majorMult;
    }
    const majorStep = step * majorMult;

    const minor: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const major: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

    const startX = Math.floor(wb.minX / step) * step;
    const endX = Math.ceil(wb.maxX / step) * step;
    const startY = Math.floor(wb.minY / step) * step;
    const endY = Math.ceil(wb.maxY / step) * step;

    let countX = 0;
    for (let x = startX; x <= endX && countX < 250; x += step, countX++) {
      const isMajor = Math.abs(x / majorStep - Math.round(x / majorStep)) < 1e-4;
      const line = { x1: x, y1: wb.minY, x2: x, y2: wb.maxY };
      if (isMajor) major.push(line);
      else minor.push(line);
    }

    let countY = 0;
    for (let y = startY; y <= endY && countY < 250; y += step, countY++) {
      const isMajor = Math.abs(y / majorStep - Math.round(y / majorStep)) < 1e-4;
      const line = { x1: wb.minX, y1: y, x2: wb.maxX, y2: y };
      if (isMajor) major.push(line);
      else minor.push(line);
    }

    return { minor, major };
  }, [settings.showGrid, settings.gridSpacingMm, settings.majorGridEvery, viewport]);

  const xTicks = useMemo(
    () =>
      settings.showRulers
        ? computeRulerTicks("x", viewport, settings.unit, 75)
        : [],
    [settings.showRulers, viewport, settings.unit]
  );

  const yTicks = useMemo(
    () =>
      settings.showRulers
        ? computeRulerTicks("y", viewport, settings.unit, 75)
        : [],
    [settings.showRulers, viewport, settings.unit]
  );

  const cursorScreen = worldToScreen(cursorWorld, viewport);
  const selectedObjects = visibleFloorObjects.filter((o) =>
    selectedIds.includes(o.id)
  );
  const selectionBox: BoundingBox | null =
    selectedObjects.length > 0
      ? mergeBoundingBoxes(
          selectedObjects.map((o) => getObjectBoundingBox(o, allObjects))
        )
      : null;

  const worldBounds = getViewportWorldBounds(viewport);
  const cursorStyle =
    spacePressed || activeTool === "pan"
      ? "grab"
      : activeTool === "select"
      ? "default"
      : "crosshair";

  // Sort render order: rooms & slabs underneath -> walls/beams -> columns/stairs -> openings -> dimensions/roofs
  const sortedObjects = useMemo(() => {
    const rank = (t: CadObject["type"]): number => {
      if (t === "room") return 1;
      if (t === "slab") return 2;
      if (t === "line" || t === "rectangle" || t === "circle" || t === "polyline") return 3;
      if (t === "wall") return 4;
      if (t === "beam" || t === "column" || t === "staircase") return 5;
      if (t === "furniture") return 5.5;
      if (t === "door" || t === "window") return 6;
      if (t === "light") return 6.5;
      if (t === "mep") return 6.7;
      if (t === "roof") return 7;
      return 8; // dimension
    };
    return [...visibleFloorObjects].sort((a, b) => rank(a.type) - rank(b.type));
  }, [visibleFloorObjects]);

  const mepClashes = useMemo(
    () => detectMepClashes(visibleFloorObjects, activeFloorId),
    [visibleFloorObjects, activeFloorId]
  );

  const handleDropOnCanvas = (e: React.DragEvent<HTMLDivElement>) => {
    const catalogId = e.dataTransfer.getData("application/housecraft-furniture");
    const customId = e.dataTransfer.getData(
      "application/housecraft-custom-model"
    );
    if (!catalogId && !customId) return;
    e.preventDefault();
    const screenPt = getLocalScreenPoint(e.clientX, e.clientY);
    const { snap } = computeSnappedPoint(screenPt, e.shiftKey);
    if (customId) {
      placeCustomModelAt(customId, snap.point);
    } else if (catalogId) {
      placeCatalogFurnitureAt(catalogId, snap.point, { snapToWall: !e.altKey });
    }
  };

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes("application/housecraft-furniture") ||
          e.dataTransfer.types.includes("application/housecraft-custom-model")
        ) {
          e.preventDefault();
        }
      }}
      onDrop={handleDropOnCanvas}
      className="relative flex-1 bg-cad-canvas overflow-hidden select-none min-w-0"
      data-testid="cad-workspace"
    >
      {settings.showRulers && (
        <>
          <div className="absolute top-0 left-0 w-6 h-6 bg-cad-panel border-r border-b border-cad-border z-20 flex items-center justify-center text-[9px] font-mono-tabular text-cad-muted">
            {settings.unit}
          </div>

          <div
            className="absolute top-0 right-0 h-6 bg-cad-panel border-b border-cad-border z-10 overflow-hidden"
            style={{ left: rulerOffset }}
          >
            <svg width={viewport.width} height={24} className="block">
              {xTicks.map((t, i) => (
                <g key={i} transform={`translate(${t.screenPosPx}, 0)`}>
                  <line
                    x1={0}
                    y1={t.major ? 8 : 16}
                    x2={0}
                    y2={24}
                    stroke={t.major ? "#475569" : "#253041"}
                    strokeWidth={1}
                  />
                  {t.label && (
                    <text
                      x={3}
                      y={12}
                      fill="#8b98ab"
                      fontSize={9}
                      fontFamily="monospace"
                    >
                      {t.label}
                    </text>
                  )}
                </g>
              ))}
              <line
                x1={cursorScreen.x}
                y1={0}
                x2={cursorScreen.x}
                y2={24}
                stroke="#38bdf8"
                strokeWidth={1.5}
              />
            </svg>
          </div>

          <div
            className="absolute bottom-0 left-0 w-6 bg-cad-panel border-r border-cad-border z-10 overflow-hidden"
            style={{ top: rulerOffset }}
          >
            <svg width={24} height={viewport.height} className="block">
              {yTicks.map((t, i) => (
                <g key={i} transform={`translate(0, ${t.screenPosPx})`}>
                  <line
                    x1={t.major ? 8 : 16}
                    y1={0}
                    x2={24}
                    y2={0}
                    stroke={t.major ? "#475569" : "#253041"}
                    strokeWidth={1}
                  />
                  {t.label && (
                    <text
                      x={11}
                      y={-3}
                      fill="#8b98ab"
                      fontSize={9}
                      fontFamily="monospace"
                      transform="rotate(-90 11 -3)"
                    >
                      {t.label}
                    </text>
                  )}
                </g>
              ))}
              <line
                x1={0}
                y1={cursorScreen.y}
                x2={24}
                y2={cursorScreen.y}
                stroke="#38bdf8"
                strokeWidth={1.5}
              />
            </svg>
          </div>
        </>
      )}

      <div
        className="absolute right-0 bottom-0"
        style={{ left: rulerOffset, top: rulerOffset }}
      >
        <svg
          id="cad-workspace-svg"
          width={viewport.width}
          height={viewport.height}
          style={{ cursor: cursorStyle }}
          className="block touch-none"
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          onContextMenu={handleContextMenu}
        >
          <g
            transform={`translate(${viewport.width / 2}, ${
              viewport.height / 2
            }) scale(${viewport.zoom}) translate(${-viewport.centerX}, ${-viewport.centerY})`}
          >
            {settings.showGrid && (
              <g pointerEvents="none">
                {gridLines.minor.map((l, idx) => (
                  <line
                    key={`min_${idx}`}
                    x1={l.x1}
                    y1={l.y1}
                    x2={l.x2}
                    y2={l.y2}
                    stroke="#151e2b"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                {gridLines.major.map((l, idx) => (
                  <line
                    key={`maj_${idx}`}
                    x1={l.x1}
                    y1={l.y1}
                    x2={l.x2}
                    y2={l.y2}
                    stroke="#202d40"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                <line
                  x1={worldBounds.minX}
                  y1={0}
                  x2={worldBounds.maxX}
                  y2={0}
                  stroke="#ef4444"
                  strokeOpacity={0.35}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1={0}
                  y1={worldBounds.minY}
                  x2={0}
                  y2={worldBounds.maxY}
                  stroke="#22c55e"
                  strokeOpacity={0.35}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )}

            {/* Ghost Underlay of Floor Below */}
            {belowFloorWalls.length > 0 && (
              <g pointerEvents="none" opacity={0.22}>
                {belowFloorWalls.map((bw) => (
                  <line
                    key={`under_${bw.id}`}
                    x1={bw.x1}
                    y1={bw.y1}
                    x2={bw.x2}
                    y2={bw.y2}
                    stroke="#64748b"
                    strokeDasharray="6 4"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            )}

            {/* CAD & Architectural Objects */}
            {sortedObjects.map((obj) => {
              const isSelected = selectedIds.includes(obj.id);
              const isHovered =
                hoveredId === obj.id || hoveredHostWallId === obj.id;
              const isEraseTarget = activeTool === "eraser" && isHovered;
              return (
                <CadObjectGeometry
                  key={obj.id}
                  obj={obj}
                  allObjects={visibleFloorObjects}
                  joinedWallPolys={joinedWallPolys}
                  isSelected={isSelected}
                  isHovered={isHovered}
                  isEraseTarget={isEraseTarget}
                />
              );
            })}

            <DraftPreviewWorld
              activeTool={activeTool}
              points={draft.points}
              previewPoint={draft.previewPoint}
              wallThickness={settings.defaultWallThicknessMm}
            />

            {draft.points.length > 0 && draft.previewPoint && (
              <g pointerEvents="none">
                <line
                  x1={draft.points[draft.points.length - 1].x}
                  y1={worldBounds.minY}
                  x2={draft.points[draft.points.length - 1].x}
                  y2={worldBounds.maxY}
                  stroke="#38bdf8"
                  strokeOpacity={0.14}
                  strokeDasharray="4 4"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1={worldBounds.minX}
                  y1={draft.points[draft.points.length - 1].y}
                  x2={worldBounds.maxX}
                  y2={draft.points[draft.points.length - 1].y}
                  stroke="#38bdf8"
                  strokeOpacity={0.14}
                  strokeDasharray="4 4"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )}

            {marqueeBox && (
              <rect
                x={Math.min(marqueeBox.start.x, marqueeBox.end.x)}
                y={Math.min(marqueeBox.start.y, marqueeBox.end.y)}
                width={Math.abs(marqueeBox.end.x - marqueeBox.start.x)}
                height={Math.abs(marqueeBox.end.y - marqueeBox.start.y)}
                fill={
                  marqueeBox.end.x < marqueeBox.start.x ? "#22c55e" : "#38bdf8"
                }
                fillOpacity={0.12}
                stroke={
                  marqueeBox.end.x < marqueeBox.start.x ? "#22c55e" : "#38bdf8"
                }
                strokeDasharray={
                  marqueeBox.end.x < marqueeBox.start.x ? "5 3" : undefined
                }
                strokeWidth={1.2}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            )}
          </g>

          {/* Screen-space Labels */}
          <g pointerEvents="none">
            {sortedObjects.map((obj) => {
              if (obj.type === "room" && obj.points.length >= 3) {
                const c = worldToScreen(polygonCentroid(obj.points), viewport);
                const areaStr = formatArea(polygonArea(obj.points), settings.unit);
                const bb = getObjectBoundingBox(obj);
                const dimsStr = `${formatDimension(
                  bb.width,
                  settings.unit
                )} × ${formatDimension(bb.height, settings.unit)}`;
                return (
                  <g key={`lbl_${obj.id}`} transform={`translate(${c.x}, ${c.y})`}>
                    <text
                      textAnchor="middle"
                      y={-8}
                      fill="#e2e8f0"
                      fontSize={12}
                      fontWeight={600}
                    >
                      {obj.label}
                    </text>
                    <text
                      textAnchor="middle"
                      y={7}
                      fill="#4ade80"
                      fontSize={10}
                      fontFamily="monospace"
                    >
                      {areaStr}
                    </text>
                    <text
                      textAnchor="middle"
                      y={20}
                      fill="#94a3b8"
                      fontSize={9}
                      fontFamily="monospace"
                    >
                      {dimsStr}
                    </text>
                  </g>
                );
              }
              if (obj.type === "dimension") {
                const { d1, d2, length } = getDimensionLineEndpoints(obj);
                const s1 = worldToScreen(d1, viewport);
                const s2 = worldToScreen(d2, viewport);
                const mid = { x: (s1.x + s2.x) / 2, y: (s1.y + s2.y) / 2 };
                let angle = angleDegrees(s1, s2);
                if (angle > 90 || angle < -90) angle += 180;
                const label = formatDimension(length, settings.unit);
                return (
                  <g
                    key={`dimlbl_${obj.id}`}
                    transform={`translate(${mid.x}, ${mid.y}) rotate(${angle})`}
                  >
                    <rect
                      x={-34}
                      y={-18}
                      width={68}
                      height={16}
                      rx={3}
                      fill="#0d1117"
                      fillOpacity={0.9}
                      stroke="#38bdf8"
                      strokeOpacity={0.45}
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      y={-7}
                      fill="#38bdf8"
                      fontSize={10}
                      fontFamily="monospace"
                    >
                      {label}
                    </text>
                  </g>
                );
              }
              if (obj.type === "furniture" && viewport.zoom >= 0.04) {
                const c = worldToScreen({ x: obj.cx, y: obj.cy }, viewport);
                return (
                  <text
                    key={`flbl_${obj.id}`}
                    x={c.x}
                    y={c.y + 3}
                    textAnchor="middle"
                    fill="#fde68a"
                    fontSize={9}
                    fontWeight={500}
                  >
                    {obj.name.slice(0, 18)}
                  </text>
                );
              }
              return null;
            })}

            {mepClashes.map((cl) => {
              const sPt = worldToScreen(cl.point, viewport);
              const badgeColor = cl.severity === "high" ? "#ef4444" : "#f59e0b";
              return (
                <g key={cl.id} transform={`translate(${sPt.x}, ${sPt.y})`}>
                  <circle
                    cx={0}
                    cy={0}
                    r={8}
                    fill={badgeColor}
                    fillOpacity={0.28}
                    stroke={badgeColor}
                    strokeWidth={1.6}
                  />
                  <text
                    textAnchor="middle"
                    y={3.5}
                    fill="#fef2f2"
                    fontSize={10}
                    fontWeight={700}
                  >
                    !
                  </text>
                </g>
              );
            })}

            {draft.measurementResult && (
              <MeasurementOverlay
                p1={worldToScreen(draft.measurementResult.p1, viewport)}
                p2={worldToScreen(draft.measurementResult.p2, viewport)}
                distanceMm={draft.measurementResult.distanceMm}
                unit={settings.unit}
              />
            )}

            {draft.points.length > 0 && draft.previewPoint && (
              <DraftHudOverlay
                anchorScreen={worldToScreen(
                  draft.points[draft.points.length - 1],
                  viewport
                )}
                previewScreen={worldToScreen(draft.previewPoint, viewport)}
                anchorWorld={draft.points[draft.points.length - 1]}
                previewWorld={draft.previewPoint}
                activeTool={activeTool}
                unit={settings.unit}
              />
            )}

            {activeSnap.type && (
              <SnapIndicatorSvg
                screenPoint={worldToScreen(activeSnap.point, viewport)}
                type={activeSnap.type}
              />
            )}
          </g>

          {activeTool === "select" &&
            selectionBox &&
            selectedObjects.length > 0 && (
              <SelectionOverlaySvg
                objects={selectedObjects}
                allObjects={allObjects}
                selectionBox={selectionBox}
                viewport={viewport}
                liveAngleDelta={liveAngleDelta}
                onBeginResize={beginResize}
                onBeginRotate={beginRotate}
              />
            )}
        </svg>

        {draft.points.length > 0 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-cad-panel/95 border border-sky-500/50 rounded-md shadow-2xl px-3 py-1.5 text-xs">
            <span className="text-cad-muted font-medium">
              {activeTool === "circle"
                ? "Radius:"
                : activeTool === "rectangle"
                ? "Size (W x H):"
                : "Length:"}
            </span>
            <input
              type="text"
              value={draft.numericInput}
              onChange={(e) => setNumericInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  commitNumericDraft();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  clearDraft();
                }
              }}
              placeholder={
                activeTool === "rectangle"
                  ? `e.g. 12ft x 10ft`
                  : `e.g. 12ft or 3500mm`
              }
              className="w-40 bg-cad-bg border border-cad-border rounded px-2 py-0.5 font-mono-tabular text-xs text-sky-300 focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={() => commitNumericDraft()}
              className="px-2 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px]"
            >
              Confirm
            </button>
            {(activeTool === "polyline" ||
              activeTool === "room" ||
              activeTool === "slab" ||
              activeTool === "balcony" ||
              activeTool === "ceiling" ||
              activeTool === "roof") &&
              draft.points.length >= (activeTool === "polyline" ? 2 : 3) && (
                <button
                  type="button"
                  onClick={() => finalizePolylineOrRoomDraft()}
                  className="px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[11px]"
                >
                  Finish
                </button>
              )}
          </div>
        )}

        <div className="absolute bottom-3 right-3 pointer-events-none text-[10px] font-mono-tabular text-cad-muted bg-cad-panel/75 border border-cad-border rounded px-2 py-0.5">
          {Math.round((viewport.zoom / BASE_ZOOM_PX_PER_MM) * 100)}% ·{" "}
          {visibleFloorObjects.length} obj
        </div>
      </div>
    </div>
  );
}

function CadObjectGeometry({
  obj,
  allObjects,
  joinedWallPolys,
  isSelected,
  isHovered,
  isEraseTarget,
}: {
  obj: CadObject;
  allObjects: CadObject[];
  joinedWallPolys: Map<string, [Point2D, Point2D, Point2D, Point2D]>;
  isSelected: boolean;
  isHovered: boolean;
  isEraseTarget: boolean;
}) {
  const strokeColor = isEraseTarget
    ? "#ef4444"
    : isSelected
    ? "#38bdf8"
    : isHovered
    ? "#7dd3fc"
    : obj.style.stroke;

  const sw = isSelected ? obj.style.strokeWidth + 0.8 : obj.style.strokeWidth;

  switch (obj.type) {
    case "line":
      return (
        <line
          x1={obj.x1}
          y1={obj.y1}
          x2={obj.x2}
          y2={obj.y2}
          stroke={strokeColor}
          strokeWidth={sw}
          strokeOpacity={obj.style.opacity}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    case "wall": {
      const { length, tx, ty, nx, ny } = getWallBasis(obj);
      const openings = getWallOpenings(obj, allObjects);
      const miterPoly = joinedWallPolys.get(obj.id);
      const leftOff =
        obj.alignment === "left"
          ? obj.thickness
          : obj.alignment === "right"
          ? 0
          : obj.thickness / 2;
      const rightOff =
        obj.alignment === "left"
          ? 0
          : obj.alignment === "right"
          ? -obj.thickness
          : -obj.thickness / 2;

      if (openings.length === 0 && miterPoly) {
        return (
          <g>
            <polygon
              points={miterPoly.map((c) => `${c.x},${c.y}`).join(" ")}
              fill={isEraseTarget ? "#7f1d1d" : obj.style.fill}
              fillOpacity={obj.style.opacity}
              stroke={strokeColor}
              strokeWidth={sw}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={obj.x1}
              y1={obj.y1}
              x2={obj.x2}
              y2={obj.y2}
              stroke={isSelected ? "#38bdf8" : "#64748b"}
              strokeOpacity={0.45}
              strokeDasharray="4 4"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      }

      const spans = computeWallSolidSpans(length, openings);
      return (
        <g>
          {spans.map((sp, idx) => {
            const p1 = { x: obj.x1 + tx * sp.start, y: obj.y1 + ty * sp.start };
            const p2 = { x: obj.x1 + tx * sp.end, y: obj.y1 + ty * sp.end };
            const poly = [
              { x: p1.x + nx * leftOff, y: p1.y + ny * leftOff },
              { x: p2.x + nx * leftOff, y: p2.y + ny * leftOff },
              { x: p2.x + nx * rightOff, y: p2.y + ny * rightOff },
              { x: p1.x + nx * rightOff, y: p1.y + ny * rightOff },
            ];
            return (
              <polygon
                key={idx}
                points={poly.map((c) => `${c.x},${c.y}`).join(" ")}
                fill={isEraseTarget ? "#7f1d1d" : obj.style.fill}
                fillOpacity={obj.style.opacity}
                stroke={strokeColor}
                strokeWidth={sw}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
          <line
            x1={obj.x1}
            y1={obj.y1}
            x2={obj.x2}
            y2={obj.y2}
            stroke={isSelected ? "#38bdf8" : "#64748b"}
            strokeOpacity={0.35}
            strokeDasharray="4 4"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      );
    }
    case "door": {
      const host = allObjects.find(
        (o): o is WallObject => o.type === "wall" && o.id === obj.wallId
      );
      if (!host) return null;
      const { length, tx, ty, nx, ny } = getWallBasis(host);
      const alignShift =
        host.alignment === "left"
          ? host.thickness / 2
          : host.alignment === "right"
          ? -host.thickness / 2
          : 0;
      const centerDist = obj.offsetRatio * length;
      const cx = host.x1 + tx * centerDist + nx * alignShift;
      const cy = host.y1 + ty * centerDist + ny * alignShift;
      const angleDeg = (Math.atan2(ty, tx) * 180) / Math.PI;
      const hw = obj.width / 2;
      const ht = host.thickness / 2;
      const isSliding = obj.doorStyle === "sliding" || obj.doorStyle === "pocket";
      const isDouble = obj.doorStyle === "double";
      const swingIn = obj.swingDirection.endsWith("in") ? 1 : -1;
      const hingeLeft = obj.swingDirection.startsWith("left");

      return (
        <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
          {/* Clear opening gap background */}
          <rect
            x={-hw}
            y={-ht}
            width={obj.width}
            height={host.thickness}
            fill="#0a0e14"
            stroke={isSelected ? "#38bdf8" : "none"}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          {isSliding ? (
            <>
              <line
                x1={-hw}
                y1={-ht * 0.35}
                x2={hw * 0.15}
                y2={-ht * 0.35}
                stroke={strokeColor}
                strokeWidth={sw + 1}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={-hw * 0.15}
                y1={ht * 0.35}
                x2={hw}
                y2={ht * 0.35}
                stroke={strokeColor}
                strokeWidth={sw + 1}
                vectorEffect="non-scaling-stroke"
              />
            </>
          ) : isDouble ? (
            <>
              <line
                x1={-hw}
                y1={0}
                x2={-hw}
                y2={hw * swingIn}
                stroke={strokeColor}
                strokeWidth={sw}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={`M ${-hw} ${hw * swingIn} A ${hw} ${hw} 0 0 ${
                  swingIn > 0 ? 0 : 1
                } 0 0`}
                fill="none"
                stroke={strokeColor}
                strokeOpacity={0.65}
                strokeDasharray="4 3"
                strokeWidth={1.2}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={hw}
                y1={0}
                x2={hw}
                y2={hw * swingIn}
                stroke={strokeColor}
                strokeWidth={sw}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={`M ${hw} ${hw * swingIn} A ${hw} ${hw} 0 0 ${
                  swingIn > 0 ? 1 : 0
                } 0 0`}
                fill="none"
                stroke={strokeColor}
                strokeOpacity={0.65}
                strokeDasharray="4 3"
                strokeWidth={1.2}
                vectorEffect="non-scaling-stroke"
              />
            </>
          ) : (
            <>
              <line
                x1={hingeLeft ? -hw : hw}
                y1={0}
                x2={hingeLeft ? -hw : hw}
                y2={obj.width * swingIn}
                stroke={strokeColor}
                strokeWidth={sw + 0.4}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={
                  hingeLeft
                    ? `M ${-hw} ${obj.width * swingIn} A ${obj.width} ${
                        obj.width
                      } 0 0 ${swingIn > 0 ? 0 : 1} ${hw} 0`
                    : `M ${hw} ${obj.width * swingIn} A ${obj.width} ${
                        obj.width
                      } 0 0 ${swingIn > 0 ? 1 : 0} ${-hw} 0`
                }
                fill="none"
                stroke={strokeColor}
                strokeOpacity={0.65}
                strokeDasharray="4 3"
                strokeWidth={1.2}
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </g>
      );
    }
    case "window": {
      const host = allObjects.find(
        (o): o is WallObject => o.type === "wall" && o.id === obj.wallId
      );
      if (!host) return null;
      const { length, tx, ty, nx, ny } = getWallBasis(host);
      const alignShift =
        host.alignment === "left"
          ? host.thickness / 2
          : host.alignment === "right"
          ? -host.thickness / 2
          : 0;
      const centerDist = obj.offsetRatio * length;
      const cx = host.x1 + tx * centerDist + nx * alignShift;
      const cy = host.y1 + ty * centerDist + ny * alignShift;
      const angleDeg = (Math.atan2(ty, tx) * 180) / Math.PI;
      const hw = obj.width / 2;
      const ht = host.thickness / 2;
      const panes = Math.max(1, obj.paneCount);

      return (
        <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
          <rect
            x={-hw}
            y={-ht}
            width={obj.width}
            height={host.thickness}
            fill="#0c4a6e"
            fillOpacity={0.5}
            stroke={strokeColor}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={-hw}
            y1={0}
            x2={hw}
            y2={0}
            stroke="#7dd3fc"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
          {Array.from({ length: panes - 1 }).map((_, idx) => {
            const mx = -hw + ((idx + 1) / panes) * obj.width;
            return (
              <line
                key={idx}
                x1={mx}
                y1={-ht}
                x2={mx}
                y2={ht}
                stroke={strokeColor}
                strokeWidth={1.2}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </g>
      );
    }
    case "column": {
      if (obj.shape === "circular") {
        return (
          <g>
            <circle
              cx={obj.cx}
              cy={obj.cy}
              r={obj.width / 2}
              fill={obj.style.fill}
              fillOpacity={obj.style.opacity}
              stroke={strokeColor}
              strokeWidth={sw}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={obj.cx - obj.width * 0.35}
              y1={obj.cy}
              x2={obj.cx + obj.width * 0.35}
              y2={obj.cy}
              stroke={strokeColor}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={obj.cx}
              y1={obj.cy - obj.width * 0.35}
              x2={obj.cx}
              y2={obj.cy + obj.width * 0.35}
              stroke={strokeColor}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      }
      const c = getColumnCorners(obj);
      return (
        <g>
          <polygon
            points={c.map((p) => `${p.x},${p.y}`).join(" ")}
            fill={obj.style.fill}
            fillOpacity={obj.style.opacity}
            stroke={strokeColor}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={c[0].x}
            y1={c[0].y}
            x2={c[2].x}
            y2={c[2].y}
            stroke={strokeColor}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={c[1].x}
            y1={c[1].y}
            x2={c[3].x}
            y2={c[3].y}
            stroke={strokeColor}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      );
    }
    case "beam": {
      const c = getBeamCorners(obj);
      return (
        <polygon
          points={c.map((p) => `${p.x},${p.y}`).join(" ")}
          fill={obj.style.fill}
          fillOpacity={0.35}
          stroke={strokeColor}
          strokeDasharray={obj.style.dashArray ?? "6 3"}
          strokeWidth={sw}
          vectorEffect="non-scaling-stroke"
        />
      );
    }
    case "slab": {
      const pts = obj.points.map((p) => `${p.x},${p.y}`).join(" ");
      return (
        <polygon
          points={pts}
          fill={obj.style.fill}
          fillOpacity={obj.slabKind === "ceiling" ? 0.15 : 0.35}
          stroke={strokeColor}
          strokeDasharray={
            obj.slabKind === "ceiling" ? "5 4" : obj.hasRailing ? undefined : "3 2"
          }
          strokeWidth={obj.hasRailing ? sw + 1 : sw}
          vectorEffect="non-scaling-stroke"
        />
      );
    }
    case "staircase": {
      const corners = getStaircaseCorners(obj);
      const count = Math.max(3, obj.stepCount);
      const stepDx = obj.runLength / count;
      return (
        <g
          transform={
            Math.abs(obj.rotation) > 1e-6
              ? `rotate(${obj.rotation} ${obj.x} ${obj.y})`
              : undefined
          }
        >
          <polygon
            points={corners.map((p) => `${p.x},${p.y}`).join(" ")}
            fill={obj.style.fill}
            fillOpacity={obj.style.opacity}
            stroke={strokeColor}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          {obj.stairType === "spiral" ? (
            <>
              <circle
                cx={obj.x}
                cy={obj.y}
                r={obj.width}
                fill={obj.style.fill}
                fillOpacity={0.25}
                stroke={strokeColor}
                strokeWidth={sw}
                vectorEffect="non-scaling-stroke"
              />
              {Array.from({ length: count }).map((_, idx) => {
                const a = (idx / count) * Math.PI * 1.5;
                return (
                  <line
                    key={idx}
                    x1={obj.x}
                    y1={obj.y}
                    x2={obj.x + Math.cos(a) * obj.width}
                    y2={obj.y + Math.sin(a) * obj.width}
                    stroke={strokeColor}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </>
          ) : (
            <>
              {Array.from({ length: count - 1 }).map((_, idx) => {
                const sx = obj.x + (idx + 1) * stepDx;
                return (
                  <line
                    key={idx}
                    x1={sx}
                    y1={obj.y - obj.width / 2}
                    x2={sx}
                    y2={obj.y + obj.width / 2}
                    stroke={strokeColor}
                    strokeOpacity={0.75}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
              <line
                x1={obj.x + 80}
                y1={obj.y}
                x2={obj.x + obj.runLength - 80}
                y2={obj.y}
                stroke="#c4b5fd"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </g>
      );
    }
    case "roof": {
      const pts = obj.points.map((p) => `${p.x},${p.y}`).join(" ");
      const framingLines: Array<{ x1: number; y1: number; x2: number; y2: number; ridge?: boolean }> = [];
      if (obj.showFraming && obj.points.length >= 3) {
        const bb = boundingBoxFromPoints(obj.points);
        const oh = obj.overhangMm ?? 0;
        const minX = bb.minX - oh;
        const maxX = bb.maxX + oh;
        const minY = bb.minY - oh;
        const maxY = bb.maxY + oh;
        const spacing = Math.max(250, obj.rafterSpacingMm ?? 600);
        const alongX = bb.width >= bb.height;
        if (alongX) {
          const midY = (minY + maxY) / 2;
          framingLines.push({ x1: minX, y1: midY, x2: maxX, y2: midY, ridge: true });
          for (let x = minX; x <= maxX + 1; x += spacing) {
            const cx = Math.min(maxX, x);
            framingLines.push({ x1: cx, y1: minY, x2: cx, y2: maxY });
          }
        } else {
          const midX = (minX + maxX) / 2;
          framingLines.push({ x1: midX, y1: minY, x2: midX, y2: maxY, ridge: true });
          for (let y = minY; y <= maxY + 1; y += spacing) {
            const cy = Math.min(maxY, y);
            framingLines.push({ x1: minX, y1: cy, x2: maxX, y2: cy });
          }
        }
      }
      return (
        <g>
          <polygon
            points={pts}
            fill={obj.style.fill}
            fillOpacity={obj.style.opacity}
            stroke={strokeColor}
            strokeDasharray={obj.style.dashArray ?? "8 4"}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          {framingLines.map((ln, idx) => (
            <line
              key={idx}
              x1={ln.x1}
              y1={ln.y1}
              x2={ln.x2}
              y2={ln.y2}
              stroke="#fbbf24"
              strokeOpacity={ln.ridge ? 0.9 : 0.45}
              strokeDasharray={ln.ridge ? undefined : "4 3"}
              strokeWidth={ln.ridge ? sw + 0.6 : 1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      );
    }
    case "furniture": {
      const corners = getFurnitureCorners(obj);
      const hasCollision = detectObjectCollisions(obj, allObjects).length > 0;
      const borderColor = isEraseTarget
        ? "#ef4444"
        : isSelected
        ? "#38bdf8"
        : hasCollision
        ? "#f59e0b"
        : strokeColor;
      const fillColor = obj.materialSpec?.color ?? obj.style.fill;
      return (
        <g>
          <polygon
            points={corners.map((p) => `${p.x},${p.y}`).join(" ")}
            fill={fillColor}
            fillOpacity={0.5}
            stroke={borderColor}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          {/* Front orientation edge marker */}
          <line
            x1={(corners[2].x + corners[3].x) / 2}
            y1={(corners[2].y + corners[3].y) / 2}
            x2={obj.cx}
            y2={obj.cy}
            stroke={borderColor}
            strokeOpacity={0.65}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      );
    }
    case "light": {
      return (
        <g>
          <circle
            cx={obj.cx}
            cy={obj.cy}
            r={160}
            fill={obj.isOn ? obj.color : "#334155"}
            fillOpacity={obj.isOn ? 0.45 : 0.25}
            stroke={isSelected ? "#38bdf8" : "#fde047"}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          <circle
            cx={obj.cx}
            cy={obj.cy}
            r={obj.rangeMm * 0.12}
            fill="none"
            stroke="#fde047"
            strokeOpacity={obj.isOn ? 0.28 : 0.08}
            strokeDasharray="4 4"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      );
    }
    case "mep": {
      const cat = getMepCatalogItem(obj.mepKind);
      const color = isEraseTarget
        ? "#ef4444"
        : isSelected
        ? "#38bdf8"
        : cat.color;
      if (obj.isLinear && obj.points.length >= 2) {
        const ptsStr = obj.points.map((p) => `${p.x},${p.y}`).join(" ");
        return (
          <g>
            <polyline
              points={ptsStr}
              fill="none"
              stroke={color}
              strokeWidth={Math.max(2, sw + (obj.diameterMm >= 200 ? 2 : 0.6))}
              strokeDasharray={
                obj.discipline === "electrical"
                  ? "6 3"
                  : obj.discipline === "hvac"
                  ? "10 4"
                  : undefined
              }
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {obj.points.map((p, idx) => (
              <circle
                key={idx}
                cx={p.x}
                cy={p.y}
                r={Math.max(30, obj.diameterMm * 0.4)}
                fill={color}
                fillOpacity={0.75}
              />
            ))}
          </g>
        );
      }
      const r = Math.max(85, obj.diameterMm / 2);
      return (
        <g
          transform={
            Math.abs(obj.rotation) > 1e-6
              ? `rotate(${obj.rotation} ${obj.cx} ${obj.cy})`
              : undefined
          }
        >
          {obj.mepKind === "panel" || obj.mepKind === "ac-unit" ? (
            <rect
              x={obj.cx - obj.diameterMm / 2}
              y={obj.cy - obj.diameterMm / 2}
              width={obj.diameterMm}
              height={obj.diameterMm}
              rx={25}
              fill={color}
              fillOpacity={0.35}
              stroke={color}
              strokeWidth={sw}
              vectorEffect="non-scaling-stroke"
            />
          ) : (
            <circle
              cx={obj.cx}
              cy={obj.cy}
              r={r}
              fill={color}
              fillOpacity={0.35}
              stroke={color}
              strokeWidth={sw}
              vectorEffect="non-scaling-stroke"
            />
          )}
          <line
            x1={obj.cx - r * 0.6}
            y1={obj.cy}
            x2={obj.cx + r * 0.6}
            y2={obj.cy}
            stroke={color}
            strokeWidth={1.2}
            vectorEffect="non-scaling-stroke"
          />
          {obj.discipline === "electrical" && (
            <line
              x1={obj.cx}
              y1={obj.cy - r * 0.6}
              x2={obj.cx}
              y2={obj.cy + r * 0.6}
              stroke={color}
              strokeWidth={1.2}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </g>
      );
    }
    case "rectangle": {
      const cx = obj.x + obj.width / 2;
      const cy = obj.y + obj.height / 2;
      return (
        <rect
          x={obj.x}
          y={obj.y}
          width={obj.width}
          height={obj.height}
          transform={
            Math.abs(obj.rotation) > 1e-6
              ? `rotate(${obj.rotation} ${cx} ${cy})`
              : undefined
          }
          fill={obj.style.fill === "transparent" ? "none" : obj.style.fill}
          fillOpacity={obj.style.opacity}
          stroke={strokeColor}
          strokeWidth={sw}
          vectorEffect="non-scaling-stroke"
        />
      );
    }
    case "circle":
      return (
        <circle
          cx={obj.cx}
          cy={obj.cy}
          r={obj.radius}
          fill={obj.style.fill === "transparent" ? "none" : obj.style.fill}
          fillOpacity={obj.style.opacity}
          stroke={strokeColor}
          strokeWidth={sw}
          vectorEffect="non-scaling-stroke"
        />
      );
    case "polyline": {
      const pts = obj.points.map((p) => `${p.x},${p.y}`).join(" ");
      return obj.closed ? (
        <polygon
          points={pts}
          fill={obj.style.fill === "transparent" ? "none" : obj.style.fill}
          fillOpacity={obj.style.opacity}
          stroke={strokeColor}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ) : (
        <polyline
          points={pts}
          fill="none"
          stroke={strokeColor}
          strokeWidth={sw}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    }
    case "room": {
      const pts = obj.points.map((p) => `${p.x},${p.y}`).join(" ");
      return (
        <polygon
          points={pts}
          fill={isEraseTarget ? "#ef4444" : obj.style.fill}
          fillOpacity={isSelected ? 0.25 : obj.style.opacity}
          stroke={strokeColor}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    }
    case "dimension": {
      const { p1, p2, d1, d2 } = getDimensionLineEndpoints(obj);
      const dx = d2.x - d1.x;
      const dy = d2.y - d1.y;
      const len = Math.hypot(dx, dy) || 1;
      const tick = Math.min(120, Math.max(40, len * 0.03));
      const tx = ((dx - dy) / len) * (tick * 0.5);
      const ty = ((dy + dx) / len) * (tick * 0.5);
      return (
        <g>
          <line
            x1={p1.x}
            y1={p1.y}
            x2={d1.x}
            y2={d1.y}
            stroke={strokeColor}
            strokeOpacity={0.55}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={p2.x}
            y1={p2.y}
            x2={d2.x}
            y2={d2.y}
            stroke={strokeColor}
            strokeOpacity={0.55}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={d1.x}
            y1={d1.y}
            x2={d2.x}
            y2={d2.y}
            stroke={strokeColor}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={d1.x - tx}
            y1={d1.y - ty}
            x2={d1.x + tx}
            y2={d1.y + ty}
            stroke={strokeColor}
            strokeWidth={sw + 0.6}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={d2.x - tx}
            y1={d2.y - ty}
            x2={d2.x + tx}
            y2={d2.y + ty}
            stroke={strokeColor}
            strokeWidth={sw + 0.6}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      );
    }
  }
}

function DraftPreviewWorld({
  activeTool,
  points,
  previewPoint,
  wallThickness,
}: {
  activeTool: string;
  points: Point2D[];
  previewPoint: Point2D | null;
  wallThickness: number;
}) {
  if (points.length === 0 || !previewPoint) return null;
  const p0 = points[0];

  if (
    activeTool === "line" ||
    activeTool === "beam" ||
    activeTool === "dimension" ||
    activeTool === "measure"
  ) {
    return (
      <line
        x1={p0.x}
        y1={p0.y}
        x2={previewPoint.x}
        y2={previewPoint.y}
        stroke={activeTool === "measure" ? "#f59e0b" : "#38bdf8"}
        strokeDasharray="6 4"
        strokeWidth={1.8}
        vectorEffect="non-scaling-stroke"
      />
    );
  }

  if (activeTool === "wall") {
    const dx = previewPoint.x - p0.x;
    const dy = previewPoint.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (wallThickness / 2);
    const ny = (dx / len) * (wallThickness / 2);
    const pts = [
      `${p0.x + nx},${p0.y + ny}`,
      `${previewPoint.x + nx},${previewPoint.y + ny}`,
      `${previewPoint.x - nx},${previewPoint.y - ny}`,
      `${p0.x - nx},${p0.y - ny}`,
    ].join(" ");
    return (
      <polygon
        points={pts}
        fill="#38bdf8"
        fillOpacity={0.25}
        stroke="#38bdf8"
        strokeWidth={1.8}
        vectorEffect="non-scaling-stroke"
      />
    );
  }

  if (activeTool === "rectangle") {
    return (
      <rect
        x={Math.min(p0.x, previewPoint.x)}
        y={Math.min(p0.y, previewPoint.y)}
        width={Math.abs(previewPoint.x - p0.x)}
        height={Math.abs(previewPoint.y - p0.y)}
        fill="#38bdf8"
        fillOpacity={0.12}
        stroke="#38bdf8"
        strokeDasharray="6 4"
        strokeWidth={1.8}
        vectorEffect="non-scaling-stroke"
      />
    );
  }

  if (activeTool === "circle") {
    const r = distance(p0, previewPoint);
    return (
      <g>
        <circle
          cx={p0.x}
          cy={p0.y}
          r={r}
          fill="#38bdf8"
          fillOpacity={0.1}
          stroke="#38bdf8"
          strokeDasharray="6 4"
          strokeWidth={1.8}
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={p0.x}
          y1={p0.y}
          x2={previewPoint.x}
          y2={previewPoint.y}
          stroke="#38bdf8"
          strokeOpacity={0.6}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      </g>
    );
  }

  if (
    activeTool === "polyline" ||
    activeTool === "room" ||
    activeTool === "slab" ||
    activeTool === "balcony" ||
    activeTool === "ceiling" ||
    activeTool === "roof" ||
    activeTool === "mep"
  ) {
    const all = [...points, previewPoint];
    const ptsStr = all.map((p) => `${p.x},${p.y}`).join(" ");
    const color =
      activeTool === "room"
        ? "#22c55e"
        : activeTool === "roof"
        ? "#fb923c"
        : activeTool === "mep"
        ? "#34d399"
        : "#38bdf8";
    return activeTool !== "polyline" && activeTool !== "mep" && all.length >= 3 ? (
      <polygon
        points={ptsStr}
        fill={color}
        fillOpacity={0.15}
        stroke={color}
        strokeDasharray="5 3"
        strokeWidth={1.8}
        vectorEffect="non-scaling-stroke"
      />
    ) : (
      <polyline
        points={ptsStr}
        fill="none"
        stroke={color}
        strokeDasharray="5 3"
        strokeWidth={1.8}
        vectorEffect="non-scaling-stroke"
      />
    );
  }

  return null;
}

function MeasurementOverlay({
  p1,
  p2,
  distanceMm,
  unit,
}: {
  p1: Point2D;
  p2: Point2D;
  distanceMm: number;
  unit: Parameters<typeof formatDimension>[1];
}) {
  const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  const label = formatDimension(distanceMm, unit);
  return (
    <g>
      <line
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke="#f59e0b"
        strokeWidth={2}
        strokeDasharray="5 3"
      />
      <circle cx={p1.x} cy={p1.y} r={4} fill="#f59e0b" />
      <circle cx={p2.x} cy={p2.y} r={4} fill="#f59e0b" />
      <g transform={`translate(${mid.x}, ${mid.y - 16})`}>
        <rect
          x={-44}
          y={-11}
          width={88}
          height={20}
          rx={4}
          fill="#0d1117"
          stroke="#f59e0b"
          strokeWidth={1}
        />
        <text
          textAnchor="middle"
          y={3}
          fill="#fbbf24"
          fontSize={11}
          fontFamily="monospace"
          fontWeight={600}
        >
          {label}
        </text>
      </g>
    </g>
  );
}

function DraftHudOverlay({
  anchorScreen,
  previewScreen,
  anchorWorld,
  previewWorld,
  activeTool,
  unit,
}: {
  anchorScreen: Point2D;
  previewScreen: Point2D;
  anchorWorld: Point2D;
  previewWorld: Point2D;
  activeTool: string;
  unit: Parameters<typeof formatDimension>[1];
}) {
  const d = distance(anchorWorld, previewWorld);
  const angle = normalizeAngle(angleDegrees(anchorWorld, previewWorld));
  let text = `${formatDimension(d, unit)}  ${angle.toFixed(1)}°`;
  if (activeTool === "rectangle") {
    const w = Math.abs(previewWorld.x - anchorWorld.x);
    const h = Math.abs(previewWorld.y - anchorWorld.y);
    text = `${formatDimension(w, unit)} × ${formatDimension(h, unit)}`;
  } else if (activeTool === "circle") {
    text = `R: ${formatDimension(d, unit)}`;
  }

  const midX = (anchorScreen.x + previewScreen.x) / 2;
  const midY = (anchorScreen.y + previewScreen.y) / 2 - 18;

  return (
    <g transform={`translate(${midX}, ${midY})`}>
      <rect
        x={-68}
        y={-12}
        width={136}
        height={20}
        rx={4}
        fill="#0d1117"
        fillOpacity={0.92}
        stroke="#38bdf8"
        strokeWidth={1}
      />
      <text
        textAnchor="middle"
        y={2}
        fill="#e0f2fe"
        fontSize={10.5}
        fontFamily="monospace"
      >
        {text}
      </text>
    </g>
  );
}

function SnapIndicatorSvg({
  screenPoint,
  type,
}: {
  screenPoint: Point2D;
  type: SnapType;
}) {
  const { x, y } = screenPoint;
  const color = type === "grid" ? "#38bdf8" : "#f59e0b";

  return (
    <g transform={`translate(${x}, ${y})`}>
      {type === "endpoint" && (
        <rect
          x={-5}
          y={-5}
          width={10}
          height={10}
          fill="none"
          stroke={color}
          strokeWidth={1.8}
        />
      )}
      {type === "midpoint" && (
        <polygon
          points="0,-6 5.5,4.5 -5.5,4.5"
          fill="none"
          stroke={color}
          strokeWidth={1.8}
        />
      )}
      {type === "intersection" && (
        <g stroke={color} strokeWidth={1.8}>
          <line x1={-5} y1={-5} x2={5} y2={5} />
          <line x1={5} y1={-5} x2={-5} y2={5} />
        </g>
      )}
      {type === "center" && (
        <circle
          cx={0}
          cy={0}
          r={5.5}
          fill="none"
          stroke={color}
          strokeWidth={1.8}
        />
      )}
      {type === "nearest" && (
        <polygon
          points="0,-6 6,0 0,6 -6,0"
          fill="none"
          stroke={color}
          strokeWidth={1.8}
        />
      )}
      {type === "grid" && (
        <g stroke={color} strokeWidth={1.2} strokeOpacity={0.85}>
          <line x1={-5} y1={0} x2={5} y2={0} />
          <line x1={0} y1={-5} x2={0} y2={5} />
        </g>
      )}
      {type !== "grid" && (
        <text
          x={9}
          y={-7}
          fill={color}
          fontSize={9}
          fontFamily="monospace"
          fontWeight={600}
        >
          {type.toUpperCase()}
        </text>
      )}
    </g>
  );
}

function SelectionOverlaySvg({
  objects,
  allObjects,
  selectionBox,
  viewport,
  liveAngleDelta,
  onBeginResize,
  onBeginRotate,
}: {
  objects: CadObject[];
  allObjects: CadObject[];
  selectionBox: BoundingBox;
  viewport: Parameters<typeof worldToScreen>[1];
  liveAngleDelta: number | null;
  onBeginResize: (
    e: React.PointerEvent,
    objectId: string,
    handle: ResizeHandle
  ) => void;
  onBeginRotate: (e: React.PointerEvent, pivot: Point2D) => void;
}) {
  const topLeft = worldToScreen(
    { x: selectionBox.minX, y: selectionBox.minY },
    viewport
  );
  const bottomRight = worldToScreen(
    { x: selectionBox.maxX, y: selectionBox.maxY },
    viewport
  );
  const w = bottomRight.x - topLeft.x;
  const h = bottomRight.y - topLeft.y;
  const cx = (topLeft.x + bottomRight.x) / 2;
  const pivot = { x: selectionBox.cx, y: selectionBox.cy };

  const single = objects.length === 1 ? objects[0] : null;
  const isHostedOpening =
    single && (single.type === "door" || single.type === "window");

  let handles: Array<{
    id: ResizeHandle;
    screen: Point2D;
    targetObjId: string;
    cursor: string;
  }> = [];

  if (
    single &&
    (single.type === "line" ||
      single.type === "wall" ||
      single.type === "beam" ||
      single.type === "dimension")
  ) {
    handles = [
      {
        id: "start",
        screen: worldToScreen({ x: single.x1, y: single.y1 }, viewport),
        targetObjId: single.id,
        cursor: "pointer",
      },
      {
        id: "end",
        screen: worldToScreen({ x: single.x2, y: single.y2 }, viewport),
        targetObjId: single.id,
        cursor: "pointer",
      },
    ];
  } else if (single && single.type === "rectangle") {
    const c = getRectangleCorners(single);
    const s0 = worldToScreen(c[0], viewport);
    const s1 = worldToScreen(c[1], viewport);
    const s2 = worldToScreen(c[2], viewport);
    const s3 = worldToScreen(c[3], viewport);
    handles = [
      { id: "nw", screen: s0, targetObjId: single.id, cursor: "nwse-resize" },
      { id: "ne", screen: s1, targetObjId: single.id, cursor: "nesw-resize" },
      { id: "se", screen: s2, targetObjId: single.id, cursor: "nwse-resize" },
      { id: "sw", screen: s3, targetObjId: single.id, cursor: "nesw-resize" },
      {
        id: "n",
        screen: { x: (s0.x + s1.x) / 2, y: (s0.y + s1.y) / 2 },
        targetObjId: single.id,
        cursor: "ns-resize",
      },
      {
        id: "e",
        screen: { x: (s1.x + s2.x) / 2, y: (s1.y + s2.y) / 2 },
        targetObjId: single.id,
        cursor: "ew-resize",
      },
      {
        id: "s",
        screen: { x: (s2.x + s3.x) / 2, y: (s2.y + s3.y) / 2 },
        targetObjId: single.id,
        cursor: "ns-resize",
      },
      {
        id: "w",
        screen: { x: (s3.x + s0.x) / 2, y: (s3.y + s0.y) / 2 },
        targetObjId: single.id,
        cursor: "ew-resize",
      },
    ];
  } else if (single && single.type === "circle") {
    handles = [
      {
        id: "n",
        screen: worldToScreen(
          { x: single.cx, y: single.cy - single.radius },
          viewport
        ),
        targetObjId: single.id,
        cursor: "ns-resize",
      },
      {
        id: "e",
        screen: worldToScreen(
          { x: single.cx + single.radius, y: single.cy },
          viewport
        ),
        targetObjId: single.id,
        cursor: "ew-resize",
      },
      {
        id: "s",
        screen: worldToScreen(
          { x: single.cx, y: single.cy + single.radius },
          viewport
        ),
        targetObjId: single.id,
        cursor: "ns-resize",
      },
      {
        id: "w",
        screen: worldToScreen(
          { x: single.cx - single.radius, y: single.cy },
          viewport
        ),
        targetObjId: single.id,
        cursor: "ew-resize",
      },
    ];
  } else if (single && !isHostedOpening) {
    handles = [
      { id: "nw", screen: topLeft, targetObjId: single.id, cursor: "nwse-resize" },
      {
        id: "ne",
        screen: { x: bottomRight.x, y: topLeft.y },
        targetObjId: single.id,
        cursor: "nesw-resize",
      },
      {
        id: "se",
        screen: bottomRight,
        targetObjId: single.id,
        cursor: "nwse-resize",
      },
      {
        id: "sw",
        screen: { x: topLeft.x, y: bottomRight.y },
        targetObjId: single.id,
        cursor: "nesw-resize",
      },
    ];
  }

  // Keep reference to allObjects to avoid unused lint warnings
  void allObjects;

  return (
    <g>
      <rect
        x={topLeft.x}
        y={topLeft.y}
        width={Math.max(1, w)}
        height={Math.max(1, h)}
        fill="none"
        stroke="#38bdf8"
        strokeWidth={1}
        strokeDasharray="4 3"
        pointerEvents="none"
      />

      {!isHostedOpening && (
        <>
          <line
            x1={cx}
            y1={topLeft.y}
            x2={cx}
            y2={topLeft.y - 24}
            stroke="#38bdf8"
            strokeWidth={1}
            pointerEvents="none"
          />
          <circle
            cx={cx}
            cy={topLeft.y - 24}
            r={5.5}
            fill="#0d1117"
            stroke="#38bdf8"
            strokeWidth={1.8}
            style={{ cursor: "grab" }}
            onPointerDown={(e) => onBeginRotate(e, pivot)}
          />
          {liveAngleDelta !== null && (
            <text
              x={cx + 12}
              y={topLeft.y - 20}
              fill="#38bdf8"
              fontSize={10.5}
              fontFamily="monospace"
              pointerEvents="none"
            >
              {liveAngleDelta.toFixed(1)}°
            </text>
          )}
        </>
      )}

      {handles.map((handle) => (
        <rect
          key={handle.id}
          x={handle.screen.x - 4.5}
          y={handle.screen.y - 4.5}
          width={9}
          height={9}
          rx={1.5}
          fill="#0d1117"
          stroke="#38bdf8"
          strokeWidth={1.8}
          style={{ cursor: handle.cursor }}
          onPointerDown={(e) => onBeginResize(e, handle.targetObjId, handle.id)}
        />
      ))}
    </g>
  );
}
