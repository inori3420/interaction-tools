import type { MotionScene } from "../define-scene";
import cargokiteGallery from "./cargokite-gallery";

export type MotionProject = Readonly<{ name: string; scenes: readonly MotionScene[] }>;

// Scene registry, grouped by project. The Scene picker shows one group per project, in
// this order. Add each new scene module to its project here.
export const motionProjects: readonly MotionProject[] = [
  {
    name: "Examples",
    scenes: [cargokiteGallery],
  },
];

export const motionScenes: readonly MotionScene[] = motionProjects.flatMap((project) => project.scenes);
