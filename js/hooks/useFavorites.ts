import {useEffect, useState} from "react";

const STORAGE_KEY = "scene_presets_apply_page_favorite_presets";
const SHARED_KEY = "scene_presets_favorites_shared"; // Same key as in the card

const readLocal = (): Array<string> => {
    try {
        return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    } catch (error) {
        console.warn(error);
        return [];
    }
};

/**
 * Favorites are stored in Home Assistant, so that every browser has the same ones.
 * localStorage only holds a copy to be able to show something before the response is there.
 */
export const useFavorites = (hass: any): [Array<string>, (id: string) => void] => {
    const [favorites, setFavorites] = useState<Array<string>>(readLocal);

    const store = (ids: Array<string>) => {
        setFavorites(ids);
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
        } catch (error) {
            console.warn(error);
        }
    };

    const send = (message: any) => {
        return hass.callWS(message).then(({preset_ids}) => {
            store(preset_ids);
            window.localStorage.setItem(SHARED_KEY, "1");
        }).catch((error) => {
            console.warn("Failed to sync favorites", error);
        });
    };

    useEffect(() => {
        const local = readLocal();

        if (!window.localStorage.getItem(SHARED_KEY) && local.length > 0) {
            send({type: "scene_presets/change_favorites", add: local});
        } else {
            send({type: "scene_presets/get_favorites"});
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const toggle = (id: string) => {
        const isFavorite = favorites.includes(id);

        store(isFavorite ? favorites.filter(e => e !== id) : [...favorites, id]);
        send({type: "scene_presets/change_favorites", [isFavorite ? "remove" : "add"]: [id]});
    };

    return [favorites, toggle];
};
