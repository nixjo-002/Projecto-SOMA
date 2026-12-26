"use client";

import { useEffect, useState } from 'react';
import { recipePhoto } from './businessApi';

// Foto de una versión de receta: cada versión guarda la suya y no cambia, así que se pide una vez
// por id y queda en memoria mientras la página esté abierta.
const photos = new Map<string, Promise<string | null>>();

function load(id: string) {
    let found = photos.get(id);
    if (!found) {
        found = recipePhoto(id).then((r) => `data:image/jpeg;base64,${r.photo}`, () => {
            photos.delete(id);
            return null;
        });
        photos.set(id, found);
    }
    return found;
}

export function useRecipePhoto(id: string | undefined, pictured: boolean | undefined) {
    const [src, setSrc] = useState<{ id: string; url: string | null }>();
    useEffect(() => {
        if (!id || !pictured) return;
        let live = true;
        void load(id).then((url) => { if (live) setSrc({ id, url }); });
        return () => { live = false; };
    }, [id, pictured]);
    return id && pictured && src?.id === id ? src.url : null;
}
