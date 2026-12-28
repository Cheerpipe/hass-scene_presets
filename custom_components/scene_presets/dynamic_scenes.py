import uuid
import asyncio
import logging
from homeassistant.core import callback
from homeassistant.helpers.event import async_track_state_change_event
from .presets import apply_preset
from .const import *

_LOGGER = logging.getLogger(__name__)

# What a light needs to take commands after it comes back
REJOIN_DELAY = 2


class DynamicScene:
    def __init__(self, hass, self_destruct_callback, parameters, interval):
        self.id = str(uuid.uuid4())
        self.hass = hass
        self.interval = interval
        self._running = False
        self._task = None
        self.parameters = parameters
        self.self_destruct_callback = self_destruct_callback

        states = {x: hass.states.get(x) for x in parameters.get("light_entity_ids")}
        # Lights that do not answer now, and lights that nobody turned off on purpose
        self._missing = {x for x, state in states.items() if state is None or state.state == "unavailable"}
        self._wanted_on = {
            x for x, state in states.items()
            if parameters.get(ATTR_TURN_ON_OFF_LIGHTS) or (state is not None and state.state == "on")
        }
        self._rejoin_tasks = set()
        self._unsub = async_track_state_change_event(hass, list(states), self._light_changed)

        self.start_loop()

    async def _loop(self):
        run_count = 0

        while self._running:
            light_entity_ids = self.parameters.get("light_entity_ids")
            transition = self.parameters.get(ATTR_TRANSITION)
            smart_shuffle = True

            if run_count == 0:
                transition = 0.5
                smart_shuffle = False
            else:
                entity_states = [
                    self.hass.states.get(x)
                    for x in light_entity_ids
                    if x is not None
                ]
                lights_on = len([x for x in entity_states if x and x.state == "on"])

                if lights_on == 0:
                    self._running = False
                    self.self_destruct_callback(self.id)
                    return
                else:
                    # The user probably purposefully turned off parts of the lights, so if one is off, we ignore it
                    light_entity_ids = [
                        entity_id for entity_id, state in zip(light_entity_ids, entity_states)
                        if state and state.state == "on"
                    ]


            await apply_preset(
                self.hass,
                self.parameters.get(ATTR_SCENE_PRESET_ID),
                light_entity_ids,
                transition,
                self.parameters.get(ATTR_SHUFFLE),
                smart_shuffle,
                self.parameters.get(ATTR_BRIGHTNESS, None),
                self.parameters.get(ATTR_TURN_ON_OFF_LIGHTS, False)
            )
            run_count += 1

            await asyncio.sleep(self.interval)

    @callback
    def _light_changed(self, event):
        entity_id = event.data["entity_id"]
        new_state = event.data["new_state"]

        if new_state is None or new_state.state == "unavailable":
            self._missing.add(entity_id)
        elif new_state.state not in ("on", "off"):
            return
        elif entity_id in self._missing:
            self._missing.discard(entity_id)
            task = self.hass.async_create_task(self._rejoin(entity_id))
            self._rejoin_tasks.add(task)
            task.add_done_callback(self._rejoin_tasks.discard)
        elif new_state.state == "on":
            self._wanted_on.add(entity_id)
        else:
            self._wanted_on.discard(entity_id)

    async def _rejoin(self, entity_id):
        """A light that had no power or network takes the scene at once."""
        await asyncio.sleep(REJOIN_DELAY)

        def is_on(x):
            state = self.hass.states.get(x)
            return state is not None and state.state == "on"

        if not is_on(entity_id):
            # It came back turned off: it is only turned on if it was part of a scene that is still on
            others = [x for x in self.parameters.get("light_entity_ids") if x != entity_id]
            if entity_id not in self._wanted_on or not any(is_on(x) for x in others):
                return

        await apply_preset(
            self.hass,
            self.parameters.get(ATTR_SCENE_PRESET_ID),
            [entity_id],
            1,
            True,
            False,
            self.parameters.get(ATTR_BRIGHTNESS, None),
            True
        )

    def start_loop(self):
        if self._running:
            return
        self._running = True
        # In the background, as Home Assistant would otherwise wait for a loop that never ends
        self._task = self.hass.async_create_background_task(self._loop(), f"scene_presets {self.id}")

    def stop_loop(self):
        if self._task:
            self._task.cancel()

        self._running = False

        if self._unsub:
            self._unsub()
            self._unsub = None

        for task in list(self._rejoin_tasks):
            task.cancel()

    def to_dict(self):
        return {
            "id": self.id,
            "interval": self.interval,
            "parameters": self.parameters,
            "running": self._running,
        }

    def __del__(self):
        self.stop_loop()


class DynamicSceneManager:
    def __init__(self):
        self.dynamic_scenes = {}
        self._update_callbacks = []

    def add_update_callback(self, callback):
        self._update_callbacks.append(callback)

    def remove_update_callback(self, callback):
        if callback in self._update_callbacks:
            self._update_callbacks.remove(callback)

    def _fire_update_callbacks(self):
        for callback in self._update_callbacks:
            callback()

    def create_new(self, hass, parameters, interval):
        scene = DynamicScene(
            hass,
            lambda scene_id: self.delete_by_id(scene_id),
            parameters,
            interval
        )
        self.dynamic_scenes[scene.id] = scene
        self._fire_update_callbacks()
        return scene.to_dict()

    def get_by_id(self, id):
        return self.dynamic_scenes.get(id)

    def delete_by_id(self, id):
        active_scene = self.dynamic_scenes.get(id)

        if active_scene:
            active_scene.stop_loop()
            del self.dynamic_scenes[id]
            self._fire_update_callbacks()

    def stop_all(self):
        scenes_to_delete = []

        for scene in self.dynamic_scenes.values():
            scene.stop_loop()
            scenes_to_delete.append(scene.id)

        for scene_id in scenes_to_delete:
            del self.dynamic_scenes[scene_id]

        if scenes_to_delete:
            self._fire_update_callbacks()

    def stop_all_for_entity_id(self, entity_id):
        scenes_to_delete = []

        for scene in self.dynamic_scenes.values():
            entity_ids = scene.parameters.get("light_entity_ids", [])
            if entity_id in entity_ids:
                scene.stop_loop()
                scenes_to_delete.append(scene.id)

        for scene_id in scenes_to_delete:
            del self.dynamic_scenes[scene_id]

        if scenes_to_delete:
            self._fire_update_callbacks()

    def get_all(self):
        return list(self.dynamic_scenes.values())

    def get_all_as_dict(self):
        scenes_dict = {"dynamic_scenes": []}

        for scene in self.dynamic_scenes.values():
            scenes_dict["dynamic_scenes"].append(scene.to_dict())

        return scenes_dict
