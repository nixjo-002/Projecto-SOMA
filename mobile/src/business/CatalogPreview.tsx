import type { Session } from "../api";
import type { PreviewInput, DraftTarget } from "./draftShop";
export type PreviewProps = PreviewInput & {
  editing: boolean;
  edit: (target: DraftTarget) => void;
  expanded?: boolean;
  session: Session;
  images: Record<string, string>;
};
export function CatalogPreview(_props: PreviewProps) {
  return null;
}
