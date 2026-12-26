"use client";

import { useEffect, useState } from 'react';
import { itemPhoto } from './businessApi';

// Foto de una versión de receta o de producto: cada versión guarda la suya y no cambia, así que se
// pide una vez por id y queda en memoria mientras la página esté abierta.
const photos = new Map<string, Promise<string | null>>();

function load(kind: 'recipes' | 'products', id: string) {
    let found = photos.get(id);
    if (!found) {
        found = itemPhoto(kind, id).then((r) => `data:image/jpeg;base64,${r.photo}`, () => {
            photos.delete(id);
            return null;
        });
        photos.set(id, found);
    }
    return found;
}

export function useItemPhoto(kind: 'recipes' | 'products', id: string | undefined, pictured: boolean | undefined) {
    const [src, setSrc] = useState<{ id: string; url: string | null }>();
    useEffect(() => {
        if (!id || !pictured) return;
        let live = true;
        void load(kind, id).then((url) => { if (live) setSrc({ id, url }); });
        return () => { live = false; };
    }, [kind, id, pictured]);
    return id && pictured && src?.id === id ? src.url : null;
}

export const useRecipePhoto = (id: string | undefined, pictured: boolean | undefined) => useItemPhoto('recipes', id, pictured);
