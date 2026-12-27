"use client";
import { useEffect, useState } from "react";
import Store, { type Shop } from "../[code]/Store";

type Snapshot = { shop: Shop; desktop: boolean; focus: string; editing?: boolean };
type Message = Snapshot | { id: string; uri: string };
type BridgeWindow = Window & {
  ReactNativeWebView?: { postMessage: (data: string) => void };
  somaDraft?: (message: Message) => void;
};

export default function Draft() {
  const [snapshot, update] = useState<Snapshot>();
  const [images, setImages] = useState<Record<string, string>>({});
  useEffect(() => {
    const host = window as BridgeWindow;
    host.somaDraft = (message) => {
      if ("shop" in message) update(message);
      else setImages((old) => ({ ...old, [message.id]: message.uri }));
    };
    host.ReactNativeWebView?.postMessage("draft-ready");
    return () => {
      delete host.somaDraft;
    };
  }, []);
  const desktop = snapshot?.desktop;
  const focus = snapshot?.focus;
  useEffect(() => {
    if (desktop === undefined) return;
    const meta = document.querySelector('meta[name="viewport"]');
    meta?.setAttribute(
      "content",
      desktop ? "width=1280, user-scalable=yes" : "width=device-width, initial-scale=1",
    );
    const frame = requestAnimationFrame(() => {
      if (focus) document.getElementById("item-" + focus)?.scrollIntoView({ block: "center" });
      else window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [desktop, focus]);
  if (!snapshot) return <p style={{ padding: 20 }}>Abre la vista previa desde Mi página en SOMA.</p>;
  const { shop } = snapshot;
  // Keep filters and the sample cart while editing text, reset when their targets change.
  const key = JSON.stringify(shop.items.map((item) => [item.id, item.category]));
  const { cover, mobileCover } = shop.profile ?? {};
  const ready = {
    ...shop,
    logo: shop.logo ? (images.logo ?? "") : "",
    profile: {
      ...shop.profile,
      cover: cover && images[cover] ? cover : undefined,
      mobileCover: mobileCover && images[mobileCover] ? mobileCover : undefined,
    },
    items: shop.items.map((item) => ({
      ...item,
      pictured: item.pictured && !!images[item.image ?? item.id],
    })),
  };
  return (
    <Store
      key={key}
      shop={ready}
      code=""
      preview
      draftImages={images}
      edit={
        snapshot.editing
          ? (target, id) => {
              (window as BridgeWindow).ReactNativeWebView?.postMessage(JSON.stringify({ target, id }));
            }
          : undefined
      }
    />
  );
}
