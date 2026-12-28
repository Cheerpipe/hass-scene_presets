from datetime import timedelta
from unittest.mock import patch

import pytest
from homeassistant.helpers import entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)

from custom_components.scene_presets import applied_scene_manager, dynamic_scene_manager
from custom_components.scene_presets.file_utils import PRESET_DATA

PRESET = next(p for p in PRESET_DATA["presets"] if len(p["lights"]) > 2)
OTHER = next(p for p in PRESET_DATA["presets"] if p["id"] != PRESET["id"])
SENSOR = "sensor.scene_presets_active_scene"
A, B, C = "light.a", "light.b", "light.c"


def put(hass, light, state, xy=None, **extra):
    hass.states.async_set(
        light, state,
        {"supported_color_modes": ["xy"], "xy_color": xy, **extra} if state == "on" else {"supported_color_modes": ["xy"], **extra},
    )


@pytest.fixture
async def calls(hass):
    """Lights that do what they are told, and the calls they got."""
    calls = []
    assert await async_setup_component(hass, "http", {})

    with patch("custom_components.scene_presets.view.async_register_built_in_panel"), \
         patch("custom_components.scene_presets.view.add_extra_js_url") as extra_js, \
         patch("custom_components.scene_presets.dynamic_scenes.REJOIN_DELAY", 0):
        entry = MockConfigEntry(domain="scene_presets")
        entry.add_to_hass(hass)
        assert await hass.config_entries.async_setup(entry.entry_id)

        async def turn_on(call):
            calls.append(dict(call.data))
            if hass.states.get(call.data["entity_id"]).state != "unavailable":
                put(hass, call.data["entity_id"], "on", call.data.get("xy_color"))

        hass.services.async_register("light", "turn_on", turn_on)
        for x in (A, B, C):
            put(hass, x, "off")
        await hass.async_block_till_done()
        assert any("scene_presets_card.js" in c.args[1] for c in extra_js.call_args_list)
        yield calls
        dynamic_scene_manager.stop_all()
        applied_scene_manager.release([A, B, C, "light.g"])


async def run(hass, service, **data):
    await hass.services.async_call("scene_presets", service, data, blocking=True)
    await hass.async_block_till_done()


async def apply(hass, lights=(A, B, C), preset=PRESET, **data):
    await run(hass, "apply_preset", preset_id=preset["id"], targets={"entity_id": list(lights)}, turn_on_off_lights=True, **data)


async def start(hass, lights=(A, B, C), **data):
    await run(hass, "start_dynamic_scene", preset_id=PRESET["id"], targets={"entity_id": list(lights)}, **{"turn_on_off_lights": True, "interval": 300, **data})


async def settle(hass, seconds=10):
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=seconds))
    await hass.async_block_till_done()


def scenes(hass):
    return [(s["name"], s["dynamic"], sorted(s["lights"])) for s in hass.states.get(SENSOR).attributes["scenes"]]


async def test_applied_scene_is_remembered_until_its_lights_are_off(hass, calls):
    assert hass.states.get(SENSOR).state == ""
    await apply(hass)
    assert hass.states.get(SENSOR).state == PRESET["name"]
    await settle(hass)
    assert scenes(hass) == [(PRESET["name"], False, [A, B, C])]
    put(hass, A, "off")
    put(hass, B, "off")
    await hass.async_block_till_done()
    assert hass.states.get(SENSOR).state == PRESET["name"]
    put(hass, C, "off")
    await hass.async_block_till_done()
    assert hass.states.get(SENSOR).state == ""


async def test_turned_off_right_after_applying(hass, calls):
    await apply(hass)
    for x in (A, B, C):
        put(hass, x, "off")
    await hass.async_block_till_done()
    assert hass.states.get(SENSOR).state == ""


async def test_other_colors_end_it_but_brightness_does_not(hass, calls):
    await apply(hass)
    await settle(hass)
    for x in (A, B, C):
        put(hass, x, "on", hass.states.get(x).attributes["xy_color"], brightness=20)
    await hass.async_block_till_done()
    assert scenes(hass) == [(PRESET["name"], False, [A, B, C])]
    put(hass, A, "on", (0.1, 0.1))
    await hass.async_block_till_done()
    assert scenes(hass) == [(PRESET["name"], False, [B, C])]
    put(hass, B, "on", (0.1, 0.1))
    await hass.async_block_till_done()
    assert hass.states.get(SENSOR).state == ""


async def test_a_second_scene_replaces_the_first(hass, calls):
    await apply(hass)
    await settle(hass)
    await apply(hass, preset=OTHER)
    assert scenes(hass) == [(OTHER["name"], False, [A, B, C])]
    await settle(hass)
    await start(hass)
    assert scenes(hass) == [(PRESET["name"], True, [A, B, C])]


async def test_a_dynamic_scene_that_stops_stays_as_applied(hass, calls):
    await start(hass)
    scene_id = dynamic_scene_manager.get_all()[0].id
    await run(hass, "stop_dynamic_scene", id=scene_id)
    assert scenes(hass) == [(PRESET["name"], False, [A, B, C])]


async def test_light_without_answer_gets_nothing_when_applying(hass, calls):
    put(hass, A, "unavailable")
    await apply(hass)
    assert sorted(c["entity_id"] for c in calls) == [B, C]
    assert scenes(hass) == [(PRESET["name"], False, [B, C])]


@pytest.mark.parametrize("comes_back", ["on", "off"])
async def test_light_that_comes_back_joins_the_dynamic_scene(hass, calls, comes_back):
    put(hass, A, "unavailable")
    await start(hass)
    calls.clear()
    put(hass, A, "unknown")
    put(hass, A, comes_back)
    await hass.async_block_till_done()
    assert [c["entity_id"] for c in calls] == [A]
    assert tuple(calls[0]["xy_color"]) in [(c["x"], c["y"]) for c in PRESET["lights"]]


async def test_light_turned_off_by_hand_does_not_join(hass, calls):
    await start(hass)
    put(hass, A, "off")
    await hass.async_block_till_done()
    calls.clear()
    put(hass, A, "unavailable")
    put(hass, A, "off")
    await hass.async_block_till_done()
    assert calls == []


async def test_light_that_comes_back_after_everything_is_off(hass, calls):
    put(hass, A, "unavailable")
    await start(hass)
    put(hass, B, "off")
    put(hass, C, "off")
    calls.clear()
    put(hass, A, "off")
    await hass.async_block_till_done()
    assert calls == []


@pytest.mark.parametrize(("domain", "options", "expected"), [
    ("relative_light_group", {}, [A, B]),
    ("relative_light_group", {"hide_members": True}, ["light.g"]),
    ("group", {}, [A, B]),
    ("lightener", {}, ["light.g"]),
])
async def test_groups(hass, calls, domain, options, expected):
    entry = MockConfigEntry(domain=domain, options=options)
    entry.add_to_hass(hass)
    er.async_get(hass).async_get_or_create("light", domain, "g", suggested_object_id="g", config_entry=entry)
    put(hass, "light.g", "off", entity_id=[A, B])
    await apply(hass, ["light.g"])
    assert sorted(c["entity_id"] for c in calls) == expected


async def test_favorites(hass, calls, hass_ws_client):
    client = await hass_ws_client(hass)

    async def ask(**msg):
        await client.send_json_auto_id(msg)
        return (await client.receive_json())["result"]["preset_ids"]

    assert await ask(type="scene_presets/get_favorites") == []
    assert await ask(type="scene_presets/change_favorites", add=["1", "2"]) == ["1", "2"]
    assert await ask(type="scene_presets/change_favorites", add=["2", "3"], remove=["1"]) == ["2", "3"]
    assert await ask(type="scene_presets/get_favorites") == ["2", "3"]
