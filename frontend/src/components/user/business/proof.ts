"use client";

import { fitWithin } from '@/lib/memberReceipts';

// Comprobante de un cobro de venta: el backend acepta JPEG o PNG en base64 de hasta 900 000
// caracteres y lo deja en 1600 px. Aquí se redibuja como JPEG de ese tamaño y se baja la calidad
// hasta que entre (la app hace lo mismo con calidad 0.55 al elegir la foto).
const MAX_BASE64 = 900_000;

export async function proofBase64(file: File, notImage = 'Elige una foto o captura del comprobante.'): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error(notImage);
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height, 1600);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    for (const quality of [0.8, 0.65, 0.5, 0.35]) {
        const data = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
        if (data && data.length <= MAX_BASE64) return data;
    }
    throw new Error('La imagen es demasiado grande. Prueba con una captura de pantalla.');
}
