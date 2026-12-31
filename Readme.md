<div align="center">
    <img src="assets/logo/github_banner.svg" width="600" alt="scene_presets">
</div>
<br/>

This custom_component is an implementation of an idea not all too dissimilar to what the Philips Hue app calls Scenes.
Apart from that though, it has nothing to do with Hue. No bridge required.

Everything has been implemented entirely inside this custom_component, meaning that it works with every `light` entity.
No vendor restrictions. No need for special bridges.
And, most importantly, no account required :-)

This is a fork of [Hypfer/hass-scene_presets](https://github.com/Hypfer/hass-scene_presets), based on its version 2.5.0.
It keeps everything the original does, its presets, panel and services, and adds a card for your dashboards and popups,
settings and scenes as Home Assistant entities, and dynamic scenes that take back the lights that return.

<div align="center">
    <img src="img/card-dynamic.jpg" width="32%" alt="The card with a dynamic scene running, its lights and brightness">
    <img src="img/card-settings.jpg" width="32%" alt="The settings of the card, with shuffle and smart shuffle">
    <img src="img/card-browse.jpg" width="32%" alt="All the presets, with search and favorites">
</div>

## What it adds to the original

| | Original | This fork |
| --- | --- | --- |
| **Where you use it** | Its panel in the sidebar | The panel, and a [card](./card/README.md) with a visual editor for any dashboard or popup |
| **What is on now** | The dynamic scenes, in the panel | Also the presets applied once, in the card and in `sensor.scene_presets_active_scene` |
| **Settings** | Stored in each browser | Switches and numbers of Home Assistant: the same in every device, and ready for automations |
| **Favorites** | Stored in each browser | Stored in Home Assistant, for every browser and user |
| **Lights that are off** | Always turned on | You choose if a preset turns them on, with `turn_on_off_lights` |
| **A light that loses its power or network** | Stays out for the rest of the dynamic scene | Takes the dynamic scene again as soon as it is back |
| **Groups** | Light groups | Also the ones of [Relative Light Group](https://github.com/Cheerpipe/ha-relative-light-group) |

### The card

- All the presets in one line you swipe with a finger, by category and with your favorites first.
- A switch for the scene, and a row with a **Stop** for every dynamic scene that is running.
- Each light with its own icon and color: tap one to leave it out.
- Brightness, times, shuffle and smart shuffle, as in the panel.
- It can be limited to a room or to some lights, and still let you [add others](./card/README.md#options) when you need them.
- English and Spanish.

| In a popup, for one room | Visual editor |
| --- | --- |
| ![The card in a popup](./card/docs/card.jpg) | ![The visual editor of the card](./card/docs/editor.jpg) |

### The panel and the services

![The panel in the sidebar](./img/ui.png)

![A service call](./img/service.png)


## Installation

1. Add `https://github.com/Cheerpipe/hass-scene_presets` as a custom repository of type `integration` in HACS: https://hacs.xyz/docs/faq/custom_repositories/
2. Restart Home Assistant
3. Navigate to Settings > Devices & Services
4. Click Add integration
5. Search for Scene Presets
6. Click on it and follow the wizard 🧙

You should now have a new item in your sidebar.

## Usage

The `scene_presets` component can either be used via its UI or by calling its services in automations, scripts etc.

It is compatible with any color-capable light entity. Additionally, it will also try its best to map colors to a matching
color temperature if it encounters a light that only features tunable white capabilities.


### UI Usage

To get to know what is possible, I'd recommend opening up the UI first and playing around for a bit.<br/>
For that, simply open the Home Assistant sidebar, navigate to "Scene Presets", select your lights and then click on a preset tile to apply it.

Your favorite presets are stored in Home Assistant, so every browser and user has the same ones. Favorites that a browser had before are added to them the first time.<br/>
The last selected targets are remembered by your browser.

The tunables section allows you to further customize how the preset should be applied.<br/>
In normal mode, you have the following options:
- Shuffle - Whether or not the colors should be shuffled before applying them to the provided list of targets
- Smart Shuffle - Attempt to create smooth color transitions when shuffling. See [the docs](./docs/Smart%20Shuffle.md) for more info
- Custom brightness - Override the brightness specified in the preset
- Custom transition - Default transition time in normal mode is 1s

In both modes, `Turn On Off Lights` tells if the lights that are off are turned on too.

#### Dynamic Scenes

If you enable the `dynamic` toggle, you will have `Dynamic Scenes`.<br/>
These are endless loops that apply the same preset with `smart shuffled` colors every `interval` with a `transition` as specified.

`Dynamic Scenes` can be useful to e.g. have ambient lighting that constantly changes but does so mostly unnoticeable.<br/>
For that effect to work, you of course need to pick suitably long durations for `interval` and `transition`.

You can see all active dynamic scenes at the top of the UI. To stop them, just tap them.

Furthermore, you should know that<br/>
- a dynamic scene will automatically stop once you turn off all lights it was active on.
- a dynamic scene will be stopped if a second one is started that would also interact with a light that is already part of the first one.
- if you turn off parts of the lights that are part of a dynamic scene, they will not be turned back on by it.
- a light that loses its power or network takes the scene again as soon as it is back.
- a dynamic scene that you stop leaves its colors, so its preset stays as the active scene until you change them.
- dynamic scenes can put a lot of strain on your zigbee network if you pick many lights and very short intervals.
- dynamic scenes may suffer from different lights having different command delays. Picking a longer transition time helps to mask that.
- dynamic scenes do not survive a restart of home assistant. This is intentional.
- dynamic scenes will on first iteration always use a transition of 0.5s and no smart shuffle for instant results and to make sure to get all colors of the selected preset into the rotation.

### Dashboard card

`custom:scene-presets-card` is part of the integration and needs no installation or resource of its own.
It has a visual editor. See [its page](./card/README.md) for examples and options.

### Active scene

`sensor.scene_presets_active_scene` tells which presets are on now, both dynamic scenes and presets that were applied once.
Its `scenes` attribute has, for each one, `preset_id`, `name`, `dynamic` and `lights`.

A preset that was applied once is forgotten when its lights are turned off, when more than half of them take other colors,
or when Home Assistant restarts. Changing only the brightness keeps it.

### Groups

Light groups, including the ones of [Relative Light Group](https://github.com/Cheerpipe/ha-relative-light-group), are replaced by their members, so each one gets its own color.
A group that hides its members is used as a single light.

### Service usage

The UI is not the only way to use this component. In fact, it too just calls the services provided by it.

You can use the services to e.g. bind scene presets to a button on a remote or someone entering a room or maybe even a voice command.

To make this easier, you can use the UI, do the action you'd like to do and then click on the robot icon on the top right.<br/>
This will then open a dialog that looks like this with a copy-pasteable service call for easy automation:

![last_action_payload.png](./img/last_action_payload.png)

### Advanced usage

For advanced usage, use the Home Assistant DevTools and call the services provided by the custom_component directly.<br/>
Preset IDs can be found in the overview here: [assets](./custom_components/scene_presets/assets/Readme.md)

If you're a developer, you can also add your own presets by creating a json file.<br/>
Check the [docs page on that](./docs/Custom%20Presets.md) for more info.


## Development

- Panel: `npm install` and `npm run build` in the root.
- Card: `npm install`, `npm test` and `npm run build` in [card](./card).
- Integration: `pytest`, with `pytest-homeassistant-custom-component` installed.

## Docs

Check out the [./docs/](./docs) folder.

## Misc

Check out the [assets](./custom_components/scene_presets/assets/Readme.md) folder for a list with all presets available.
All of them have been manually extracted in a clean-room way by setting a group of lights to a scene and then noting the different x,y values + its name.

## Credits

The integration, its panel and its presets are the work of [Sören Beye (Hypfer)](https://github.com/Hypfer/hass-scene_presets).
