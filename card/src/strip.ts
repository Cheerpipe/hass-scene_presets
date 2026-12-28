/** The presets in one line: the favorites, and then every category, each one after its name. */
export interface Entry {
  /** The same preset is in its category and, if it is one, among the favorites. */
  key: string;
  section: string;
  preset: string;
  /** The first of its section, after the name. */
  first: boolean;
}
export interface Sizes {
  closed: number;
  open: number;
  name: number;
  gap: number;
}
export interface Strip {
  entries: Entry[];
  /** Where each one starts. The first of a section starts with its name. */
  at: number[];
  width: number;
}

export const toEntries = (sections: { id: string; presets: string[] }[]): Entry[] =>
  sections.flatMap((s) => s.presets.map((preset, i) => ({ key: `${s.id}:${preset}`, section: s.id, preset, first: !i })));

export const measure = (entries: Entry[], active: string | undefined, size: Sizes): Strip => {
  let x = 0;
  const at = entries.map((e) => {
    const start = x;
    if (e.first && e.section) x += size.name + size.gap;
    x += (e.preset === active ? size.open : size.closed) + size.gap;
    return start;
  });
  return { entries, at, width: Math.max(0, x - size.gap) };
};

/** The entry at a point of the line. */
export const entryAt = (s: Strip, x: number): number => {
  let i = 0;
  while (i + 1 < s.at.length && s.at[i + 1]! <= x) i++;
  return i;
};

/**
 * The entry that says the category: the first one on screen. Near the end the line cannot
 * go on, so the point moves to the right to reach the last categories too.
 */
export const reading = (s: Strip, x: number, screen: number, edge: number): number => {
  const left = Math.max(0, s.width - screen - x);
  const end = s.width > screen ? Math.max(0, 1 - left / screen) : 0;
  return entryAt(s, x + edge + end * Math.max(0, screen - 2 * edge));
};

/** The nearest entry with a preset. */
export const nearest = (s: Strip, x: number, preset: string): number => {
  let best = -1;
  s.entries.forEach((e, i) => {
    if (e.preset === preset && (best < 0 || Math.abs(s.at[i]! - x) < Math.abs(s.at[best]! - x))) best = i;
  });
  return best;
};

/** How far what is at x moved when the line changed: a preset opened or closed, or a new favorite. */
export const shift = (before: Strip, now: Strip, x: number): number => {
  for (let i = entryAt(before, x); i < before.entries.length; i++) {
    const n = now.entries.findIndex((e) => e.key === before.entries[i]!.key);
    if (n >= 0) return now.at[n]! - before.at[i]!;
  }
  return 0;
};
