"use client";
import { coverScore } from "./coverScore";
import { logoPalette } from "./logoPalette";
import { useEffect, useState, useRef } from "react";
import Store from "../[code]/Store";

import { previewFocus, type Snapshot } from "./previewFocus";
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
  const analyze = snapshot?.analyzeLogo;
  const revision = snapshot?.logoRevision;
  useEffect(() => {
    if (!analyze || !images.logo || !/^data:image\/(webp|png|jpeg);base64,/.test(images.logo)) return;
    const logo = new Image();
    logo.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 48;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(logo, 0, 0, 48, 48);
      const palette = logoPalette(ctx.getImageData(0, 0, 48, 48).data);
      (window as BridgeWindow).ReactNativeWebView?.postMessage(
        JSON.stringify({ kind: "palette", revision, ...palette }),
      );
    };
    logo.src = images.logo;
    return () => {
      logo.onload = null;
    };
  }, [analyze, revision, images.logo]);
  const scored = useRef(new Set<string>());
  useEffect(() => {
    if (!snapshot?.analyzePhotos) return;
    for (const item of snapshot.shop.items) {
      const id = item.image ?? item.id;
      const uri = images[id];
      if (!item.pictured || scored.current.has(id) || !uri?.startsWith("data:image/")) continue;
      scored.current.add(id);
      const photo = new Image();
      const send = (score: number) =>
        (window as BridgeWindow).ReactNativeWebView?.postMessage(
          JSON.stringify({ kind: "score", id, score }),
        );
      photo.onerror = () => send(0);
      photo.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const ctx = canvas.getContext("2d");
        if (!ctx) return send(0);
        ctx.drawImage(photo, 0, 0, 64, 64);
        send(coverScore(ctx.getImageData(0, 0, 64, 64).data, 64, photo.naturalWidth / photo.naturalHeight));
      };
      photo.src = uri;
    }
  }, [images, snapshot]);
  const live = !!snapshot?.live;
  const previous = useRef<Snapshot | undefined>(undefined);
  useEffect(() => {
    if (desktop === undefined) return;
    const meta = document.querySelector('meta[name="viewport"]');
    meta?.setAttribute(
      "content",
      desktop
        ? "width=1280, user-scalable=yes"
        : live
          ? "width=480, user-scalable=yes"
          : "width=device-width, initial-scale=1",
    );
  }, [desktop, live]);
  useEffect(() => {
    if (!snapshot) return;
    const anchor = previewFocus(snapshot, previous.current);
    const showStory = snapshot.live && snapshot.shop.profile?.story !== previous.current?.shop.profile?.story;
    const frame = requestAnimationFrame(() => {
      previous.current = snapshot;
      if (!anchor) return;
      const el =
        anchor.startsWith("item-") || anchor.startsWith("section-") || anchor === "catalogo"
          ? document.getElementById(anchor)
          : document.querySelector('[data-draft="' + anchor + '"]');
      const story = showStory && el?.querySelector("details");
      if (story) story.open = true;
      const target = snapshot.live === "product"
        ? el?.closest("article")?.querySelector('[data-draft="product-details"]') ?? el
        : el;
      if (target) target.scrollIntoView({ block: anchor === "catalogo" ? "start" : "center", behavior: "instant" });
      else window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [snapshot]);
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
