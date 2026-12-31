import type { HomeAssistant } from "./types.ts";

const en: Record<string, string> = {
  title: "Title", color: "Color", content: "Content", area: "Area",
  scope: "Lights it offers",
  scope_home: "Whole home", scope_home_help: "Any light can be chosen. It continues with the scene that is running or with the last lights.",
  scope_area: "Areas", scope_area_help: "Only the lights and labels of one or more areas.",
  scope_custom: "Chosen lights", scope_custom_help: "Only the lights, devices, areas or labels you choose.",
  scope_popup: "Entity of the popup", scope_popup_help: "The light or group the popup is about.",
  available: "Lights that can be chosen", nLights: "{n} lights", oneLight: "1 light",
  noLights: "The card would have no lights. Choose at least one that can change color or brightness.",
  tab: "First tab", category: "First category", categories: "Categories shown", categories_help: "Leave it empty to show them all.",
  parts: "Visible parts", show_card: "In the card", show_lights: "In Lights", show_settings: "In Settings",
  part_power: "Scene switch", part_category: "Category menu", part_browse: "See all", part_brightness: "Brightness",
  part_lights: "Lights", part_settings: "Settings", part_picker: "Target picker", part_off_lights: "Turn on lights that are off too",
  part_fade: "Fade when applying a preset", part_auto: "Change the colors automatically", part_interval: "Change every", part_transition: "Fade between colors",
  part_order: "Order of the colors (shuffle)", part_reset: "Reset", part_copy: "Copy as action",
  selection: "Selection", targets: "Chosen when it opens", targets_help: "Leave it empty to start with all the lights it offers.",
  add_lights: "Let it add more lights", add_lights_help: "It shows the picker with every light of the home, to add others to the ones of the card.",
  search: "The picker offers", search_help: "Clear them all to remove the picker.",
  kind_entity: "Lights", kind_device: "Devices", kind_area: "Areas and floors", kind_label: "Labels",
  settings: "Starting values", settings_help: "They are loaded when the card opens and only for this card. A scene that is already running keeps its own.",
  preset: "Preset", preset_help: "The switch turns the lights on with it. Empty: the last one used.",
  brightness_pct: "Brightness", fade: "Fade when applying", dynamic: "Change the colors automatically", interval: "Change every", transition: "Fade between colors",
  order: "Order of the colors", order_in_order: "In order", order_random: "Shuffle", order_smooth: "Smart shuffle",
  turn_on_off_lights: "Turn on lights that are off too",
  shared: "As in the integration", yes: "Yes", off: "No", blank: "Empty: as in the integration.", blankNow: "Empty: {v} (integration)", blankPreset: "Empty: the preset's.",
};
const es: Record<string, string> = {
  title: "Título", color: "Color", content: "Contenido", area: "Área",
  scope: "Luces que ofrece",
  scope_home: "Toda la casa", scope_home_help: "Se puede elegir cualquier luz. Continúa con la escena en curso o con las últimas luces.",
  scope_area: "Áreas", scope_area_help: "Solo las luces y etiquetas de una o más áreas.",
  scope_custom: "Luces elegidas", scope_custom_help: "Solo las luces, dispositivos, áreas o etiquetas que elijas.",
  scope_popup: "Entidad del popup", scope_popup_help: "La luz o el grupo del que trata el popup.",
  available: "Luces que se pueden elegir", nLights: "{n} luces", oneLight: "1 luz",
  noLights: "La card no tendría luces. Elige al menos una que permita cambiar color o brillo.",
  tab: "Pestaña inicial", category: "Categoría inicial", categories: "Categorías visibles", categories_help: "Déjalo vacío para mostrarlas todas.",
  parts: "Partes visibles", show_card: "En la card", show_lights: "En Luces", show_settings: "En Ajustes",
  part_power: "Interruptor de la escena", part_category: "Menú de categorías", part_browse: "Ver todos", part_brightness: "Brillo",
  part_lights: "Luces", part_settings: "Ajustes", part_picker: "Selector de objetivos", part_off_lights: "Encender también las apagadas",
  part_fade: "Fundido al aplicar un preset", part_auto: "Cambiar los colores automáticamente", part_interval: "Cambiar cada", part_transition: "Fundido entre colores",
  part_order: "Reparto de colores (shuffle)", part_reset: "Restablecer", part_copy: "Copiar como acción",
  selection: "Selección", targets: "Elegidas al abrir", targets_help: "Déjalo vacío para empezar con todas las luces que ofrece.",
  add_lights: "Permitir agregar más luces", add_lights_help: "Muestra el selector con todas las luces de la casa, para sumar otras a las de la card.",
  search: "El selector ofrece", search_help: "Desmárcalos todos para quitar el selector.",
  kind_entity: "Luces", kind_device: "Dispositivos", kind_area: "Áreas y plantas", kind_label: "Etiquetas",
  settings: "Parámetros precargados", settings_help: "Se cargan al abrir la card y son solo de ella. Una escena que ya está en curso conserva los suyos.",
  preset: "Preset", preset_help: "Con él enciende el interruptor. Vacío: el último usado.",
  brightness_pct: "Brillo", fade: "Fundido al aplicar", dynamic: "Cambiar los colores automáticamente", interval: "Cambiar cada", transition: "Fundido entre colores",
  order: "Reparto de colores", order_in_order: "En orden", order_random: "Shuffle", order_smooth: "Smart shuffle",
  turn_on_off_lights: "Encender también las apagadas",
  shared: "Como en la integración", yes: "Sí", off: "No", blank: "Vacío: como en la integración.", blankNow: "Vacío: {v} (integración)", blankPreset: "Vacío: el del preset.",
};
export const editorTexts = (hass: HomeAssistant | undefined) => {
  const table = (hass?.locale?.language ?? hass?.language ?? "en").startsWith("es") ? es : en;
  return (key: string, vars: Record<string, string | number> = {}): string =>
    (table[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
};
