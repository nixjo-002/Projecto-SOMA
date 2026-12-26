"use client";

import { fitWithin } from '@/lib/memberReceipts';

// Imagen para la biblioteca de la tienda: el backend acepta JPEG o PNG en base64 de hasta 900 000
// caracteres y saca de ahí la foto, la miniatura y, si tiene transparencia, el logo.
// Los logos (y cualquier PNG con transparencia) se mandan como PNG para no perder el fondo;
// lo demás como JPEG, bajando la calidad hasta que entre, como hace la app (pickImage.ts).
const MAX_BASE64 = 900_000;

function read(file: File) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.readAsDataURL(file);
    });
}

export async function catalogImageBase64(file: File, logo: boolean): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('Elige una foto JPEG o PNG.');
    const png = file.type === 'image/png';
    // Un PNG o JPEG que ya entra se manda tal cual: conserva la transparencia y la calidad original.
    if ((png || file.type === 'image/jpeg') && file.size <= 675_000) return read(file);
    const bitmap = await createImageBitmap(file);
    const keep = logo || png;
    let side = keep ? 1200 : 1600;
    try {
        while (side >= 300) {
            const { width, height } = fitWithin(bitmap.width, bitmap.height, side);
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext('2d');
            if (!keep && context) { context.fillStyle = '#fff'; context.fillRect(0, 0, width, height); }
            context?.drawImage(bitmap, 0, 0, width, height);
            if (keep) {
                const data = canvas.toDataURL('image/png').split(',')[1] ?? '';
                if (data && data.length <= MAX_BASE64) return data;
            } else {
                for (const quality of [0.85, 0.7, 0.55, 0.4]) {
                    const data = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
                    if (data && data.length <= MAX_BASE64) return data;
                }
            }
            side = Math.round(side * 0.75);
        }
    } finally {
        bitmap.close();
    }
    throw new Error('La imagen es demasiado grande. Elige una más liviana.');
}
