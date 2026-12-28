import type { Session } from "../api";
import type { PreviewInput, DraftTarget } from "./draftShop";
export type PreviewDevice = "mobile" | "desktop";
export type LiveArea = "design" | "brand" | "product" | "cover" | "logo" | "text" | "campaign" | "sections";
export type PreviewProps = PreviewInput & {
  editing: boolean;
  onScore?: (id: string, score: number) => void;
  onPalette?: (palette: import("./draftShop").LogoPalette) => void;
  edit: (target: DraftTarget) => void;
  device: PreviewDevice;
  setDevice: (device: PreviewDevice) => void;
  live?: LiveArea;
  previewHeight?: number;
  session: Session;
  images: Record<string, string>;
};
export function CatalogPreview(_props: PreviewProps) {
  return null;
}
