import { motionProjects } from "../motion/scenes";

/** One group of the Scene picker: a project name and its scene ids, in picker order. */
export type SceneGroup = { name: string; scenes: string[] };

const STORAGE_KEY = "interaction-tools:scene-order:v1";

/** Groups and order as registered in `src/motion/scenes/index.ts`. */
export function defaultOrder(): SceneGroup[] {
  return motionProjects.map((project) => ({
    name: project.name,
    scenes: project.scenes.map((scene) => scene.id),
  }));
}

/**
 * Fit a saved order to the current registry: drop ids that no longer exist (and
 * duplicates), and add scenes the saved order doesn't know yet at the end of the group
 * named like their registry project (created at the end if it's gone).
 */
function reconcile(saved: readonly SceneGroup[]): SceneGroup[] {
  const known = new Set(defaultOrder().flatMap((group) => group.scenes));
  const placed = new Set<string>();
  const groups = saved.map((group) => ({
    name: String(group.name),
    scenes: (Array.isArray(group.scenes) ? group.scenes : []).filter((id) => {
      if (!known.has(id) || placed.has(id)) return false;
      placed.add(id);
      return true;
    }),
  }));
  for (const project of defaultOrder()) {
    const missing = project.scenes.filter((id) => !placed.has(id));
    if (missing.length === 0) continue;
    let group = groups.find((candidate) => candidate.name === project.name);
    if (!group) {
      group = { name: project.name, scenes: [] };
      groups.push(group);
    }
    group.scenes.push(...missing);
  }
  return groups;
}

export function loadOrder(): SceneGroup[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as unknown;
      if (Array.isArray(saved)) return reconcile(saved as SceneGroup[]);
    }
  } catch {
    // Unreadable or unavailable storage: fall back to the registry order.
  }
  return defaultOrder();
}

export function saveOrder(groups: readonly SceneGroup[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(groups));
  } catch {
    // Storage unavailable: the order just won't persist.
  }
}

export function clearOrder(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}
