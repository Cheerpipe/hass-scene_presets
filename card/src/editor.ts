import { mdiEye, mdiLightbulbGroup, mdiTextShort, mdiTune } from "@mdi/js";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { validate } from "./config.ts";
import { canAdd, fromForm, GROUPS, offered, presetsOf, toForm, usualSearch, type FormData, type Scope } from "./editor-form.ts";
import { editorTexts } from "./editor-texts.ts";
import { ENTITIES } from "./settings.ts";
import { loadPresets } from "./store.ts";
import type { CardConfig, HomeAssistant, PresetData } from "./types.ts";

export const EDITOR = "scene-presets-card-editor";
const LIGHTS = { target: { entity: [{ domain: ["light", "group"] }] } };
type Schema = Record<string, unknown> & { name: string };

/** Built like the editors of the cards of Home Assistant: one form, grouped, that writes only what is set. */
export class ScenePresetsCardEditor extends LitElement {
  static override properties = { hass: { attribute: false }, config: { state: true }, data: { state: true } };
  declare hass?: HomeAssistant;
  declare private config?: CardConfig;
  declare private data?: PresetData;
  /** Chosen but with nothing in it yet, so the config does not tell it. */
  private scope?: Scope;
  private asked = false;

  setConfig(config: CardConfig): void {
    // An error here opens the YAML editor with the reason.
    validate(config);
    this.config = config;
  }

  protected override willUpdate(): void {
    if (!this.hass || this.asked) return;
    this.asked = true;
    loadPresets(this.hass).then(
      (data) => (this.data = data),
      () => undefined,
    );
  }

  protected override render(): TemplateResult | typeof nothing {
    if (!this.hass || !this.config) return nothing;
    const t = editorTexts(this.hass);
    const data = toForm(this.hass, this.config, this.data, this.scope);
    const n = offered(this.hass, this.config);
    return html`
      <ha-form
        .hass=${this.hass}
        .data=${data}
        .schema=${this.schema(data)}
        .computeLabel=${this.label}
        .computeHelper=${this.helper}
        @value-changed=${this.changed}
      ></ha-form>
      ${n === 0 ? html`<ha-alert alert-type="warning">${t("noLights")}</ha-alert>` : nothing}
    `;
  }

  private state(key: keyof typeof ENTITIES): string | undefined {
    const v = this.hass!.states[ENTITIES[key]]?.state;
    return v === undefined || v === "unavailable" || v === "unknown" ? undefined : v;
  }

  private schema(form: FormData): Schema[] {
    const t = editorTexts(this.hass!);
    const options = (values: readonly string[], prefix: string) => values.map((value) => ({ value, label: t(`${prefix}_${value}`) }));
    const checks = (values: readonly string[], prefix: string) => ({ select: { multiple: true, mode: "list", options: options(values, prefix) } });
    const shared = (yes: string) => ({
      select: { mode: "dropdown", options: [{ value: "shared", label: t("shared") }, { value: "on", label: t(yes) }, { value: "off", label: t("off") }] },
    });
    const number = (min: number, max: number, unit: string) => ({ number: { min, max, mode: "box", unit_of_measurement: unit } });
    const s = form.settings;
    const categories = this.data?.categories ?? [];
    const shown = form.categories.length ? categories.filter((c) => form.categories.includes(c.id)) : categories;
    const name = (id: string) => categories.find((c) => c.id === id)?.name ?? "";
    const scopes = ["home", "area", "custom", ...(form.scope === "popup" ? ["popup"] : [])];
    return [
      {
        name: "scope", required: true,
        selector: {
          select: { mode: "box", box_max_columns: 1, options: scopes.map((value) => ({ value, label: t(`scope_${value}`), description: t(`scope_${value}_help`) })) },
        },
      },
      ...(form.scope === "area" ? [{ name: "area", required: true, selector: { area: { multiple: true, entity: [{ domain: "light" }] } } }] : []),
      ...(form.scope === "custom" ? [{ name: "available", selector: LIGHTS }] : []),
      {
        name: "content", type: "expandable", flatten: true, iconPath: mdiTextShort,
        schema: [
          {
            name: "", type: "grid",
            schema: [
              { name: "title", selector: { text: {} } },
              { name: "color", selector: { ui_color: {} } },
              ...(form.show_card.includes("lights") && form.show_card.includes("settings")
                ? [{ name: "tab", required: true, selector: { select: { mode: "dropdown", options: options(["lights", "settings"], "part") } } }]
                : []),
              { name: "category", selector: { select: { mode: "dropdown", options: shown.map((c) => ({ value: c.id, label: c.name })) } } },
            ],
          },
          { name: "categories", selector: { select: { multiple: true, mode: "dropdown", options: categories.map((c) => ({ value: c.id, label: c.name })) } } },
        ],
      },
      ...(form.scope === "popup" && !form.show_lights.includes("picker")
        ? []
        : [{
            name: "selection", type: "expandable", flatten: true, iconPath: mdiLightbulbGroup,
            schema: [
              ...(form.scope === "popup" ? [] : [{ name: "targets", selector: LIGHTS }]),
              ...(canAdd(form.scope) && form.show_card.includes("lights") ? [{ name: "add_lights", selector: { boolean: {} } }] : []),
              ...(form.show_card.includes("lights") && form.show_lights.includes("picker")
                ? [{ name: "search", selector: checks(["entity", "device", "area", "label"], "kind") }]
                : []),
            ],
          }]),
      {
        name: "settings", type: "expandable", iconPath: mdiTune,
        schema: [
          {
            name: "preset",
            selector: {
              select: { mode: "dropdown", options: presetsOf(this.data, form.categories).map((p) => ({ value: p.id, label: `${p.name} (${name(p.categoryId)})` })) },
            },
          },
          {
            name: "", type: "grid",
            schema: [
              { name: "brightness_pct", selector: number(1, 100, "%") },
              { name: "fade", selector: number(0, 300, "s") },
            ],
          },
          { name: "dynamic", required: true, selector: shared("yes") },
          ...(s.dynamic === "off"
            ? []
            : [{
                name: "", type: "grid",
                schema: [
                  { name: "interval", selector: number(5, 300, "s") },
                  { name: "transition", selector: number(0, 300, "s") },
                ],
              }]),
          {
            name: "order", required: true,
            selector: { select: { mode: "dropdown", options: [{ value: "shared", label: t("shared") }, ...options(["in_order", "random", "smooth"], "order")] } },
          },
          { name: "turn_on_off_lights", required: true, selector: shared("yes") },
        ],
      },
      {
        name: "parts", type: "expandable", flatten: true, iconPath: mdiEye,
        schema: [
          { name: "show_card", selector: checks(GROUPS.show_card, "part") },
          ...(form.show_card.includes("lights") ? [{ name: "show_lights", selector: checks(GROUPS.show_lights, "part") }] : []),
          ...(form.show_card.includes("settings") ? [{ name: "show_settings", selector: checks(GROUPS.show_settings, "part") }] : []),
        ],
      },
    ];
  }

  private label = (schema: Schema): string => {
    const native = { title: "generic.title", color: "tile.color", content: "generic.content", area: "generic.area" }[schema.name];
    return (native && this.hass!.localize?.(`ui.panel.lovelace.editor.card.${native}`)) || editorTexts(this.hass!)(schema.name);
  };

  private helper = (schema: Schema): string | undefined => {
    const t = editorTexts(this.hass!);
    const now = (key: keyof typeof ENTITIES, unit: string) => {
      const v = this.state(key);
      return v === undefined ? t("blank") : t("blankNow", { v: `${Number(v)}${unit}` });
    };
    switch (schema.name) {
      case "area":
      case "available": {
        const n = offered(this.hass!, this.config!);
        return n ? t(n === 1 ? "oneLight" : "nLights", { n }) : undefined;
      }
      case "brightness_pct":
        return this.state("customBrightness") === "on"
          ? t("blankNow", { v: `${Math.round(Number(this.state("brightness") ?? 0) / 2.55)} %` })
          : t("blankPreset");
      case "fade":
        return this.state("customFade") === "on" ? now("fade", " s") : t("blankNow", { v: "1 s" });
      case "interval":
        return now("every", " s");
      case "transition":
        return now("mix", " s");
      case "settings":
      case "targets":
      case "add_lights":
      case "categories":
      case "preset":
      case "search":
        return t(`${schema.name}_help`);
      default:
        return undefined;
    }
  };

  private changed = (ev: CustomEvent<{ value: FormData }>): void => {
    ev.stopPropagation();
    const form = { ...ev.detail.value, settings: { ...ev.detail.value.settings } };
    const before = toForm(this.hass!, this.config!, this.data, this.scope);
    // Without the picker nothing can be added, and adding needs the picker.
    if (form.add_lights && before.add_lights && (!form.show_lights.includes("picker") || !form.search.length)) form.add_lights = false;
    if (form.add_lights && !form.show_lights.includes("picker")) form.show_lights = [...form.show_lights, "picker"];
    if (form.scope !== before.scope || form.add_lights !== before.add_lights) {
      // What the search offers follows the kind of card until it is changed by hand.
      const [was, now] = [before, form].map((f) => usualSearch(f.scope, f.add_lights));
      if (before.search.join() === was!.join() || (form.add_lights && !form.search.length)) form.search = [...now!];
      // "Chosen lights" starts from the areas there were, to add to them or take from them.
      if (form.scope === "custom" && !form.available && before.scope === "area" && before.area.length) form.available = { area_id: before.area };
    }
    this.scope = form.scope;
    const s = form.settings;
    if (s.dynamic === "off") delete s.interval, delete s.transition;
    if (form.category && form.categories.length && !form.categories.includes(form.category)) delete form.category;
    const config = fromForm(this.config!, form, this.data);
    this.config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  };

  static override styles = css`
    ha-form { display: block; }
    ha-alert { display: block; margin-top: 16px; }
  `;
}
if (!customElements.get(EDITOR)) customElements.define(EDITOR, ScenePresetsCardEditor);
