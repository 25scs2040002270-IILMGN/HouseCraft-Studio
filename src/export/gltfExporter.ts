import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { CadProject } from "@/types/cad";
import { buildBuilding3DSpec } from "@/engine/scene3d";
import { buildExportableThreeGroup } from "@/engine/threeAssets";

/**
 * Exports the entire 3D house model (all visible floors, walls with openings,
 * doors, windows, slabs, columns, beams, stairs, furniture) as a binary .glb
 * ArrayBuffer or JSON .gltf string using Three.js GLTFExporter.
 */
export async function exportProjectToGltf(
  project: CadProject,
  binary = true
): Promise<ArrayBuffer | string> {
  const spec = buildBuilding3DSpec(project, true);
  const rootGroup = buildExportableThreeGroup(spec);
  const exporter = new GLTFExporter();

  return new Promise((resolve, reject) => {
    exporter.parse(
      rootGroup,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          resolve(JSON.stringify(result, null, 2));
        }
      },
      (error) => reject(error),
      { binary }
    );
  });
}
