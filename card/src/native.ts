/** Loads the target picker of Home Assistant, which dashboards only load when editing. */
interface Helpers {
  createCardElement(config: Record<string, unknown>): HTMLElement;
}
declare global {
  interface Window {
    loadCardHelpers?: () => Promise<Helpers>;
    customCards?: Record<string, unknown>[];
  }
}
type WithEditor = CustomElementConstructor & { getConfigElement?: () => Promise<unknown> };

let picker: Promise<boolean> | undefined;
export const loadPicker = (): Promise<boolean> => {
  picker ??= (async () => {
    if (customElements.get("ha-target-picker")) return true;
    const helpers = await window.loadCardHelpers?.();
    if (!helpers) return false;
    helpers.createCardElement({ type: "entities", entities: [] });
    await customElements.whenDefined("hui-entities-card");
    // The editor of any built-in card brings the selectors with it.
    await (customElements.get("hui-entities-card") as WithEditor).getConfigElement?.();
    await customElements.whenDefined("ha-selector");
    // The selector loads its picker when it is first drawn.
    if (!customElements.get("ha-target-picker")) {
      const seed = document.createElement("ha-selector") as HTMLElement & { selector?: unknown };
      seed.selector = { target: {} };
      seed.style.display = "none";
      document.querySelector("home-assistant")?.shadowRoot?.appendChild(seed);
      await customElements.whenDefined("ha-target-picker");
      seed.remove();
    }
    return true;
  })().catch(() => false);
  return picker;
};

type Item = string | { id: string };
interface PickerInside extends HTMLElement {
  _sections?: () => (string | { id: string })[];
  _getItems?: (...a: unknown[]) => Item[];
  _getExcludeItems?: (...a: unknown[]) => Item[];
}
const limited = new WeakSet<Element>();
/**
 * Leaves in the target picker only some kinds of target. Home Assistant has no option for
 * it, so this wraps what the picker lists; if it ever changes inside, every kind shows
 * again and the rest keeps working.
 */
export const limitPicker = (picker: Element, kinds: () => string[]): void => {
  const p = picker as PickerInside;
  if (limited.has(p)) return;
  limited.add(p);
  const shows = (id: string) => {
    const kind = id.split("_")[0]!;
    return !["entity", "device", "area", "floor", "label"].includes(kind) || kinds().includes(kind === "floor" ? "area" : kind);
  };
  const sections = p._sections;
  if (typeof sections === "function")
    p._sections = () => {
      const all = sections.call(p);
      if (!Array.isArray(all)) return all;
      const keep = all.filter((s) => typeof s === "string" || shows(s.id));
      const tidy = keep.filter((s, i) => typeof s !== "string" || (i > 0 && i < keep.length - 1));
      return tidy.length > 1 ? tidy : [];
    };
  for (const name of ["_getItems", "_getExcludeItems"] as const) {
    const get = p[name];
    if (typeof get !== "function") continue;
    let before: Item[] | undefined;
    let after: Item[] = [];
    p[name] = (...args) => {
      const all = get.apply(p, args);
      if (!Array.isArray(all) || all === before) return all === before ? after : all;
      const keep = all.filter((x) => typeof x === "string" || shows(x.id));
      before = all;
      // A group title needs something below it.
      after = keep.filter((x, i) => typeof x !== "string" || (i + 1 < keep.length && typeof keep[i + 1] !== "string"));
      return after;
    };
  }
};

/** Loads the form of the editors, which may not be there if this is the first one opened. */
export const loadEditor = async (): Promise<void> => {
  void loadPicker();
  if (customElements.get("ha-form")) return;
  const helpers = await window.loadCardHelpers?.();
  helpers?.createCardElement({ type: "tile", entity: "sun.sun" });
  await customElements.whenDefined("hui-tile-card");
  await (customElements.get("hui-tile-card") as WithEditor).getConfigElement?.();
};

/** The clipboard API needs https; many homes open Home Assistant over http. */
export const copyText = async (text: string, root: ParentNode & Node): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0;top:0";
    root.appendChild(area);
    area.select();
    const done = document.execCommand("copy");
    area.remove();
    return done;
  }
};

/** Whether the card is inside a popup, crossing shadow roots. */
export const inPopup = (el: Node): boolean => {
  let node: Node | null = el;
  while (node) {
    if (node instanceof Element && /dialog|popup|bottom-sheet/.test(node.localName)) return true;
    node = (node as Element).assignedSlot ?? node.parentNode ?? (node as ShadowRoot).host ?? null;
  }
  return false;
};
