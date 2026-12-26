/** Ajusta la vista previa a la hoja y permite recorrer el original ampliado. */
export function receiptSize(width: number, aspect: number, zoom: boolean) {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const fitted = Math.min(width, 260 * ratio);
  const imageWidth = zoom ? Math.max(width, fitted * 2) : fitted;
  return { width: imageWidth, height: imageWidth / ratio };
}
