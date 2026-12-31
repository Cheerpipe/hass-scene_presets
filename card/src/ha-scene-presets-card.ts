import {
  mdiArrowLeft, mdiChevronDown, mdiLightbulbOffOutline, mdiMagnify, mdiPlay, mdiShuffleVariant,
  mdiStar, mdiStarOutline, mdiStop, mdiTune, mdiAlertCircleOutline,
} from "@mdi/js";
import { html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { live } from "lit/directives/live.js";
import { belongs, css as rgb, darkInk, matchPreset, xyToRgb } from "./color.ts";
import { EDITOR } from "./editor.ts";
import { context, KINDS, plainText, preload, sameIds, validate, type Context, type Part } from "./config.ts";
import { localize } from "./localize.ts";
import { copyText, inPopup, limitPicker, loadEditor, loadPicker } from "./native.ts";
import { ACTIVE, DEFAULTS, ENTITIES, SENSOR, Settings, type Setting } from "./settings.ts";
import { ASSETS, changeFavorites, loadFavorites, loadPresets, loadScenes, readFavorites, readLast, writeFavorites, writeLast, type Last } from "./store.ts";
import { measure, nearest, reading, shift, toEntries, type Entry, type Sizes, type Strip } from "./strip.ts";
import { styles } from "./styles.ts";
import { Swipe } from "./swipe.ts";
import { answers, isEmpty, KEYS, list, resolve, toggleLight } from "./targets.ts";
import type { ActiveScene, CardConfig, DynamicScene, HassEntity, HomeAssistant, Preset, PresetData, Target, TargetIds } from "./types.ts";

declare const __VERSION__: string;

const TAG = "scene-presets-card";
const STEPS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100, 110, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270, 285, 300];
/** With an interval of 0 the integration would change colors without a pause. */
const MIN_EVERY = 5;
const ANY_DEVICE = () => true;
const COLOR_MODES = ["xy", "hs", "rgb", "rgbw", "rgbww"];
/** Options that change how it looks, not what is chosen: they do not open it again. */
const LOOKS = ["title", "color", "hide", "plain", "grid_options", "visibility", "view_layout"];
const content = (c: CardConfig | undefined): string =>
  JSON.stringify(c && Object.entries(c).filter(([k]) => !LOOKS.includes(k)));
/** A color of the color picker of Home Assistant, by name, or any CSS color. */
const accent = (c: string | undefined): string =>
  !c ? "" : /^[a-z-]+$/.test(c) ? `var(--${c}-color, ${c})` : c;
const FAVORITES = "favorites";
/** What is seen of the preset before the one that is on. */
const PEEK = 24;
const WATCHED = [SENSOR, ACTIVE, ...Object.values(ENTITIES)];

const icon = (path: string): TemplateResult =>
  html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>`;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const near = (a: number[], x: number): number =>
  a.reduce((b, y, i) => (Math.abs(y - x) < Math.abs(a[b]! - x) ? i : b), 0);
const calm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Changes to a running scene that wait to be sent. */
interface Change {
  interval?: number;
  transition?: number;
  brightness?: number | null;
}

class ScenePresetsCard extends LitElement {
  static override styles = styles;

  static async preload(_config: CardConfig, hass: HomeAssistant): Promise<void> {
    await Promise.allSettled([loadPresets(hass), loadScenes(hass), loadPicker()]);
  }
  static getStubConfig(hass: HomeAssistant, entities: string[] = [], fallback: string[] = []): Partial<CardConfig> {
    const id = [...entities, ...fallback, ...Object.keys(hass.states)].find(
      (x) => x.startsWith("light.") && (hass.states[x]?.attributes.supported_color_modes as string[] | undefined)?.some((m) => COLOR_MODES.includes(m)),
    );
    return id ? { targets: { entity_id: [id] } } : {};
  }
  static async getConfigElement(): Promise<HTMLElement> {
    await loadEditor();
    return document.createElement(EDITOR);
  }

  private _hass?: HomeAssistant;
  private config?: CardConfig;
  private data?: PresetData;
  private failed = false;
  private scenes: DynamicScene[] = [];
  private last?: Last;
  private target: Target = {};
  private favorites: string[] = [];
  private category = FAVORITES;
  private tab: "lights" | "settings" = "lights";
  private browsing = false;
  private query = "";
  private picker = false;
  private context: Context = { start: {}, search: KINDS };
  private plain = false;
  private copied?: boolean;
  /** Preset just asked for: shown at once, before the lights get there. */
  private asked?: { preset: string; until: number };
  private askedPower?: { on: boolean; until: number };
  private change: Change = {};
  private drag?: { key: string; value: number };
  private typing?: { key: string; text: string };
  private opening = true;
  private session = 0;
  private restartTimer?: ReturnType<typeof setTimeout>;
  private settings = new Settings(() => this.requestUpdate());

  // Worked out once per update, in willUpdate.
  /** Lights it offers and lights that are chosen: only the ones that answer. */
  private pool: string[] = [];
  private lights: string[] = [];
  /** The same, with the ones that do not answer: they come back by themselves. */
  private everyPool: string[] = [];
  private everyLight: string[] = [];
  private lit: string[] = [];
  private scene?: DynamicScene;
  /** Every scene that changes by itself on lights this card offers, also on the ones that are not chosen. */
  private running: DynamicScene[] = [];
  private active?: Preset;
  private poolCache?: { refs: unknown[]; pool: string[]; lights: string[] };
  private scopeCache?: { refs: unknown[]; ids: Set<string> };
  private filterCache?: { ids: Set<string> | undefined; out: string; filter: (s: HassEntity) => boolean };
  private shownActive?: string;

  private entries: Entry[] = [];
  private strip?: Strip;
  private fan?: HTMLElement;
  /** The card is moving the line of presets. */
  private steering = false;
  private steerTimer?: ReturnType<typeof setTimeout>;
  private swipe = new Swipe();

  // ---- Home Assistant
  setConfig(config: CardConfig): void {
    validate(config);
    const same = content(this.config) === content(config);
    this.config = config;
    if (this.isConnected) this.plain = config.plain ?? inPopup(this);
    if (!same) this.opening = true;
    this.requestUpdate();
  }
  set hass(hass: HomeAssistant) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this.concerns(old, hass)) this.requestUpdate();
    if (old && old.states[SENSOR] !== hass.states[SENSOR]) void this.refresh();
  }
  get hass(): HomeAssistant | undefined {
    return this._hass;
  }
  getCardSize(): number {
    return 10;
  }
  getGridOptions(): Record<string, unknown> {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  /** Most updates of Home Assistant are about other entities: they draw nothing. */
  private concerns(a: HomeAssistant, b: HomeAssistant): boolean {
    if (a.entities !== b.entities || a.devices !== b.devices || a.areas !== b.areas) return true;
    if (a.floors !== b.floors || a.locale !== b.locale || a.themes !== b.themes) return true;
    if (a.states === b.states) return false;
    const changed = (id: string) => a.states[id] !== b.states[id];
    return WATCHED.some(changed) || this.everyPool.some(changed) || this.groups().some(changed);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.plain = this.config?.plain ?? inPopup(this);
    this.opening = true;
    document.addEventListener("visibilitychange", this.onVisible);
    this.requestUpdate();
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener("visibilitychange", this.onVisible);
    this.swipe.stop();
    // A change made right before closing is still sent.
    if (this.restartTimer) this.restartNow();
    this.session++;
  }
  private onVisible = (): void => {
    if (!document.hidden) void this.refresh();
  };

  // ---- State when it opens
  /** Cards with the same lights share what was applied last. */
  private get key(): string {
    const { start, available } = this.context;
    return JSON.stringify(available && !sameIds(start, available) ? [start, available] : start);
  }
  private groups(): string[] {
    return [...list(this.target.entity_id), ...list(this.context.available?.entity_id)];
  }
  /** The lights the card offers, or undefined for all of them. With `add_lights`, the search can add others. */
  private scope(): Set<string> | undefined {
    const hass = this._hass!;
    const { available } = this.context;
    if (!available) return undefined;
    const refs = [available, hass.entities, hass.devices, hass.areas, ...list(available.entity_id).map((id) => hass.states[id])];
    if (!this.scopeCache || refs.length !== this.scopeCache.refs.length || refs.some((r, i) => r !== this.scopeCache!.refs[i])) {
      const cut = new Set(resolve(hass, available.exclude));
      const ids = resolve(hass, available).filter((id) => !cut.has(id));
      const before = this.scopeCache?.ids;
      // The same set while nothing changes: the picker caches its lists by filter.
      const same = before && before.size === ids.length && ids.every((id) => before.has(id));
      this.scopeCache = { refs, ids: same ? before : new Set(ids) };
    }
    return this.scopeCache.ids;
  }
  /** What the search of Home Assistant can offer. */
  private entityFilter(): (s: HassEntity) => boolean {
    const ids = this.context.more ? undefined : this.scope();
    const out = this.everyPool.filter((id) => !this.ready(id)).join();
    if (!this.filterCache || this.filterCache.ids !== ids || this.filterCache.out !== out)
      this.filterCache = {
        ids,
        out,
        filter: (s) => {
          if (!/^(light|group)\./.test(s.entity_id)) return false;
          const lights = resolve(this._hass!, { entity_id: s.entity_id });
          return lights.some(this.ready) && (!ids || lights.every((id) => ids.has(id)));
        },
      };
    return this.filterCache.filter;
  }
  private shown(part: Part): boolean {
    return !this.config?.hide?.includes(part);
  }

  private async open(): Promise<void> {
    const hass = this._hass!;
    const config = this.config!;
    const session = ++this.session;
    this.context = context(hass, config);
    this.settings.preload(preload(config.settings));
    this.target = this.context.start;
    this.tab = config.tab === "settings" ? "settings" : "lights";
    this.browsing = false;
    this.query = "";
    this.change = {};
    this.asked = this.askedPower = this.typing = this.drag = undefined;
    this.last = undefined;
    this.shownActive = undefined;
    this.favorites = readFavorites();
    void loadPicker().then((ok) => {
      this.picker = ok;
      this.requestUpdate();
    });
    try {
      const [data, scenes, last, favorites] = await Promise.all([loadPresets(hass), loadScenes(hass), readLast(hass, this.key), loadFavorites(hass)]);
      if (session !== this.session) return;
      this.favorites = favorites;
      this.data = data;
      this.scenes = scenes;
      this.last = last;
      this.failed = false;
      const categories = this.categories();
      const ready = this.readyPreset();
      this.category = FAVORITES;
      this.category = config.category
        ? (categories.find((c) => c.id === config.category || plainText(c.name) === plainText(config.category!))?.id ?? FAVORITES)
        : ready && !this.list().includes(ready)
          ? ready.categoryId
          : this.list().length
            ? FAVORITES
            : (categories[0]?.id ?? FAVORITES);
      this.restoreTarget();
      this.showActiveCategory();
    } catch {
      if (session !== this.session) return;
      this.failed = true;
    }
    this.requestUpdate();
  }

  /** The lights of the scene that is on now, when it is not on all the lights of the card. */
  private restoreTarget(): void {
    const hass = this._hass!;
    if (isEmpty(this.target) && !this.context.available) {
      // A card for the whole home goes on with the scene that is running, or with its last lights.
      const running = this.scenes[0];
      if (this.last && !isEmpty(this.last.target) && (!running || this.sceneOf(this.included(this.last.target)))) this.target = this.last.target;
      else if (running) this.target = { entity_id: [...running.parameters.light_entity_ids] };
      return;
    }
    // A light that does not answer says nothing about what was chosen.
    const pool = this.included(this.target).filter(this.ready);
    const scene = this.sceneOf(pool);
    const inScene = new Set(scene ? this.lightsOf(scene).filter(this.ready) : []);
    if (this.last?.target && !isEmpty(this.last.target)) {
      const before = this.included(this.last.target).filter(this.ready);
      const same = scene
        ? before.length === inScene.size && before.every((id) => inScene.has(id))
        : this.shows(before) === this.last.preset;
      if (same) {
        this.target = this.last.target;
        return;
      }
    }
    if (!scene) return;
    for (const id of pool)
      if (!inScene.has(id)) this.target = toggleLight(hass, this.target, id);
  }

  /** Opens where the scene that is on is, unless it is one of the favorites on screen. */
  private showActiveCategory(): void {
    const ids = this.included(this.target);
    if (!ids.some(this.isOn)) return;
    const active = this.preset(this.sceneOf(ids)?.parameters.preset_id ?? this.shows(ids));
    if (active && !this.list().includes(active)) this.category = active.categoryId;
  }

  private async refresh(): Promise<void> {
    const session = this.session;
    if (!this._hass || !this.isConnected) return;
    try {
      const scenes = await loadScenes(this._hass);
      if (session !== this.session) return;
      this.scenes = scenes;
      this.requestUpdate();
    } catch {
      // Disconnected: the next change asks again.
    }
  }

  // ---- What is on
  private included(target: Target): string[] {
    const cut = new Set(resolve(this._hass!, target.exclude));
    const scope = this.scope();
    const fits = (id: string) => !scope || scope.has(id) || (!!this.context.more && this.addable(target, id));
    return resolve(this._hass!, target).filter((id) => !cut.has(id) && fits(id));
  }
  /** The lights of the card, and then the ones added to them. One that is tapped to leave it out is still here. */
  private offered(scope: Set<string>): string[] {
    if (!this.context.more) return [...scope];
    return [...new Set([...scope, ...resolve(this._hass!, this.target).filter((id) => this.addable(this.target, id))])];
  }
  /** One the card leaves out on purpose only comes in by its own name, not with its area or its group. */
  private addable(target: Target, id: string): boolean {
    return list(target.entity_id).includes(id) || !resolve(this._hass!, this.context.available?.exclude).includes(id);
  }
  /** The integration takes some groups for one light: here they are their lights. */
  private lightsOf(scene: DynamicScene): string[] {
    return resolve(this._hass!, { entity_id: scene.parameters.light_entity_ids });
  }
  /** The lights of a scene that this card offers. */
  private reached(scene: DynamicScene): string[] {
    return this.lightsOf(scene).filter((id) => this.everyPool.includes(id));
  }
  /** What the switch shows: off means that no scene is changing these lights. */
  private get up(): boolean {
    return !!this.lit.length || !!this.running.length;
  }
  private sceneOf(ids: string[]): DynamicScene | undefined {
    let best: DynamicScene | undefined;
    let most = 0;
    for (const s of this.scenes) {
      const n = this.lightsOf(s).filter((id) => ids.includes(id)).length;
      if (n > most) [best, most] = [s, n];
    }
    return best;
  }
  private ready = (id: string): boolean => answers(this._hass!, id);
  private isOn = (id: string): boolean => this._hass!.states[id]?.state === "on";

  /** The preset the lights show, for a scene that does not change (nobody keeps track of it). */
  private shows(ids: string[]): string | undefined {
    const states = ids.filter(this.isOn).map((id) => this._hass!.states[id]!);
    if (!states.length || !this.data) return undefined;
    const last = this.last;
    if (last && Date.now() < last.until) return last.preset;
    const applied = this.appliedTo(ids);
    if (applied) return applied;
    const colors: [number, number][] = [];
    let white = 0;
    let sum = 0;
    for (const s of states) {
      sum += Number(s.attributes.brightness ?? 0);
      const modes: string[] = s.attributes.supported_color_modes ?? [];
      if (!modes.some((m) => COLOR_MODES.includes(m))) continue;
      if (s.attributes.color_mode === "color_temp" || !s.attributes.xy_color) white++;
      else colors.push(s.attributes.xy_color);
    }
    const before = last && this.data.presets.find((p) => p.id === last.preset);
    const fits = before ? (belongs(colors, before) * colors.length) / (colors.length + white || 1) : 0;
    if (!colors.length && !white) return before?.id;
    if (before && !white && belongs(colors, before, 0.022) === 1) return before.id;
    const seen = white ? undefined : matchPreset(colors, sum / states.length, this.data.presets);
    return seen ?? (fits >= 0.7 ? before!.id : undefined);
  }

  /** The integration remembers it, until the lights are turned off or take other colors. */
  private appliedTo(ids: string[]): string | undefined {
    const scenes: ActiveScene[] = this._hass!.states[ACTIVE]?.attributes.scenes ?? [];
    const lit = ids.filter(this.isOn);
    const of = (s: ActiveScene) => lit.filter((id) => s.lights.includes(id)).length;
    const best = scenes.filter((s) => !s.dynamic).sort((a, b) => of(b) - of(a))[0];
    return best && of(best) >= lit.length / 2 ? best.preset_id : undefined;
  }

  private value<T extends number | boolean>(key: Setting): T {
    return this.settings.get<T>(this._hass!, key);
  }
  /** A running scene has its own values: they win over the settings. */
  private get moving(): boolean {
    return !!this.scene || this.value<boolean>("dynamic");
  }
  private get every(): number {
    return Math.max(MIN_EVERY, this.change.interval ?? this.scene?.interval ?? this.value<number>("every"));
  }
  private get mix(): number {
    return Math.min(this.every, this.change.transition ?? this.scene?.parameters.transition ?? this.value<number>("mix"));
  }
  private get fade(): number {
    return this.value<boolean>("customFade") ? this.value<number>("fade") : 1;
  }
  /** Brightness chosen by hand (1–255), or undefined to use the preset's. */
  private get ownBrightness(): number | undefined {
    if (this.change.brightness !== undefined) return this.change.brightness ?? undefined;
    if (this.scene) return this.scene.parameters.brightness || undefined;
    return this.value<boolean>("customBrightness") ? Math.max(1, this.value<number>("brightness")) : undefined;
  }

  protected override willUpdate(): void {
    const hass = this._hass;
    if (!hass || !this.config) return;
    if (this.opening) {
      this.opening = false;
      void this.open();
    }
    const scope = this.scope();
    const groups = list(this.target.entity_id).map((id) => hass.states[id]);
    const refs = [this.target, scope, hass.entities, hass.devices, hass.areas, ...groups];
    if (!this.poolCache || refs.length !== this.poolCache.refs.length || refs.some((r, i) => r !== this.poolCache!.refs[i])) {
      const pool = scope ? this.offered(scope) : resolve(hass, this.target);
      this.poolCache = { refs, pool, lights: this.included(this.target) };
    }
    this.everyPool = this.poolCache.pool;
    this.everyLight = this.poolCache.lights;
    this.pool = this.everyPool.filter(this.ready);
    this.lights = this.everyLight.filter(this.ready);
    this.lit = this.lights.filter(this.isOn);
    this.scene = this.sceneOf(this.lights);
    this.running = this.scenes.filter((s) => this.reached(s).some(this.isOn));
    if (this.asked && Date.now() > this.asked.until) this.asked = undefined;
    if (this.askedPower && (Date.now() > this.askedPower.until || this.askedPower.on === this.up)) this.askedPower = undefined;
    const id = this.asked?.preset ?? (this.lit.length ? (this.scene?.parameters.preset_id ?? this.shows(this.lights)) : undefined);
    this.active = id ? this.preset(id) : undefined;
  }
  private preset(id: string | undefined): Preset | undefined {
    return id ? this.data?.presets.find((p) => p.id === id) : undefined;
  }

  /** The preset the switch turns the lights on with. */
  private readyPreset(): Preset | undefined {
    const own = this.config?.settings?.preset;
    const named = own ? this.data?.presets.find((p) => p.id === own || plainText(p.name) === plainText(own)) : undefined;
    return named ?? this.preset(this.last?.preset);
  }
  private categories(): PresetData["categories"] {
    const all = this.data?.categories ?? [];
    const only = list(this.config?.categories).map(plainText);
    return only.length ? all.filter((c) => only.includes(plainText(c.id)) || only.includes(plainText(c.name))) : all;
  }

  protected override updated(_changed: PropertyValues): void {
    const picker = this.renderRoot.querySelector("ha-target-picker");
    if (picker && this.context.search.length < KINDS.length) limitPicker(picker, () => this.context.search);
    this.arrange();
  }

  // ---- The line of presets
  private sections(): { id: string; presets: string[] }[] {
    const all = this.categories().map((c) => ({ id: c.id, presets: this.data!.presets.filter((p) => p.categoryId === c.id).map((p) => p.id) }));
    const shown = new Set(all.flatMap((s) => s.presets));
    const favorites = this.favorites.filter((id) => shown.has(id));
    if (favorites.length) all.unshift({ id: FAVORITES, presets: favorites });
    // One that is on and belongs to a category this card does not show.
    if (this.active && !shown.has(this.active.id)) all.unshift({ id: "", presets: [this.active.id] });
    return all;
  }

  /** After every update: what was on screen stays there, and a preset that starts comes into view. */
  private arrange(): void {
    const fan = this.browsing || !this.data ? undefined : (this.renderRoot.querySelector<HTMLElement>(".fan") ?? undefined);
    const before = fan === this.fan ? this.strip : undefined;
    this.fan = fan?.clientWidth && this.entries.length ? fan : undefined;
    if (!fan || !this.fan) return;
    const css = getComputedStyle(fan);
    const px = (name: string) => parseFloat(css.getPropertyValue(name));
    const size: Sizes = { closed: px("--closed"), open: px("--open"), name: px("--name"), gap: parseFloat(css.columnGap) };
    const active = this.active?.id;
    const strip = (this.strip = measure(this.entries, active, size));
    const was = this.shownActive;
    this.shownActive = active ?? "";
    if (!before || was === undefined) {
      const mine = strip.entries.findIndex((e) => e.section === this.category && e.preset === active);
      this.show(mine >= 0 ? mine : Math.max(0, strip.entries.findIndex((e) => e.section === this.category)), true);
      return;
    }
    const moved = shift(before, strip, fan.scrollLeft);
    if (moved) {
      this.steer();
      fan.scrollLeft += moved;
    }
    if (!strip.entries.some((e) => e.section === this.category)) this.readCategory();
    if (was === this.shownActive) return;
    this.unfold(fan, strip, size, was);
    const i = active ? nearest(strip, fan.scrollLeft, active) : -1;
    if (i < 0) return;
    const { section } = strip.entries[i]!;
    if (section && section !== this.category) {
      this.category = section;
      this.requestUpdate();
    }
    this.show(i);
  }
  /** The ones on screen open and close little by little. The others already have their size. */
  private unfold(fan: HTMLElement, strip: Strip, size: Sizes, was: string): void {
    if (calm()) return;
    const x = fan.scrollLeft;
    const all = fan.querySelectorAll(".it");
    strip.entries.forEach((e, i) => {
      if (e.preset !== was && e.preset !== this.shownActive) return;
      if (strip.at[i]! + size.open < x || strip.at[i]! > x + fan.clientWidth) return;
      const [from, to] = e.preset === was ? [size.open, size.closed] : [size.closed, size.open];
      all[i]?.animate([{ flexBasis: `${from}px` }, { flexBasis: `${to}px` }], { duration: 340, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    });
  }
  /** Brings a preset to the left, with the name of its category or a bit of the one before. */
  private show(i: number, now = false): void {
    const { fan, strip } = this;
    if (!fan || !strip || i < 0) return;
    const x = Math.max(0, strip.at[i]! - (strip.entries[i]!.first ? 0 : PEEK));
    const far = Math.abs(x - fan.scrollLeft) > 1500;
    this.steer();
    this.swipe.stop();
    fan.scrollTo({ left: x, behavior: now || far || calm() ? "instant" : "smooth" });
  }
  private goTo(category: string): void {
    this.category = category;
    this.requestUpdate();
    this.show(this.strip?.entries.findIndex((e) => e.section === category) ?? -1);
  }
  /** The card moves the line, not the person: the category does not follow it. */
  private steer(): void {
    this.steering = true;
    clearTimeout(this.steerTimer);
    this.steerTimer = setTimeout(() => (this.steering = false), 250);
  }
  private onScroll = (): void => {
    if (this.steering) this.steer();
    else this.readCategory();
  };
  private onTouch = (e: Event): void => {
    this.steering = false;
    if (e.type === "touchstart") this.swipe.start(e as TouchEvent);
    else if (e.type === "wheel") this.swipe.stop();
  };
  private readCategory(): void {
    const { fan, strip } = this;
    if (!fan || !strip) return;
    const { section } = strip.entries[reading(strip, fan.scrollLeft, fan.clientWidth, PEEK + 6)]!;
    if (!section || section === this.category) return;
    this.category = section;
    this.requestUpdate();
  }

  // ---- Actions
  private call(domain: string, service: string, data: Record<string, unknown>): Promise<unknown> {
    return this._hass!.callService(domain, service, data);
  }
  private wakeAt(until: number): void {
    setTimeout(() => this.requestUpdate(), Math.max(0, until - Date.now()) + 50);
  }

  private async apply(preset: string, opts: { shuffle?: boolean; moving?: boolean; on?: boolean } = {}): Promise<void> {
    if (!this.lights.length) return;
    const moving = opts.moving ?? this.moving;
    const lights = this.lights;
    // With the ones that do not answer: a scene that changes takes them when they are back.
    const targets = { entity_id: moving ? this.everyLight : lights };
    const brightness = this.ownBrightness;
    const base = {
      preset_id: preset,
      targets,
      ...(brightness ? { brightness } : {}),
      turn_on_off_lights: !!opts.on || !this.lit.length || this.value<boolean>("offLights"),
    };
    const now = Date.now();
    const until = now + (moving ? 1500 : this.fade * 1000) + 3000;
    this.asked = { preset, until };
    if (!this.lit.length) this.askedPower = { on: true, until: now + 6000 };
    this.last = { preset, target: this.target, at: now, until };
    void writeLast(this._hass!, this.key, this.last);
    this.wakeAt(until);
    this.requestUpdate();
    try {
      if (moving) {
        // It stops by itself the scene these lights had, unless it names them by their group.
        await this.stopScenes(lights, true);
        await this.call("scene_presets", "start_dynamic_scene", { ...base, interval: this.every, transition: this.mix });
      } else {
        await this.stopScenes(lights);
        await this.call("scene_presets", "apply_preset", {
          ...base,
          transition: this.fade,
          shuffle: opts.shuffle ?? this.value<boolean>("shuffle"),
          smart_shuffle: this.value<boolean>("smart"),
        });
      }
    } catch {
      // Home Assistant shows the error; the card goes back to what is on.
      this.asked = this.askedPower = undefined;
    }
    await this.refresh();
  }

  private async stopScenes(lights: string[], onlyGroups = false): Promise<void> {
    const mine = this.scenes.filter((s) => {
      if (onlyGroups && s.parameters.light_entity_ids.some((id) => lights.includes(id))) return false;
      return this.lightsOf(s).some((id) => lights.includes(id));
    });
    await Promise.all(mine.map((s) => this.call("scene_presets", "stop_dynamic_scene", { id: s.id })));
  }

  private async power(): Promise<void> {
    if (!this.lights.length && !this.running.length) return;
    if (!this.up) {
      const id = this.readyPreset()?.id ?? this.favorites.find((f) => this.preset(f)) ?? this.list()[0]?.id;
      if (id) await this.apply(id, { on: true });
      return;
    }
    clearTimeout(this.restartTimer);
    this.restartTimer = undefined;
    this.change = {};
    const target = this.target;
    const now = Date.now();
    if (this.active) this.last = { preset: this.active.id, target, at: now, until: 0 };
    this.asked = undefined;
    this.askedPower = { on: false, until: now + 6000 };
    this.wakeAt(now + 6000);
    // Also the scenes on lights that are not chosen: nothing keeps running behind a switch that is off.
    const lights = [...new Set([...this.lights, ...this.running.flatMap((s) => this.reached(s)).filter(this.ready)])];
    const pool = this.everyPool;
    this.requestUpdate();
    try {
      // One that started a moment ago may not be here yet.
      this.scenes = await loadScenes(this._hass!).catch(() => this.scenes);
      // First the scene: if not, it could color a light that is turning off.
      await this.stopScenes(pool);
      await this.call("light", "turn_off", { entity_id: lights });
    } catch {
      this.askedPower = undefined;
    }
    if (this.last) void writeLast(this._hass!, this.key, this.last);
    await this.refresh();
  }

  private async setMoving(on: boolean): Promise<void> {
    const running = !!this.scene;
    const preset = this.active?.id;
    const saved = this.settings.set(this._hass!, { dynamic: on });
    if (on && preset && this.lit.length && !running) await this.apply(preset, { moving: true });
    if (!on && running) {
      if (this.last) this.last = { ...this.last, until: Date.now() + 3000 };
      this.change = {};
      const stopping = this.stopScenes(this.lights).catch(() => undefined);
      this.scenes = this.scenes.filter((s) => s !== this.scene);
      this.requestUpdate();
      await stopping;
      await this.refresh();
    }
    await saved.catch(() => undefined);
  }

  /** Its lights stay on, with the colors they have. */
  private async stop(scene: DynamicScene): Promise<void> {
    if (scene === this.scene) return this.setMoving(false);
    this.scenes = this.scenes.filter((s) => s !== scene);
    this.requestUpdate();
    await this.call("scene_presets", "stop_dynamic_scene", { id: scene.id }).catch(() => undefined);
    await this.refresh();
  }

  /** A running scene takes its values when it starts, so changing one starts it again. */
  private restart(change: Change = {}): void {
    if (!this.scene) return;
    this.change = { ...this.change, ...change };
    clearTimeout(this.restartTimer);
    this.restartTimer = setTimeout(() => this.restartNow(), 700);
    this.requestUpdate();
  }
  private restartNow(): void {
    clearTimeout(this.restartTimer);
    this.restartTimer = undefined;
    const scene = this.scene;
    if (!scene) return;
    if (!this.everyLight.length) {
      void this.call("scene_presets", "stop_dynamic_scene", { id: scene.id }).then(() => this.refresh(), () => undefined);
      return;
    }
    const sent = this.change;
    void this.apply(scene.parameters.preset_id, { moving: true }).then(() => {
      if (this.change === sent) this.change = {};
      this.requestUpdate();
    });
  }

  private setBrightness(value: number | undefined): void {
    const hass = this._hass!;
    void this.settings.set(hass, value === undefined ? { customBrightness: false } : { customBrightness: true, brightness: value }).catch(() => undefined);
    if (this.scene) this.restart({ brightness: value ?? null });
    else if (this.lit.length) {
      const bri = value ?? this.active?.bri;
      // Only the brightness: the lights keep their colors.
      if (bri) void this.call("light", "turn_on", { entity_id: this.lit, brightness: bri }).catch(() => undefined);
    }
  }
  private setTime(key: "fade" | "every" | "mix", value: number): void {
    void this.settings.set(this._hass!, key === "fade" ? { customFade: true, fade: value } : { [key]: value }).catch(() => undefined);
    if (key === "every") this.restart({ interval: value, transition: Math.min(this.mix, value) });
    if (key === "mix") this.restart({ transition: value });
  }
  private setTarget(target: Target): void {
    this.target = target;
    this.requestUpdate();
    // The debounce reads the lights once they are worked out again.
    this.restart();
  }
  private setOrder(shuffle: boolean, smart: boolean): void {
    void this.settings.set(this._hass!, { shuffle, smart }).catch(() => undefined);
    if (!this.moving && this.active && this.lit.length) void this.apply(this.active.id, { shuffle });
  }
  private favorite(id: string): void {
    const remove = this.favorites.includes(id);
    this.favorites = remove ? this.favorites.filter((x) => x !== id) : [...this.favorites, id];
    writeFavorites(this.favorites);
    this.requestUpdate();
    void changeFavorites(this._hass!, remove ? { remove: [id] } : { add: [id] }).then(
      (ids) => {
        this.favorites = ids;
        this.requestUpdate();
      },
      () => undefined,
    );
  }
  private browse(on: boolean): void {
    // The popup keeps its height, whatever the search finds.
    this.style.minHeight = on ? `${this.offsetHeight}px` : "";
    this.browsing = on;
    this.query = "";
    this.shownActive = undefined;
    this.requestUpdate();
  }
  private pick = (id: string): void => {
    if (this.lights.length) void this.apply(id);
  };
  /** From "See all": the menu follows the preset, so going back shows it among its own. */
  private pickFromAll(p: Preset): void {
    if (this.lights.length && this.shown("category")) this.category = p.categoryId;
    this.pick(p.id);
  }

  private yaml(): string {
    const t = this.target;
    // Outside its context the target would reach lights this card leaves out.
    const wide = resolve(this._hass!, t).some((id) => !this.everyPool.includes(id));
    const lines = [`action: scene_presets.${this.moving ? "start_dynamic_scene" : "apply_preset"}`, "data:"];
    const preset = this.active ?? this.readyPreset();
    lines.push(`  preset_id: ${preset?.id ?? '""'}${preset ? ` # ${preset.name}` : ""}`, "  targets:");
    const ids = (x: TargetIds, pad: string) => {
      for (const k of KEYS) if (list(x[k]).length) lines.push(`${pad}${k}:`, ...list(x[k]).map((v) => `${pad}  - ${v}`));
    };
    ids(wide ? { entity_id: this.everyLight } : t, "    ");
    if (!wide && !isEmpty(t.exclude)) {
      lines.push("    exclude:");
      ids(t.exclude!, "      ");
    }
    if (this.ownBrightness) lines.push(`  brightness: ${this.ownBrightness}`);
    if (this.moving) lines.push(`  interval: ${this.every}`, `  transition: ${this.mix}`);
    else lines.push(`  transition: ${this.fade}`, `  shuffle: ${this.value("shuffle")}`, `  smart_shuffle: ${this.value("smart")}`);
    lines.push(`  turn_on_off_lights: ${this.value("offLights")}`);
    return lines.join("\n");
  }
  private async copy(): Promise<void> {
    this.copied = await copyText(this.yaml(), this.renderRoot);
    this.requestUpdate();
    setTimeout(() => {
      this.copied = undefined;
      this.requestUpdate();
    }, 2500);
  }

  // ---- Drawing
  private palettes = new WeakMap<Preset, string[]>();
  private palette(p: Preset): string[] {
    let k = this.palettes.get(p);
    if (!k) this.palettes.set(p, (k = p.lights.map((l) => rgb(xyToRgb(l.x, l.y)))));
    return k;
  }
  private bars(colors: string[]): TemplateResult {
    return html`${colors.map((c) => html`<span style="background-color:${c}"></span>`)}`;
  }
  private colorOf(s: HassEntity | undefined): readonly number[] {
    return s?.attributes.rgb_color ?? [255, 214, 153];
  }
  private secs(t: ReturnType<typeof localize>, s: number): string {
    return s === 0 ? t("instant") : s < 60 || s % 60 ? `${s} s` : `${s / 60} min`;
  }
  private list(): Preset[] {
    if (!this.data) return [];
    if (this.category !== FAVORITES) return this.data.presets.filter((p) => p.categoryId === this.category);
    const shown = new Set(this.categories().map((c) => c.id));
    return this.favorites.map((id) => this.preset(id)).filter((p) => !!p && shown.has(p.categoryId)) as Preset[];
  }

  protected override render(): TemplateResult | typeof nothing {
    const hass = this._hass;
    if (!hass || !this.config) return nothing;
    const t = localize(hass);
    const cls = `${this.plain ? "plain" : ""} ${hass.themes?.darkMode ? "dark" : ""} ${typeof this.config.grid_options?.rows === "number" && !this.plain ? "fit" : ""}`;
    const color = accent(this.config.color);
    const look = color ? `--pri:${color}` : "";
    if (this.failed)
      return html`<ha-card class=${cls} style=${look}><div class="hint">${icon(mdiAlertCircleOutline)}<span class="grow">${t("missing")}</span>
        <button class="tb" @click=${() => void this.open()}>${t("retry")}</button></div></ha-card>`;
    return html`<ha-card class=${cls} style=${look}><div class="col">${this.browsing ? this.renderBrowse(t) : this.renderMain(t)}</div></ha-card>`;
  }

  private renderMain(t: ReturnType<typeof localize>): TemplateResult {
    const on = this.askedPower?.on ?? this.up;
    // The chosen lights may be off while a scene runs on others.
    const lit = this.askedPower?.on ?? (!!this.lit.length || !!this.asked);
    const last = this.readyPreset();
    const status = !this.lights.length && !this.running.length
      ? t(this.everyLight.length ? "noAnswer" : "noLights")
      : !on
        ? last ? t("offWith", { name: last.name }) : t("off")
        : !lit
          ? t("elsewhere")
          : !this.active
            ? t(this.lit.length === 1 ? "noSceneOne" : "noScene", { n: this.lit.length })
            : this.scene || (this.asked && this.moving)
              ? t("dynamicOn")
              : this.active.name;
    const wider = this.scene ? this.lightsOf(this.scene).filter((id) => !this.everyPool.includes(id)).length : 0;
    const tabs = (["lights", "settings"] as const).filter((x) => this.shown(x));
    const tab = tabs.includes(this.tab) ? this.tab : tabs[0];
    const browse = this.shown("browse");
    return html`
      ${this.shown("power") ? html`<div class="row">
        <div class="grow"><h2 class="cut">${this.config!.title || t("scene")}</h2><div class="sub cut" aria-live="polite">${this.data ? status : "\u00a0"}</div></div>
        <button class="sw" role="switch" aria-checked=${on} aria-label=${t(on ? "masterOff" : "masterOn")} ?disabled=${!this.data || (!this.lights.length && !this.running.length)} @click=${() => void this.power()}></button>
      </div>` : nothing}
      ${on && this.data ? this.running.map((s) => this.renderRunning(t, s)) : nothing}
      ${this.shown("category") || browse ? html`<div class="row">
        ${this.shown("category") ? html`<span class="sel"><select aria-label=${t("category")} @change=${(e: Event) => {
          this.goTo((e.target as HTMLSelectElement).value);
        }}>
          ${[...(this.favorites.length ? [{ id: FAVORITES, name: t("favorites") }] : []), ...this.categories()].map(
            (c) => html`<option value=${c.id} .selected=${live(c.id === this.category)}>${c.name}</option>`,
          )}</select>${icon(mdiChevronDown)}</span>` : html`<span></span>`}
        ${browse ? html`<button class="tb" style="margin-right:-12px" ?disabled=${!this.data} @click=${() => this.browse(true)}>${t("all")}</button>` : nothing}
      </div>` : nothing}
      ${this.renderFan(t)}
      ${wider ? html`<div class="sub">${t("wider", { n: wider })}</div>` : nothing}
      ${lit || !this.data
        ? this.shown("brightness") ? this.renderBrightness(t) : nothing
        : html`<div class="hint">${icon(mdiLightbulbOffOutline)}<span>${t(this.lights.length ? "offHint" : this.everyLight.length ? "noAnswerHint" : "pickLights")}</span></div>`}
      ${tabs.length > 1 ? this.renderTabs(t) : nothing}
      ${tab === "lights" ? this.renderLights(t) : tab ? this.renderSettings(t) : nothing}
    `;
  }

  /** A scene that changes by itself, with its stop. */
  private renderRunning(t: ReturnType<typeof localize>, s: DynamicScene): TemplateResult {
    const p = this.preset(s.parameters.preset_id);
    const name = p?.name ?? t("scene");
    const own = s === this.scene;
    const lights = this.reached(s).filter(this.isOn);
    const where = lights.length === 1 ? t("oneLight") : t("nLights", { n: lights.length });
    const every = this.secs(t, own ? this.every : s.interval);
    return html`<div class="run" role="group" aria-label=${name}>
      <span class="dots">${this.bars(p ? this.palette(p).slice(0, 3) : [])}</span>
      <div class="grow"><b class="cut">${name}</b><div class="sub">${t(own ? "runs" : "runsOther", { t: every, where })}</div></div>
      <button aria-label=${t("stopScene", { name })} title=${t("stop")} @click=${() => void this.stop(s)}>${icon(mdiStop)}${t("halt")}</button>
    </div>`;
  }

  private renderFan(t: ReturnType<typeof localize>): TemplateResult {
    const active = this.active;
    this.entries = this.data ? toEntries(this.sections()) : [];
    const name = (id: string) => (id === FAVORITES ? t("favorites") : this.data!.categories.find((c) => c.id === id)?.name);
    return html`<div class="fan hs" @scroll=${this.onScroll} @wheel=${this.onTouch} @touchstart=${this.onTouch} @pointerdown=${this.onTouch}
      @touchmove=${this.swipe.move} @touchend=${this.swipe.end} @touchcancel=${this.swipe.end}>${repeat(this.entries, (e) => e.key, (e) => {
      const p = this.preset(e.preset)!;
      const label = e.first && e.section ? html`<div class="sec" aria-hidden="true"><span class="cut">${name(e.section)}</span></div>` : nothing;
      if (p !== active)
        return html`${label}<div class="it"><button class="strip" @click=${() => this.pick(p.id)}><span class="pal">${this.bars(this.palette(p))}</span><span class="vn"><span class="cut">${p.name}</span></span></button></div>`;
      const fav = this.favorites.includes(p.id);
      const running = !!this.scene;
      const [path, tip, act] = running
        ? [mdiStop, t("stop"), () => void this.setMoving(false)] as const
        : this.moving
          ? [mdiPlay, t("play"), () => void this.apply(p.id, { moving: true })] as const
          : [mdiShuffleVariant, t("mix"), () => void this.apply(p.id, { shuffle: true })] as const;
      const now = this.lit.length ? this.lit.map((id) => rgb(this.colorOf(this._hass!.states[id]))) : this.palette(p);
      return html`${label}<div class="it on"><div class="panel" aria-current="true">
        <img src=${this.image(p)} alt="" decoding="async" />
        <div class="bar">${this.bars(now)}</div>
        <div class="t"><b class="cut">${p.name}</b><div class="sub cut">${this.data!.categories.find((c) => c.id === p.categoryId)?.name}</div></div>
        <div class="acts">
          <button class="rb" aria-label=${tip} title=${tip} @click=${act}><span>${icon(path)}</span></button>
          <button class="rb" aria-label=${t(fav ? "delFav" : "addFav", { name: p.name })} aria-pressed=${fav} @click=${() => this.favorite(p.id)}><span>${icon(fav ? mdiStar : mdiStarOutline)}</span></button>
        </div></div></div>`;
    })}</div>`;
  }
  private image(p: Preset): string {
    return p.img ? this._hass!.hassUrl(`${ASSETS}${p.img}`) : "";
  }

  private renderBrightness(t: ReturnType<typeof localize>): TemplateResult {
    const own = this.ownBrightness;
    const lit = this.lit.map((id) => Number(this._hass!.states[id]!.attributes.brightness ?? 0)).filter((b) => b > 0);
    const real = lit.length && !this.asked ? lit.reduce((a, b) => a + b, 0) / lit.length : undefined;
    const goal = own ?? this.active?.bri;
    const drag = this.drag?.key === "bri" ? this.drag.value : undefined;
    const pct = drag ?? clamp(Math.round((real ?? goal ?? 128) / 2.55), 1, 100);
    const isPreset = own === undefined && this.active && drag === undefined && Math.abs(pct - (this.active.bri ?? 255) / 2.55) < 3;
    const warm = this.active ? this.active.lights.map((l) => xyToRgb(l.x, l.y)).sort((a, b) => b[0] + b[1] * 2 + b[2] - a[0] - a[1] * 2 - a[2])[0]! : [255, 183, 77];
    return html`<div>
      <div class="row"><label for="bri">${t("brightness")}</label>
        ${own !== undefined && this.active
          ? html`<span><span class="sub">${t("ownBri", { n: pct })}</span><button class="tb" style="margin-right:-12px" @click=${() => this.setBrightness(undefined)}>${t("usePreset")}</button></span>`
          : html`<span class="sub">${t(isPreset ? "presetBri" : "ownBri", { n: pct })}</span>`}
      </div>
      <input id="bri" class="rng" type="range" min="1" max="100" .value=${live(String(pct))} aria-valuetext=${`${pct} %`} style="--f:${(pct - 1) / 99};--c:${rgb(warm)}"
        @input=${(e: Event) => this.dragTo("bri", +(e.target as HTMLInputElement).value)}
        @change=${(e: Event) => {
          const v = +(e.target as HTMLInputElement).value;
          this.setBrightness(Math.max(1, Math.round(v * 2.55)));
          // Holds the slider until the lights report their new brightness.
          setTimeout(() => {
            if (this.drag?.key === "bri" && this.drag.value === v) this.drag = undefined;
            this.requestUpdate();
          }, 1500);
        }} />
    </div>`;
  }
  private dragTo(key: string, value: number): void {
    this.drag = { key, value };
    this.requestUpdate();
  }

  private renderTabs(t: ReturnType<typeof localize>): TemplateResult {
    const { pool, lights } = this;
    const names = this.targetNames();
    const where = !lights.length
      ? t("none")
      : lights.length < pool.length
        ? t("of", { a: lights.length, b: pool.length })
        : names.length > 1
          ? t("more", { name: names[0]!, n: names.length - 1 })
          : (names[0] ?? (lights.length === 1 ? t("oneLight") : t("nLights", { n: lights.length })));
    const sum = this.moving ? t("every", { t: this.secs(t, this.every) }) : this.fade ? t("fade", { t: this.secs(t, this.fade) }) : t("noFade");
    const tab = (id: "lights" | "settings", head: unknown, name: string, sub: string) => html`<button role="tab" id="t-${id}" aria-selected=${this.tab === id} tabindex=${this.tab === id ? 0 : -1} @click=${() => {
      this.tab = id;
      this.requestUpdate();
    }}>${head}<span class="grow"><b>${name}</b><i class="cut">${sub}</i></span></button>`;
    const shown = lights.length ? lights : pool;
    // The lights that are on give the tab its colors.
    const dots = [...shown.filter(this.isOn), ...shown.filter((id) => !this.isOn(id))].slice(0, 3).map((id) => (this.isOn(id) && lights.includes(id) ? rgb(this.colorOf(this._hass!.states[id])) : "var(--disabled-color, #bdbdbd)"));
    return html`<div class="tabs" role="tablist" @keydown=${(e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      this.tab = this.tab === "lights" ? "settings" : "lights";
      this.requestUpdate();
      void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`#t-${this.tab}`)?.focus());
    }}>
      ${tab("lights", html`<span class="dots">${this.bars(dots)}</span>`, t("lights"), where)}
      ${tab("settings", icon(mdiTune), t("settings"), sum)}
    </div>`;
  }
  private targetNames(): string[] {
    const h = this._hass!;
    const t = this.target;
    return [
      ...list(t.floor_id).map((id) => h.floors?.[id]?.name),
      ...list(t.area_id).map((id) => h.areas[id]?.name),
      ...list(t.entity_id).filter(this.ready).map((id) => h.states[id]?.attributes.friendly_name as string | undefined),
      ...list(t.device_id).map((id) => (h.devices[id] as { name_by_user?: string; name?: string } | undefined)?.name_by_user ?? (h.devices[id] as { name?: string } | undefined)?.name),
      ...list(t.label_id),
    ].map((n) => n ?? "?");
  }

  /** "Living room lamp" is just "Lamp" when the area is the living room. */
  private shortName(id: string): string {
    const h = this._hass!;
    const name = String(h.states[id]?.attributes.friendly_name ?? id);
    const e = h.entities[id];
    const area = h.areas[e?.area_id ?? (e?.device_id ? h.devices[e.device_id]?.area_id : "") ?? ""]?.name;
    if (!area || !name.toLowerCase().startsWith(`${area.toLowerCase()} `)) return name;
    const rest = name.slice(area.length + 1);
    return rest[0]!.toUpperCase() + rest.slice(1);
  }

  private renderLights(t: ReturnType<typeof localize>): TemplateResult {
    const out = this.pool.length - this.lights.length;
    const ready = this.lights.length;
    return html`<div class="col" role="tabpanel" aria-labelledby="t-lights">
      ${this.pool.length
        ? html`<div class="orbs">${repeat(this.pool, (id) => id, (id) => {
            const s = this._hass!.states[id];
            const inc = this.lights.includes(id);
            const on = inc && s?.state === "on";
            const c = this.colorOf(s);
            const name = this.shortName(id);
            const style = on
              ? `background-color:${rgb(c)};color:${darkInk(c) ? "#141414" : "#fff"};--rc:${rgb(c)}`
              : `background-color:${inc ? "var(--sf2)" : "transparent"};color:var(--tx2);--rc:${inc ? "var(--tx2)" : "var(--ln)"}`;
            return html`<button class="orb ${inc ? "" : "out"}" aria-pressed=${inc} aria-label=${name + (s?.state === "on" ? "" : t("isOff"))} title=${String(s?.attributes.friendly_name ?? id)}
              @click=${() => this.setTarget(toggleLight(this._hass!, this.target, id))}><span class="o" style=${style}><ha-state-icon .hass=${this._hass} .stateObj=${s}></ha-state-icon></span><span class="on2">${name}</span></button>`;
          })}</div>
          ${out || this.pool.length > 1 ? html`<div class="sub">${t(!out ? "leave" : out === 1 ? "outOne" : "outMany", { n: out })}</div>` : nothing}`
        : nothing}
      ${(this.shown("picker") || this.context.more) && this.context.search.length ? html`<div class="native">${this.picker
        ? html`<ha-target-picker .value=${this.target} .entityFilter=${this.entityFilter()} .deviceFilter=${ANY_DEVICE} allow-exclude aria-label=${t("targets")}
            @value-changed=${(e: CustomEvent<{ value?: Target }>) => {
              e.stopPropagation();
              this.setTarget(this.narrow(e.detail.value ?? {}));
            }}></ha-target-picker>`
        : nothing}</div>` : nothing}
      ${sameIds(this.target, this.context.start) || isEmpty(this.context.start) ? nothing : html`<button class="tb" style="margin:0 -12px;align-self:start" @click=${() => this.setTarget(this.context.start)}>${t("allLights")}</button>`}
      ${ready && this.shown("off_lights") ? this.toggle(t("offLights"), this.lit.length === ready ? t("allOn") : t("someOn", { a: this.lit.length, b: ready }), this.value("offLights"), () =>
        void this.settings.set(this._hass!, { offLights: !this.value<boolean>("offLights") }).catch(() => undefined)) : nothing}
    </div>`;
  }
  /**
   * In a card for one room everything is chosen at first, so picking "Bookcase" there means
   * only the bookcase: adding it to the room would change nothing.
   */
  private narrow(next: Target): Target {
    const { start, available } = this.context;
    if (!available || !sameIds(this.target, start)) return next;
    const added: TargetIds = {};
    for (const k of KEYS) {
      const ids = list(next[k]).filter((v) => !list(start[k]).includes(v));
      if (ids.length) added[k] = ids;
    }
    const all = new Set(this.included({ ...start }));
    const lights = this.included(added);
    return lights.length && lights.every((id) => all.has(id)) ? added : next;
  }
  private toggle(name: string, help: string, on: boolean, act: () => void): TemplateResult {
    return html`<div class="row"><div><div>${name}</div><div class="sub">${help}</div></div>
      <button class="sw" role="switch" aria-checked=${on} aria-label=${name} @click=${act}></button></div>`;
  }

  private renderTime(t: ReturnType<typeof localize>, key: "fade" | "every" | "mix", name: string, value: number, steps: number[]): TemplateResult {
    const lo = steps[0]!;
    const hi = steps[steps.length - 1]!;
    const now = this.drag?.key === key ? this.drag.value : value;
    const at = near(steps, now);
    const text = this.typing?.key === key ? this.typing.text : String(now);
    const commit = (v: number) => {
      this.drag = undefined;
      this.typing = undefined;
      if (v !== value) this.setTime(key, v);
      this.requestUpdate();
    };
    return html`<div class="tm"><label for=${key}>${name}</label><div>
      <input id=${key} class="rng" type="range" min="0" max=${steps.length - 1} .value=${live(String(at))} aria-valuetext=${this.secs(t, now)} style="--f:${steps.length > 1 ? at / (steps.length - 1) : 1}"
        @input=${(e: Event) => this.dragTo(key, steps[+(e.target as HTMLInputElement).value]!)}
        @change=${(e: Event) => commit(steps[+(e.target as HTMLInputElement).value]!)} />
      <span class="num"><input type="number" inputmode="numeric" min=${lo} max=${hi} .value=${live(text)} aria-label=${t("inSeconds", { name })}
        @input=${(e: Event) => {
          this.typing = { key, text: (e.target as HTMLInputElement).value };
        }}
        @change=${(e: Event) => {
          const raw = (e.target as HTMLInputElement).value;
          commit(raw === "" || !Number.isFinite(+raw) ? value : clamp(Math.round(+raw), lo, hi));
        }} /><span aria-hidden="true">s</span></span>
    </div></div>`;
  }

  private renderSettings(t: ReturnType<typeof localize>): TemplateResult {
    const every = this.drag?.key === "every" ? this.drag.value : this.every;
    const shuffle = this.value<boolean>("shuffle");
    const smart = shuffle && this.value<boolean>("smart");
    const order = (name: string, on: boolean, s: boolean, m: boolean) =>
      html`<button aria-pressed=${on} @click=${() => this.setOrder(s, m)}>${name}</button>`;
    // As in the panel: a scene that changes by itself has its times, and one that stays still its order and fade.
    return html`<div class="col" role="tabpanel" aria-labelledby="t-settings">
      ${!this.shown("auto") ? nothing : this.toggle(t("auto"), t(this.moving ? "autoOn" : "autoOff"), this.moving, () => void this.setMoving(!this.moving))}
      ${!this.moving || !this.shown("interval") ? nothing : this.renderTime(t, "every", t("tEvery"), this.every, STEPS.filter((x) => x >= MIN_EVERY))}
      ${!this.moving || !this.shown("transition") ? nothing : this.renderTime(t, "mix", t("tMix"), Math.min(this.mix, every), [...STEPS.filter((x) => x < every), every])}
      ${this.moving || !this.shown("order") ? nothing : html`<div><div class="row">${t("order")}</div>
        <div class="seg">${order(t("inOrder"), !shuffle, false, false)}${order(t("random"), shuffle && !smart, true, false)}${order(t("smooth"), smart, true, true)}</div>
        <div class="sub">${t(!shuffle ? "inOrderHelp" : smart ? "smoothHelp" : "randomHelp")}</div></div>`}
      ${this.moving || !this.shown("fade") ? nothing : this.renderTime(t, "fade", t("tFade"), this.fade, STEPS)}
      <div><div class="row" style="margin:0 -12px">${!this.shown("reset") ? html`<span></span>` : html`<button class="tb" @click=${() => {
        // The values the card starts with, and the integration's for the rest.
        const { dynamic: _keep, ...rest } = DEFAULTS;
        const values = { ...rest, ...preload(this.config!.settings) };
        void this.settings.set(this._hass!, values).catch(() => undefined);
        if (this.scene)
          this.restart({ interval: Math.max(MIN_EVERY, Number(values.every)), transition: Number(values.mix), brightness: values.customBrightness ? Number(values.brightness) : null });
      }}>${t("reset")}</button>`}
        ${!this.shown("copy") ? nothing : html`<button class="tb" @click=${() => void this.copy()}>${t(this.copied === undefined ? "copy" : this.copied ? "copied" : "notCopied")}</button>`}</div>
        <div class="sub">${t(this.settings.isOwn ? "own" : "shared")}</div></div>
    </div>`;
  }

  private renderBrowse(t: ReturnType<typeof localize>): TemplateResult {
    const data = this.data!;
    const q = plainText(this.query);
    const categories = this.categories();
    const total = data.presets.filter((p) => categories.some((c) => c.id === p.categoryId)).length;
    const groups = categories
      .map((c) => ({ c, items: data.presets.filter((p) => p.categoryId === c.id && (!q || plainText(p.name).includes(q) || plainText(c.name).includes(q))) }))
      .filter((g) => g.items.length);
    return html`<div class="find"><button class="ib" style="margin-left:-10px" aria-label=${t("back")} @click=${() => this.browse(false)}>${icon(mdiArrowLeft)}</button>
        <label>${icon(mdiMagnify)}<input type="search" aria-label=${t("search", { n: total })} placeholder=${t("search", { n: total })} .value=${live(this.query)} @input=${(e: Event) => {
          this.query = (e.target as HTMLInputElement).value;
          this.requestUpdate();
        }} /></label></div>
      ${repeat(groups, (g) => g.c.id, (g) => html`<div class="grp" style="--h:${40 + Math.ceil(g.items.length / 2) * 102}px"><h3>${g.c.name}</h3><div class="grid">
        ${repeat(g.items, (p) => p.id, (p) => {
          const fav = this.favorites.includes(p.id);
          const on = p === this.active;
          return html`<div class="tile ${on ? "on" : ""}"><button class="hit" aria-pressed=${on} @click=${() => this.pickFromAll(p)}><img src=${this.image(p)} alt="" loading="lazy" decoding="async" /><span class="cap cut">${p.name}</span><span class="bar">${this.bars(this.palette(p))}</span></button>
            <button class="rb fv" aria-pressed=${fav} aria-label=${t(fav ? "delFav" : "addFav", { name: p.name })} @click=${() => this.favorite(p.id)}><span>${icon(fav ? mdiStar : mdiStarOutline)}</span></button></div>`;
        })}</div></div>`)}
      ${groups.length ? nothing : html`<p class="sub" style="margin:24px 0">${t("nothing", { name: categories.at(-1)?.name ?? "" })}</p>`}`;
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, ScenePresetsCard);
window.customCards ??= [];
const spanish = (): boolean => {
  const root = document.querySelector("home-assistant") as { hass?: HomeAssistant } | null;
  return (root?.hass?.locale?.language ?? navigator.language).startsWith("es");
};
if (!window.customCards.some((c) => c.type === TAG))
  window.customCards.push({
    type: TAG,
    name: "Scene Presets",
    get description() {
      return spanish() ? "Aplica presets de Scene Presets a tus luces y cambia sus ajustes." : "Apply Scene Presets to your lights and change their settings.";
    },
    preview: true,
    documentationURL: "https://github.com/Cheerpipe/hass-scene_presets",
    // Offered when a card is added by choosing a light that can change color.
    getEntitySuggestion: (hass: HomeAssistant, id: string) => {
      if (!id.startsWith("light.") || !hass.states[SENSOR]) return null;
      const lights = resolve(hass, { entity_id: id });
      const color = lights.some((l) => (hass.states[l]?.attributes.supported_color_modes as string[] | undefined)?.some((m) => COLOR_MODES.includes(m)));
      return color ? { config: { type: `custom:${TAG}`, targets: { entity_id: [id] } } } : null;
    },
  });
console.info(`%c SCENE PRESETS CARD %c ${__VERSION__} `, "background:#00719a;color:#fff", "");
