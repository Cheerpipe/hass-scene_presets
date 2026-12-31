# Scene Presets Card

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A Home Assistant card for the [Scene Presets](../Readme.md) integration: apply a
preset, change its brightness and times, choose its lights and turn the scene off. It is made to live inside a popup,
such as [More-Info Popup Card](https://github.com/Cheerpipe/ha-more-info-popup-card), and also works on a dashboard.

| Card in a popup | Visual editor |
| --- | --- |
| ![Card](docs/card.jpg) | ![Editor](docs/editor.jpg) |

- It opens with **what is on now**: the preset, its lights, brightness and times.
- All the presets are in **one line**: your favorites, and then every category after its name. The menu jumps to a
  category, and follows you while you scroll.
- One **switch** turns the scene off, and on again with the last preset. While it is off, no dynamic scene runs on the
  lights of the card: it also stops, and turns off, the ones on lights that are not chosen.
- Every **dynamic scene** that is running on those lights has its own row with a **Stop**. Its lights stay on, with the
  colors they have.
- Every light with **its own icon and color**. Tap one to leave it out.
- Only the **lights that answer**: one that is `unavailable` or `unknown` is not shown and gets no scene, and it comes
  back by itself. So `available` can have every light of a room, also the ones without power now.
- The **target picker of Home Assistant** chooses lights, devices, areas and labels.
- It can be limited to a room, and still let you add other lights with the picker. It can start with its own values, and hide what you do not need.
- English and Spanish.

It is part of the integration: with Scene Presets installed, `custom:scene-presets-card` is already there.

If you used it from its own repository before, remove that one.

## Examples

```yaml
# The whole home. It continues with the scene that is running, or with the last lights.
type: custom:scene-presets-card
```

```yaml
# One room: its lights are chosen, and the picker only offers its lights and labels.
type: custom:scene-presets-card
area: Living room
```

```yaml
# Some lights, and the picker to add any other of the home.
type: custom:scene-presets-card
available:
  entity_id: light.living_room_all
targets:
  entity_id: light.living_room
add_lights: true
```

```yaml
# Everything set.
type: custom:scene-presets-card
available: # the only lights that can be chosen
  entity_id: [light.ceiling, light.shelf]
  label_id: [reading]
targets: # chosen when it opens
  entity_id: [light.ceiling]
search: [entity] # what the picker offers
settings: # values it starts with
  preset: Savanna sunset
  brightness_pct: 40
  dynamic: true
  interval: 60
  transition: 30
categories: [Cozy, Dreamy]
hide: [copy, order]
```

## Options

All of them are in the visual editor, except `plain`.

| Option | What it does |
| --- | --- |
| `area` | Name or id of an area, or a list. The same as `targets` and `available` with that area and `search: [entity, label]`. |
| `targets` | Lights chosen when it opens: `entity_id`, `device_id`, `area_id`, `floor_id`, `label_id` and `exclude`. |
| `available` | The only lights that can be chosen, with the same keys. Without it, the whole home. |
| `entity` | A light or a group, instead of `targets`. In More-Info Popup Card it can be `entity: this`. |
| `search` | What the picker offers: `entity`, `device`, `area` (and floors), `label`. `false` removes it. |
| `add_lights` | `true` shows the picker with every light of the home in a card limited by `area` or `available`, to add others to its own. It wins over `search: false` and over `picker` in `hide`; a list in `search` still says what it offers. |
| `settings` | Values it starts with: `preset`, `brightness_pct`, `fade`, `dynamic`, `interval`, `transition`, `shuffle`, `smart_shuffle`, `turn_on_off_lights`. |
| `hide` | Hidden parts: `power`, `category`, `browse`, `brightness`, `lights`, `picker`, `off_lights`, `settings`, `fade`, `auto`, `interval`, `transition`, `order`, `reset`, `copy`. |
| `categories` | The only preset categories it shows. |
| `category` | The category it opens at. |
| `tab` | `lights` (default) or `settings`. |
| `title` | Title next to the switch. |
| `color` | Accent color: one of Home Assistant (`red`, `purple`…) or any CSS color. |
| `plain` | `true` removes the background and the border. Inside a popup they are removed anyway. |

The values in `settings` belong to that card. They are not applied until you tap a preset or the switch, and they do
not change the settings of the Scene Presets panel. A scene that is already running keeps its own. Values you do not
set are read from, and saved to, the integration, as the panel does.

## How it knows which scene is on

- **A scene that changes by itself**: the integration tells its preset, lights, brightness and times.
- **A scene that stays still**: the integration remembers it until its lights are turned off or take other colors. After
  a restart of Home Assistant, the card compares the colors of the lights with the presets. With a single light it may
  not recognize it.

## Development

`npm install`, then `npm run typecheck`, `npm test` and `npm run build`. The result goes to
`custom_components/scene_presets/frontend/`.
