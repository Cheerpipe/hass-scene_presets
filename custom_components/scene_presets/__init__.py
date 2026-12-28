import voluptuous as vol
import homeassistant.helpers.config_validation as cv
import logging
from homeassistant.core import HomeAssistant, SupportsResponse
from homeassistant.config_entries import ConfigEntry
from .const import *

from .applied_scenes import AppliedSceneManager
from .dynamic_scenes import DynamicScene, DynamicSceneManager
from .favorites import Favorites
from .presets import apply_preset
from .view import async_setup_view, async_remove_view
from .util import resolve_targets
from .websocket_api import async_setup_websocket_api

CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)

APPLY_PRESET_SCHEMA = vol.Schema({
    vol.Required(ATTR_SCENE_PRESET_ID): cv.string,
    vol.Required(ATTR_TARGETS): vol.Any(dict),
    vol.Optional(ATTR_BRIGHTNESS): vol.Coerce(int),
    vol.Optional(ATTR_TRANSITION, default=1): vol.Coerce(int),
    vol.Optional(ATTR_SHUFFLE, default=False): cv.boolean,
    vol.Optional(ATTR_SMART_SHUFFLE, default=False): cv.boolean,
    vol.Optional(ATTR_TURN_ON_OFF_LIGHTS, default=False): cv.boolean,
})

START_DYNAMIC_SCENE_SCHEMA = vol.Schema({
    vol.Required(ATTR_SCENE_PRESET_ID): cv.string,
    vol.Required(ATTR_TARGETS): vol.Any(dict),
    vol.Optional(ATTR_INTERVAL, default=60): vol.Coerce(int),
    vol.Optional(ATTR_BRIGHTNESS): vol.Coerce(int),
    vol.Optional(ATTR_TRANSITION, default=1): vol.Coerce(int),
    vol.Optional(ATTR_TURN_ON_OFF_LIGHTS, default=False): cv.boolean,
})

STOP_DYNAMIC_SCENE_SCHEMA = vol.Schema({
    vol.Required(ATTR_DYNAMIC_SCENE_ID): cv.string,
})

STOP_DYNAMIC_SCENES_FOR_TARGETS_SCHEMA = vol.Schema({
    vol.Required(ATTR_TARGETS): vol.Any(dict),
})


_LOGGER = logging.getLogger(__name__)

PLATFORMS = ["sensor", "number", "switch"]

dynamic_scene_manager = DynamicSceneManager()
applied_scene_manager = AppliedSceneManager()


async def async_setup(hass, config):
    async def apply_preset_service(call):
        preset_id = call.data.get(ATTR_SCENE_PRESET_ID)
        targets = call.data.get(ATTR_TARGETS)
        brightness_override = call.data.get(ATTR_BRIGHTNESS)
        transition = call.data.get(ATTR_TRANSITION, 1)
        shuffle = call.data.get(ATTR_SHUFFLE, False)
        smart_shuffle = call.data.get(ATTR_SMART_SHUFFLE, False)
        turn_on_off_lights = call.data.get(ATTR_TURN_ON_OFF_LIGHTS, False)

        light_entity_ids = resolve_targets(hass, targets)

        applied = await apply_preset(
            hass,
            preset_id,
            light_entity_ids,
            transition,
            shuffle,
            smart_shuffle,
            brightness_override,
            turn_on_off_lights
        )

        applied_scene_manager.add(hass, preset_id, applied, transition)

    def keep_as_applied(scene):
        # The lights of a dynamic scene that stops keep its colors
        applied_scene_manager.add(
            hass,
            scene.parameters.get("preset_id"),
            [
                x for x in scene.parameters.get("light_entity_ids")
                if (state := hass.states.get(x)) and state.state == "on"
            ],
            scene.parameters.get("transition")
        )

    async def start_dynamic_scene(call):
        # always stop any existing actions first
        await stop_scenes_for_targets(call)

        preset_id = call.data.get(ATTR_SCENE_PRESET_ID)
        targets = call.data.get(ATTR_TARGETS)
        interval = call.data.get(ATTR_INTERVAL)

        brightness_override = call.data.get(ATTR_BRIGHTNESS)
        transition = call.data.get(ATTR_TRANSITION, 1)
        shuffle = True
        turn_on_off_lights = call.data.get(ATTR_TURN_ON_OFF_LIGHTS, False)

        light_entity_ids = resolve_targets(hass, targets)
        applied_scene_manager.release(light_entity_ids)

        return dynamic_scene_manager.create_new(
            hass,
            {
                "preset_id": preset_id,
                "light_entity_ids": light_entity_ids,
                "brightness": brightness_override,
                "transition": transition,
                "shuffle": shuffle,
                "turn_on_off_lights": turn_on_off_lights
            },
            interval
        )

    async def stop_dynamic_scene(call):
        scene_id = call.data.get(ATTR_DYNAMIC_SCENE_ID)

        scene = dynamic_scene_manager.get_by_id(scene_id)

        dynamic_scene_manager.delete_by_id(scene_id)

        if scene:
            keep_as_applied(scene)

    async def stop_scenes_for_targets(call):
        targets = call.data.get(ATTR_TARGETS)

        light_entity_ids = resolve_targets(hass, targets)

        for light_entity_id in light_entity_ids:
            dynamic_scene_manager.stop_all_for_entity_id(light_entity_id)

    async def stop_dynamic_scenes_for_targets(call):
        before = dynamic_scene_manager.get_all()

        await stop_scenes_for_targets(call)

        for scene in before:
            if dynamic_scene_manager.get_by_id(scene.id) is None:
                keep_as_applied(scene)

    async def stop_all_dynamic_scenes(call):
        scenes = dynamic_scene_manager.get_all()

        dynamic_scene_manager.stop_all()

        for scene in scenes:
            keep_as_applied(scene)

    async def get_dynamic_scenes(call):
        return dynamic_scene_manager.get_all_as_dict()


    hass.services.async_register(
        DOMAIN,
        SERVICE_APPLY_PRESET,
        apply_preset_service,
        schema=APPLY_PRESET_SCHEMA,
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_GET_DYNAMIC_SCENES,
        get_dynamic_scenes,
        supports_response=SupportsResponse.ONLY
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_START_DYNAMIC_SCENE,
        start_dynamic_scene,
        schema=START_DYNAMIC_SCENE_SCHEMA,
        supports_response=SupportsResponse.OPTIONAL
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_STOP_DYNAMIC_SCENE,
        stop_dynamic_scene,
        schema=STOP_DYNAMIC_SCENE_SCHEMA
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_STOP_DYNAMIC_SCENES_FOR_TARGETS,
        stop_dynamic_scenes_for_targets,
        schema=STOP_DYNAMIC_SCENES_FOR_TARGETS_SCHEMA
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_STOP_ALL_DYNAMIC_SCENES,
        stop_all_dynamic_scenes,
    )


    return True

async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry
) -> bool:
    hass.data.setdefault(DOMAIN, {})

    await async_setup_view(hass)

    favorites = Favorites(hass)
    await favorites.async_load()

    async_setup_websocket_api(hass, dynamic_scene_manager, favorites)

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    return True

async def async_remove_entry(
    hass: HomeAssistant, entry: ConfigEntry
) -> None:

    await async_remove_view(hass)