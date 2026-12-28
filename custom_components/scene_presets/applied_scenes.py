"""Presets that were applied once and stay still.

A dynamic scene has a loop that knows it is running. A preset that is only applied has nothing,
so this remembers it, and forgets it when its lights are turned off or take other colors.
It does not survive a restart of Home Assistant, as dynamic scenes do not.
"""
import math
import uuid

from homeassistant.core import callback
from homeassistant.helpers.event import async_call_later, async_track_state_change_event

# Lights keep reporting for a moment after a transition
SETTLE_SECONDS = 5
# Distance in xy from which it is another color, and not the rounding of the light
COLOR_TOLERANCE = 0.02


def look_of(state):
    return state.attributes.get("xy_color"), state.attributes.get("effect")


def looks_different(before, now):
    (color_before, effect_before), (color_now, effect_now) = before, now
    if effect_before != effect_now:
        return True
    if color_before is None or color_now is None:
        return False
    return math.dist(color_before, color_now) > COLOR_TOLERANCE


class AppliedScene:
    def __init__(self, hass, on_change, on_end, preset_id, light_entity_ids, transition):
        self.id = str(uuid.uuid4())
        self.preset_id = preset_id
        self.light_entity_ids = list(light_entity_ids)
        self._hass = hass
        self._on_change = on_change
        self._on_end = on_end
        self._total = len(self.light_entity_ids)
        self._changed = 0
        # How each light was once the transition ended. Until then, nothing is compared
        self._looks = None
        self._unsub = [
            async_call_later(hass, (transition or 0) + SETTLE_SECONDS, self._settle),
            async_track_state_change_event(hass, self.light_entity_ids, self._state_changed),
        ]

    @callback
    def stop(self):
        unsub, self._unsub = self._unsub, []
        for remove in unsub:
            remove()

    def _is_on(self, entity_id):
        state = self._hass.states.get(entity_id)
        return state is not None and state.state == "on"

    @callback
    def _settle(self, _now):
        self._unsub.pop(0)
        self.light_entity_ids = [x for x in self.light_entity_ids if self._is_on(x)]
        self._total = len(self.light_entity_ids)
        self._looks = {x: look_of(self._hass.states.get(x)) for x in self.light_entity_ids}
        if self.light_entity_ids:
            self._on_change()
        else:
            self._on_end(self)

    @callback
    def _state_changed(self, event):
        entity_id = event.data["entity_id"]
        old_state = event.data["old_state"]
        new_state = event.data["new_state"]
        if entity_id not in self.light_entity_ids or new_state is None:
            return

        if new_state.state == "off":
            # While it is being applied, a light may still report that it is off
            turned_off = self._looks is not None or (old_state is not None and old_state.state == "on")
            if turned_off and not any(self._is_on(x) for x in self.light_entity_ids):
                self._on_end(self)
        elif new_state.state == "on" and self._looks is not None:
            if looks_different(self._looks[entity_id], look_of(new_state)):
                self.release([entity_id])
                self._on_change()

    @callback
    def release(self, light_entity_ids):
        """These lights show something else now."""
        kept = [x for x in self.light_entity_ids if x not in light_entity_ids]
        if len(kept) == len(self.light_entity_ids):
            return
        self._changed += len(self.light_entity_ids) - len(kept)
        self.light_entity_ids = kept
        # With most of its lights gone, or with none on, it is not this scene anymore
        if self._changed > self._total / 2 or not any(self._is_on(x) for x in kept):
            self._on_end(self)


class AppliedSceneManager:
    def __init__(self):
        self._scenes = []
        self._update_callbacks = []

    def add_update_callback(self, update_callback):
        self._update_callbacks.append(update_callback)

    def remove_update_callback(self, update_callback):
        if update_callback in self._update_callbacks:
            self._update_callbacks.remove(update_callback)

    @callback
    def _fire_update_callbacks(self):
        for update_callback in self._update_callbacks:
            update_callback()

    @callback
    def add(self, hass, preset_id, light_entity_ids, transition):
        self._release(light_entity_ids)
        if light_entity_ids:
            self._scenes.append(AppliedScene(
                hass, self._fire_update_callbacks, self._ended, preset_id, light_entity_ids, transition
            ))
        self._fire_update_callbacks()

    @callback
    def release(self, light_entity_ids):
        """Another scene takes these lights."""
        self._release(light_entity_ids)
        self._fire_update_callbacks()

    def _release(self, light_entity_ids):
        for scene in list(self._scenes):
            scene.release(light_entity_ids)

    @callback
    def _ended(self, scene):
        if scene not in self._scenes:
            return
        scene.stop()
        self._scenes.remove(scene)
        self._fire_update_callbacks()

    def get_all(self):
        return list(self._scenes)
