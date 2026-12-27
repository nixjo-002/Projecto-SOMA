import type { Session } from "../api";
import type { PreviewInput } from "./draftShop";
export type PreviewProps = PreviewInput & { expanded?: boolean; session: Session; images: Record<string, string> };
export function CatalogPreview(_props: PreviewProps) {
  return null;
}
