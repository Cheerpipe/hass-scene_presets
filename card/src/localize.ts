import type { HomeAssistant } from "./types.ts";

const en = {
  scene: "Scene", off: "Off", offWith: "Off. Turns on with {name}", noScene: "No scene, {n} on",
  noSceneOne: "No scene, 1 on", allLights: "Back to the initial lights", own: "The values this card starts with are only its own. The Scene Presets panel shares the rest.",
  noLights: "No lights chosen", dynamicOn: "Dynamic scene running", elsewhere: "Dynamic scene on other lights", runs: "Changes every {t} on {where}", runsOther: "Changes every {t} on {where} not chosen", halt: "Stop", stopScene: "Stop {name}", masterOn: "Turn the scene on", masterOff: "Turn the scene off",
  favorites: "Favorites", category: "Preset category", all: "See all", back: "Back", search: "Search {n} presets",
  nothing: "No preset matches. Try a category, for example {name}.",
  addFav: "Add to favorites: {name}", delFav: "Remove from favorites: {name}", stop: "Stop changing the colors", play: "Change the colors automatically", mix: "Shuffle the colors between the lights",
  brightness: "Brightness", presetBri: "{n}%, the preset's", ownBri: "{n}%", usePreset: "Use the preset's",
  lights: "Lights", settings: "Settings", none: "None", of: "{a} of {b}", more: "{name} and {n} more", nLights: "{n} lights", oneLight: "1 light",
  every: "Every {t}", fade: "Fade {t}", noFade: "No fade", leave: "Tap a light to leave it out.", outOne: "1 light stays as it is. Tap it to include it.", outMany: "{n} lights stay as they are. Tap them to include them.",
  isOff: ", off", noAnswer: "No light answers now", noAnswerHint: "The chosen lights do not answer. They come back here when they have power and network.", wider: "This scene also runs on {n} more lights. Changing it here stops it there.",
  tFade: "Fade when applying a preset", tEvery: "Change every", tMix: "Fade between colors", inSeconds: "{name}, in seconds",
  auto: "Change the colors automatically", autoOn: "They rotate between the lights", autoOff: "They stay still now",
  order: "Colors when applying", inOrder: "In order", random: "Shuffle", smooth: "Smart shuffle", inOrderHelp: "Handed out in the order of the preset.", randomHelp: "Colors change lights each time you apply.", smoothHelp: "Shuffled, without jumps between opposite colors.",
  offLights: "Turn on lights that are off too", allOn: "All of them are on now", someOn: "{a} of {b} are on now",
  reset: "Reset", copy: "Copy as action", copied: "Copied", notCopied: "Could not copy", shared: "The Scene Presets panel shares these settings.",
  pickLights: "No lights chosen. Pick at least one in Lights.", offHint: "The chosen lights are off. Tap a preset to turn them on.",
  missing: "The Scene Presets integration does not answer. Check that it is installed and running.", retry: "Try again", targets: "Apply to", instant: "instant",
};
const es: typeof en = {
  scene: "Escena", off: "Apagada", offWith: "Apagada. Se enciende con {name}", noScene: "Sin escena, {n} encendidas",
  noSceneOne: "Sin escena, 1 encendida", allLights: "Volver a las luces iniciales", own: "Los valores precargados son solo de esta card. El resto también cambia en el panel Scene Presets.",
  noLights: "Ninguna luz elegida", dynamicOn: "Escena dinámica en marcha", elsewhere: "Escena dinámica en otras luces", runs: "Cambia cada {t} en {where}", runsOther: "Cambia cada {t} en {where} sin elegir", halt: "Detener", stopScene: "Detener {name}", masterOn: "Encender la escena", masterOff: "Apagar la escena",
  favorites: "Favoritos", category: "Categoría de presets", all: "Ver todos", back: "Volver", search: "Buscar entre {n} presets",
  nothing: "Ningún preset coincide. Prueba con una categoría, por ejemplo {name}.",
  addFav: "Añadir a favoritos: {name}", delFav: "Quitar de favoritos: {name}", stop: "Detener el cambio de colores", play: "Cambiar los colores automáticamente", mix: "Mezclar los colores entre las luces",
  brightness: "Brillo", presetBri: "{n} %, el del preset", ownBri: "{n} %", usePreset: "Usar el del preset",
  lights: "Luces", settings: "Ajustes", none: "Ninguna", of: "{a} de {b}", more: "{name} y {n} más", nLights: "{n} luces", oneLight: "1 luz",
  every: "Cada {t}", fade: "Fundido {t}", noFade: "Sin fundido", leave: "Toca una luz para dejarla fuera.", outOne: "1 luz queda como está. Tócala para incluirla.", outMany: "{n} luces quedan como están. Tócalas para incluirlas.",
  isOff: ", apagada", noAnswer: "Ninguna luz responde ahora", noAnswerHint: "Las luces elegidas no responden. Vuelven a salir aquí cuando tengan corriente y red.", wider: "Esta escena también está en {n} luces más. Si la cambias aquí, se detiene allí.",
  tFade: "Fundido al aplicar un preset", tEvery: "Cambiar cada", tMix: "Fundido entre colores", inSeconds: "{name}, en segundos",
  auto: "Cambiar los colores automáticamente", autoOn: "Van rotando entre las luces", autoOff: "Ahora se quedan fijos",
  order: "Reparto de colores al aplicar", inOrder: "En orden", random: "Shuffle", smooth: "Smart shuffle", inOrderHelp: "Se reparten en el orden del preset.", randomHelp: "Los colores cambian de luz cada vez que aplicas.", smoothHelp: "Al azar, sin saltos entre colores opuestos.",
  offLights: "Encender también las apagadas", allOn: "Ahora están todas encendidas", someOn: "Ahora hay {a} de {b} encendidas",
  reset: "Restablecer", copy: "Copiar como acción", copied: "Copiado", notCopied: "No se pudo copiar", shared: "Estos ajustes también cambian en el panel Scene Presets.",
  pickLights: "No hay luces elegidas. Elige al menos una en Luces.", offHint: "Las luces elegidas están apagadas. Toca un preset para encenderlas.",
  missing: "La integración Scene Presets no responde. Comprueba que esté instalada y en marcha.", retry: "Reintentar", targets: "Aplicar en", instant: "inmediato",
};
export type Text = keyof typeof en;
export const localize = (hass: HomeAssistant | undefined) => {
  const lang = hass?.locale?.language ?? hass?.language ?? "en";
  const table = lang.startsWith("es") ? es : en;
  return (key: Text, vars: Record<string, string | number> = {}): string =>
    table[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
};
