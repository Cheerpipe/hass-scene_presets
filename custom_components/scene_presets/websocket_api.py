import voluptuous as vol
from homeassistant.components import websocket_api

def async_setup_websocket_api(_hass, dynamic_scene_manager, favorites) -> None:
    @websocket_api.websocket_command(
        {
            vol.Required("type"): "scene_presets/get_dynamic_scenes",
        }
    )
    def ws_get_dynamic_scenes(
            hass, connection, msg
    ) -> None:
        connection.send_result(msg["id"], dynamic_scene_manager.get_all_as_dict())

    @websocket_api.websocket_command(
        {
            vol.Required("type"): "scene_presets/get_favorites",
        }
    )
    def ws_get_favorites(
            hass, connection, msg
    ) -> None:
        connection.send_result(msg["id"], {"preset_ids": favorites.preset_ids})

    @websocket_api.websocket_command(
        {
            vol.Required("type"): "scene_presets/change_favorites",
            vol.Optional("add", default=[]): vol.All([str], vol.Length(max=1000)),
            vol.Optional("remove", default=[]): vol.All([str], vol.Length(max=1000)),
        }
    )
    def ws_change_favorites(
            hass, connection, msg
    ) -> None:
        favorites.change(msg["add"], msg["remove"])
        connection.send_result(msg["id"], {"preset_ids": favorites.preset_ids})


    websocket_api.async_register_command(_hass, ws_get_dynamic_scenes)
    websocket_api.async_register_command(_hass, ws_get_favorites)
    websocket_api.async_register_command(_hass, ws_change_favorites)
