import type { SceneGroup } from "./scene-order";

type Options = {
  /** Display label for a scene id. */
  label: (id: string) => string;
  /** Current order; the arranger never mutates it, it passes a new copy to `onChange`. */
  order: () => SceneGroup[];
  /** Currently selected scene id (highlighted). */
  current: () => string;
  onChange: (order: SceneGroup[]) => void;
  onSelect: (id: string) => void;
};

type Drag = { kind: "scene"; id: string } | { kind: "group"; index: number };

const clone = (groups: readonly SceneGroup[]) =>
  groups.map((group) => ({ name: group.name, scenes: [...group.scenes] }));

/** Index to insert at among `elements`, from the pointer's y against each element's middle. */
function insertionIndex(elements: readonly Element[], y: number): number {
  const index = elements.findIndex((element) => {
    const rect = element.getBoundingClientRect();
    return y < rect.top + rect.height / 2;
  });
  return index === -1 ? elements.length : index;
}

/**
 * Drag-and-drop list of the Scene picker's groups. Drag a scene to reorder it or move it
 * to another group; drag a group by its header to reorder groups; rename a group in
 * place; delete an empty group. Click a scene to select it.
 */
export function createSceneArranger(root: HTMLElement, options: Options) {
  const list = document.createElement("div");
  list.className = "arranger-list";
  const marker = document.createElement("div");
  marker.className = "arranger-marker";
  marker.hidden = true;
  root.append(list, marker);

  let drag: Drag | null = null;
  let drop: { group: number; index: number } | null = null;

  function render(): void {
    list.replaceChildren();
    options.order().forEach((group, groupIndex) => {
      const section = document.createElement("section");
      section.className = "arranger-group";
      section.dataset.group = String(groupIndex);

      const header = document.createElement("header");
      header.draggable = true;
      header.title = "Drag to reorder groups";
      const grip = document.createElement("span");
      grip.className = "arranger-grip";
      grip.textContent = "⋮⋮";
      const name = document.createElement("input");
      name.type = "text";
      name.value = group.name;
      name.placeholder = "Group name";
      name.setAttribute("aria-label", "Group name");
      name.addEventListener("change", () => {
        const next = clone(options.order());
        next[groupIndex]!.name = name.value.trim() || "Untitled";
        options.onChange(next);
      });
      // Typing in the name field must not start a group drag.
      name.addEventListener("mousedown", () => (header.draggable = false));
      name.addEventListener("blur", () => (header.draggable = true));
      header.append(grip, name);
      if (group.scenes.length === 0) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "arranger-remove";
        remove.textContent = "×";
        remove.title = "Delete empty group";
        remove.addEventListener("click", () => {
          const next = clone(options.order());
          next.splice(groupIndex, 1);
          options.onChange(next);
        });
        header.append(remove);
      }
      header.addEventListener("dragstart", (event) => {
        drag = { kind: "group", index: groupIndex };
        event.dataTransfer?.setData("text/plain", group.name);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        section.classList.add("dragging");
      });

      const rows = document.createElement("ol");
      for (const id of group.scenes) {
        const row = document.createElement("li");
        row.draggable = true;
        row.dataset.scene = id;
        row.classList.toggle("current", id === options.current());
        const rowGrip = document.createElement("span");
        rowGrip.className = "arranger-grip";
        rowGrip.textContent = "⋮⋮";
        const label = document.createElement("span");
        label.textContent = options.label(id);
        row.append(rowGrip, label);
        row.addEventListener("click", () => options.onSelect(id));
        row.addEventListener("dragstart", (event) => {
          drag = { kind: "scene", id };
          event.dataTransfer?.setData("text/plain", id);
          if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
          row.classList.add("dragging");
        });
        rows.append(row);
      }
      if (group.scenes.length === 0) {
        const empty = document.createElement("li");
        empty.className = "arranger-empty";
        empty.textContent = "Drop scenes here";
        rows.append(empty);
      }
      section.append(header, rows);
      list.append(section);
    });
  }

  function showMarker(y: number, left: number, width: number): void {
    const box = root.getBoundingClientRect();
    marker.hidden = false;
    marker.style.top = `${y - box.top + root.scrollTop - 1}px`;
    marker.style.left = `${left - box.left}px`;
    marker.style.width = `${width}px`;
  }

  function clearDrag(): void {
    drag = null;
    drop = null;
    marker.hidden = true;
    for (const element of list.querySelectorAll(".dragging")) element.classList.remove("dragging");
  }

  list.addEventListener("dragover", (event) => {
    if (!drag) return;
    const groups = [...list.querySelectorAll<HTMLElement>(".arranger-group")];
    if (drag.kind === "group") {
      const index = insertionIndex(groups, event.clientY);
      drop = { group: index, index: 0 };
      const edge = groups[index]?.getBoundingClientRect().top ?? groups.at(-1)!.getBoundingClientRect().bottom;
      const box = list.getBoundingClientRect();
      showMarker(edge - 3, box.left, box.width);
    } else {
      const section = (event.target as Element).closest<HTMLElement>(".arranger-group")
        ?? groups[insertionIndex(groups, event.clientY) - 1] ?? groups[0];
      if (!section) return;
      const rows = [...section.querySelectorAll<HTMLElement>("li[data-scene]")];
      const index = insertionIndex(rows, event.clientY);
      drop = { group: Number(section.dataset.group), index };
      const listRect = section.querySelector("ol")!.getBoundingClientRect();
      const edge = rows[index]?.getBoundingClientRect().top
        ?? rows.at(-1)?.getBoundingClientRect().bottom
        ?? listRect.top + listRect.height / 2;
      showMarker(edge, listRect.left, listRect.width);
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  });

  list.addEventListener("drop", (event) => {
    event.preventDefault();
    if (!drag || !drop) return clearDrag();
    const next = clone(options.order());
    if (drag.kind === "group") {
      const [moved] = next.splice(drag.index, 1);
      next.splice(drop.group > drag.index ? drop.group - 1 : drop.group, 0, moved!);
    } else {
      const id = drag.id;
      const target = next[drop.group]!;
      let index = drop.index;
      const from = next.find((group) => group.scenes.includes(id))!;
      const fromIndex = from.scenes.indexOf(id);
      from.scenes.splice(fromIndex, 1);
      if (from === target && fromIndex < index) index -= 1;
      target.scenes.splice(index, 0, id);
    }
    clearDrag();
    options.onChange(next);
  });

  list.addEventListener("dragend", clearDrag);
  list.addEventListener("dragleave", (event) => {
    if (!list.contains(event.relatedTarget as Node | null)) marker.hidden = true;
  });

  render();
  return { render };
}
