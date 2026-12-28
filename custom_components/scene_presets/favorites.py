"""Favorite presets, shared by every browser and user of the home."""
from homeassistant.helpers.storage import Store

from .const import DOMAIN


class Favorites:
    def __init__(self, hass):
        self._store = Store(hass, 1, f"{DOMAIN}.favorites")
        self.preset_ids = []

    async def async_load(self):
        self.preset_ids = (await self._store.async_load() or {}).get("preset_ids", [])

    def change(self, add, remove):
        """Only what changes is sent, so two browsers do not undo each other."""
        kept = [x for x in self.preset_ids if x not in remove]
        self.preset_ids = list(dict.fromkeys([*kept, *add]))
        self._store.async_delay_save(lambda: {"preset_ids": self.preset_ids}, 1)
