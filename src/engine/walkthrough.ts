import type { CadObject, FloorLevel, StaircaseObject, WallObject } from "@/types/cad";
import { findContainingRoom, pointToSegmentDistance } from "@/engine/geometry";
import { computeWallSolidSpans, getWallBasis, getWallOpenings } from "@/engine/walls";

export interface WalkthroughStepResult {
  xM: number;
  zM: number;
  floorId: string;
  floorElevationM: number;
  stairClimbOffsetM: number;
  roomLabel: string | null;
  collided: boolean;
}

const MM_TO_M = 0.001;
const M_TO_MM = 1000;

/**
 * Resolves first-person movement in metres with wall collision detection
 * (honoring door openings so players can walk through doorways) and
 * staircase floor-level transitions.
 */
export function resolveWalkthroughMove(
  currentXM: number,
  currentZM: number,
  targetXM: number,
  targetZM: number,
  currentFloorId: string,
  objects: CadObject[],
  floors: FloorLevel[],
  playerRadiusM = 0.28
): WalkthroughStepResult {
  const floor = floors.find((f) => f.id === currentFloorId) ?? floors[0];
  const floorObjects = objects.filter(
    (o) => o.floorId === floor.id && o.visible
  );
  const walls = floorObjects.filter((o): o is WallObject => o.type === "wall");

  const collidesAt = (xm: number, zm: number): boolean => {
    const pxMm = xm * M_TO_MM;
    const pzMm = zm * M_TO_MM;
    const radMm = playerRadiusM * M_TO_MM;

    for (const wall of walls) {
      const { length, tx, ty } = getWallBasis(wall);
      const openings = getWallOpenings(wall, floorObjects).filter(
        (op) => op.opening.type === "door"
      );
      const spans = computeWallSolidSpans(length, openings);
      const minClearance = wall.thickness / 2 + radMm;

      for (const sp of spans) {
        const a = { x: wall.x1 + tx * sp.start, y: wall.y1 + ty * sp.start };
        const b = { x: wall.x1 + tx * sp.end, y: wall.y1 + ty * sp.end };
        const { dist } = pointToSegmentDistance({ x: pxMm, y: pzMm }, a, b);
        if (dist < minClearance) {
          return true;
        }
      }
    }
    return false;
  };

  let nextX = targetXM;
  let nextZ = targetZM;
  let collided = false;

  if (collidesAt(nextX, nextZ)) {
    collided = true;
    // Slide along X or Z axis independently
    if (!collidesAt(targetXM, currentZM)) {
      nextX = targetXM;
      nextZ = currentZM;
    } else if (!collidesAt(currentXM, targetZM)) {
      nextX = currentXM;
      nextZ = targetZM;
    } else {
      nextX = currentXM;
      nextZ = currentZM;
    }
  }

  // Check if player is walking on a staircase on this floor
  const pxMm = nextX * M_TO_MM;
  const pzMm = nextZ * M_TO_MM;
  let stairClimbOffsetM = 0;

  const stairs = floorObjects.filter(
    (o): o is StaircaseObject => o.type === "staircase"
  );
  for (const st of stairs) {
    const rad = (-st.rotation * Math.PI) / 180;
    const dx = pxMm - st.x;
    const dy = pzMm - st.y;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    if (lx >= 0 && lx <= st.runLength && Math.abs(ly) <= st.width / 2) {
      const t = Math.max(0, Math.min(1, lx / Math.max(1, st.runLength)));
      stairClimbOffsetM = t * st.totalHeight * MM_TO_M;
      break;
    }
  }

  const room = findContainingRoom({ x: pxMm, y: pzMm }, objects, floor.id);

  return {
    xM: nextX,
    zM: nextZ,
    floorId: floor.id,
    floorElevationM: floor.elevationMm * MM_TO_M,
    stairClimbOffsetM,
    roomLabel: room ? room.label : null,
    collided,
  };
}
