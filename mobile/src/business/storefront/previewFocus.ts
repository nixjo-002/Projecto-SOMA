import type { previewShop } from "../draftShop";
type Shop = ReturnType<typeof previewShop>;

export type Snapshot = {
  shop: Shop;
  desktop: boolean;
  focus: string;
  editing?: boolean;
  live?: "design" | "brand" | "sections" | "campaign" | "product" | "cover" | "logo" | "text";
  logoRevision?: number;
  analyzeLogo?: boolean;
  analyzePhotos?: boolean;
};

// Only move a live preview when a visible element changes. Keep manual scrolling otherwise.
export function previewFocus(next: Snapshot, previous?: Snapshot): string | undefined {
  const { live, shop, desktop, focus } = next;
  const opening = !previous || previous.live !== live || previous.desktop !== desktop || previous.focus !== focus;
  if (!live) return opening ? (focus ? "item-" + focus : "top") : undefined;
  if (focus) {
    const current = shop.items.find((item) => item.id === focus);
    const prior = previous?.shop.items.find((item) => item.id === focus);
    if (opening || JSON.stringify(current) !== JSON.stringify(prior)) return "item-" + focus;
    return;
  }
  if (live === "campaign") return "top";
  if (live === "sections") {
    const blocks = shop.profile?.sections ?? [];
    const index = blocks.findIndex(
      (block, i) => JSON.stringify(block) !== JSON.stringify(previous?.shop.profile?.sections?.[i]),
    );
    if (index < 0 && !opening && blocks.length === previous?.shop.profile?.sections?.length) return;
    return "section-" + (index < 0 ? Math.max(0, blocks.length - 1) : index);
  }
  if (opening) return live === "cover" ? "cover" : live === "text" ? "copy" : "top";
  const old = previous.shop;
  const before = old.profile ?? {};
  const after = shop.profile ?? {};
  if (old.theme !== shop.theme || before.announcement !== after.announcement) return "top";
  if (
    old.logo !== shop.logo ||
    previous.logoRevision !== next.logoRevision ||
    before.logoStyle !== after.logoStyle ||
    before.logoBackground !== after.logoBackground
  )
    return "mast";
  if (shop.items[0]?.id !== old.items[0]?.id) return "cover";
  if (before.mobileCover !== after.mobileCover || before.cover !== after.cover) return "cover";
  const layout = desktop ? "desktop" : "mobile";
  if (before[layout] !== after[layout]) return "catalogo";
  if (
    before.infoPosition !== after.infoPosition ||
    before.location !== after.location ||
    before.hours !== after.hours ||
    before.instagram !== after.instagram ||
    before.whatsapp !== after.whatsapp ||
    before.story !== after.story
  )
    return "info";
  if (old.accent !== shop.accent) return "action";
  if (
    old.name !== shop.name ||
    old.intro !== shop.intro ||
    before.titleFont !== after.titleFont ||
    before.tagline !== after.tagline
  )
    return "copy";
}
