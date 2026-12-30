import { useEffect, useRef, useState } from "react";
import { View, Text, Image, ScrollView, useWindowDimensions, type TextStyle } from "react-native";
import Tap from "../components/Tap";
import { display } from "../brand";
import { Segmented, Sheet, PrimaryButton, GhostButton, Note, TextBox } from "../member/finance/kit";
import { s, Row, Divider } from "../member/ui";
import { money } from "./model";
import { previewShop } from "./draftShop";
import type { PreviewProps } from "./CatalogPreview";
import { Ionicons } from "@expo/vector-icons";
import { design, searchTerm, type Shop, type Item } from "./storefront/design";
import { catalogCards, variantLabel } from "./storefront/catalogVariants";
import { priceOffer } from "./storefront/catalogOffer";
import { previewFocus, type Snapshot } from "./storefront/previewFocus";
import { usePictures } from "./storefront/usePictures";

export function CatalogPreview(input: PreviewProps) {
  let shop: Shop;
  try {
    shop = previewShop(input);
  } catch (e) {
    return <Note>{e instanceof Error ? e.message : "Revisa los datos del borrador."}</Note>;
  }
  return <Store input={input} shop={shop} />;
}
function Store({ input, shop }: { input: PreviewProps; shop: Shop }) {
  const { height } = useWindowDimensions();
  const { device, editing, live, focus, logo } = input;
  const desktop = device === "desktop";
  const { uri, error, reload } = usePictures(input, shop);
  const [width, resize] = useState(340);
  const [category, pick] = useState("");
  const [search, find] = useState("");
  const [cart, update] = useState<Record<string, number>>({});
  const [selected, open] = useState("");
  const [basket, show] = useState(false);
  const [code, enter] = useState("");
  const [zoom, magnify] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const anchors = useRef(new Map<string, View>());
  const previous = useRef<Snapshot | undefined>(undefined);
  const anchor = (name: string, node: View | null) => {
    if (node) anchors.current.set(name, node);
    else anchors.current.delete(name);
  };
  function jump(name: string) {
    const container = content.current;
    if (name === "top" || ((name === "cover" || name === "action") && !anchors.current.has(name)))
      scroll.current?.scrollTo({ y: 0, animated: false });
    else if (container)
      anchors.current.get(name)?.measureLayout(
        container,
        (_, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 5), animated: false }),
        () => {},
      );
  }
  useEffect(() => {
    const next = { shop, desktop, live, focus, editing };
    const target = previewFocus(next, previous.current);
    previous.current = next;
    if (target) requestAnimationFrame(() => jump(target));
  });
  const p = shop.profile;
  const {
    bg,
    ink,
    accent,
    bakery,
    compact,
    title,
    paper,
    wash,
    serif,
    radius,
    list,
    columns,
    cover,
    sidePhoto,
    photoRatio,
  } = design(shop, desktop);
  const linen = shop.theme === "lino";
  const dark = shop.theme === "ebano";
  const splitHeading = linen && compact && desktop;
  const full = desktop && zoom && !live ? Math.max(width, 850) : width;
  const scale = Math.min(1.15, full / (desktop ? 1280 : live ? 480 : 390));
  const u = (size: number) => Math.round(size * scale * 10) / 10;
  const h = (size: number): TextStyle => ({
    fontFamily: serif ? "serif" : display,
    fontWeight: serif ? "bold" : undefined,
    color: ink,
    fontSize: u(size),
    lineHeight: u(size * 1.14),
    letterSpacing: -u(size * 0.03),
  });
  const copy: TextStyle = { color: ink, fontSize: u(desktop ? 17 : 14), lineHeight: u(desktop ? 24 : 20) };
  const button = {
    paddingHorizontal: u(14),
    paddingVertical: u(10),
    borderRadius: u(radius || 3),
    backgroundColor: accent,
    alignSelf: "flex-start" as const,
  };
  const label: TextStyle = { color: "#fff", fontWeight: "700", fontSize: u(desktop ? 17 : 14) };
  const coupon = !!code.trim() && code.trim().toUpperCase() === pCoupon(input);
  const items = priceOffer(shop.items, shop.offer, cart, coupon);
  const nameOf = (item: Item) => variantLabel(item);
  const imageOf = (item?: Item) => (item?.pictured ? uri(item.image || item.id) : undefined);
  const hero = items.find((i) => i.pictured);
  const main = cover ? uri(cover) : imageOf(hero);
  const groups = [...new Set(items.map((i) => i.category).filter(Boolean))];
  const infer = bakery && !editing;
  const allCards = catalogCards(items, "", infer);
  const searchable = !live && !editing && (bakery ? allCards : items).length > 6;
  const term = searchable ? searchTerm(search) : "";
  const cards = (
    category && groups.includes(category) && !live && !editing
      ? catalogCards(items, category, infer)
      : allCards
  ).filter(
    (c) =>
      !term ||
      c.options.some((i) => searchTerm([nameOf(i), i.description, i.category].join(" ")).includes(term)),
  );
  const chosen = items.find((i) => i.id === selected);
  const addition =
    chosen &&
    priceOffer(shop.items, shop.offer, { ...cart, [chosen.id]: (cart[chosen.id] ?? 0) + 1 }, coupon).find(
      (i) => i.id === chosen.id,
    );
  const gallery = chosen ? [imageOf(chosen), ...(chosen.gallery ?? []).map(uri)].filter(Boolean) : [];
  const family = cards.find((c) => c.options.some((i) => i.id === selected));
  const lines = items.filter((i) => cart[i.id] > 0);
  const total = lines.reduce((n, i) => n + i.price * cart[i.id], 0);
  function change(id: string, delta: number) {
    update((prev) => ({ ...prev, [id]: Math.max(0, Math.min(10000, (prev[id] || 0) + delta)) }));
  }
  function product(id: string) {
    if (live) return;
    if (editing) input.edit({ target: "product", id });
    else open(id);
  }
  function picture(url: string | undefined, w: number, ratio: number, title: string, arch = false) {
    const curve = arch && shop.theme === "ebano" ? w / 2 : u(radius);
    return (
      <View
        style={{
          width: w,
          height: w / ratio,
          borderRadius: u(radius),
          borderTopLeftRadius: curve,
          borderTopRightRadius: curve,
          overflow: "hidden",
          backgroundColor: bakery && arch && url ? bg : wash,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {url ? (
          <Image source={{ uri: url }} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
        ) : (
          <Text numberOfLines={1} style={h(Math.min(80, w / scale / 3))}>
            {title.slice(0, 1)}
          </Text>
        )}
      </View>
    );
  }
  const pad = u(desktop ? 64 : 16),
    gap = u(desktop ? 20 : 12),
    inner = full - 2 * pad;
  const cardWidth = (inner - gap * (columns - 1)) / columns - 0.5;
  const photoWidth = sidePhoto ? cardWidth * sidePhoto : list ? u(desktop ? 108 : 92) : cardWidth;
  const info = [
    p.location,
    p.hours,
    p.whatsapp && "WhatsApp · " + p.whatsapp,
    p.instagram && "@" + p.instagram,
    p.story,
  ].filter(Boolean);
  const details = info.length ? (
    <View
      ref={(node) => anchor("info", node)}
      collapsable={false}
      style={{ gap: u(5), borderTopWidth: 1, borderColor: ink + "30", paddingVertical: gap }}
    >
      {info.map((t, i) => (
        <Text key={i} style={copy}>
          {t}
        </Text>
      ))}
    </View>
  ) : null;
  const wide = !!logo && p.logoStyle === "wide";
  const units = lines.reduce((sum, item) => sum + cart[item.id], 0);
  const framed = compact && shop.theme === "miel";
  const action = !compact || !!info.length || !!p.sections?.length;
  const rule = ink + "30";
  const outline = dark ? "#ba9358" : rule;
  const menuAction = dark
    ? { backgroundColor: "transparent", borderColor: outline, borderWidth: 1, borderRadius: 0 }
    : linen
      ? { backgroundColor: "transparent", borderTopWidth: 1, borderColor: rule, borderRadius: 0 }
      : {};
  const menuLabel = dark ? "#ffe4b8" : linen ? accent : "#fff";
  const mast = !wide ? (bakery ? p.tagline || "Pedidos por encargo" : shop.name) : "";
  const tagline = bakery
    ? wide && p.tagline
    : p.tagline || (shop.theme === "estudio" ? "Proyectos por encargo" : "Pedidos por encargo");
  const dimension = input.previewHeight ?? Math.max(310, height - 385);
  const cartButton = !!lines.length && !editing && !live;
  return (
    <View style={{ gap: 7 }}>
      {!live && (
        <Segmented
          value={device}
          options={[
            { value: "mobile", label: "Móvil" },
            { value: "desktop", label: "Computadora" },
          ]}
          onChange={input.setDevice}
        />
      )}
      <View
        onLayout={(e) => resize(e.nativeEvent.layout.width)}
        style={{ height: dimension, overflow: "hidden", borderRadius: 16, backgroundColor: bg }}
      >
        <ScrollView horizontal nestedScrollEnabled scrollEnabled={full > width} style={{ flex: 1 }}>
          <ScrollView
            ref={scroll}
            nestedScrollEnabled
            style={{ width: full, height: "100%" }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              ref={content}
              collapsable={false}
              style={{ width: full, gap: gap * 1.3, paddingBottom: gap }}
            >
              {!!p.announcement && (
                <Text style={[label, { padding: gap, textAlign: "center", backgroundColor: accent }]}>
                  {p.announcement}
                </Text>
              )}
              {!!shop.offer && (
                <Text
                  style={[
                    copy,
                    { backgroundColor: wash, textAlign: "center", padding: gap, fontWeight: "700" },
                  ]}
                >
                  {shop.offer.percent}%{" "}
                  {shop.offer.kind === "combo"
                    ? "en combo"
                    : shop.offer.kind === "coupon"
                      ? "con cupón"
                      : "de descuento"}{" "}
                  · Hasta {shop.offer.end.split("-").reverse().join("/")}
                </Text>
              )}
              <View style={{ paddingHorizontal: pad, gap: gap * 1.5 }}>
                <View
                  ref={(node) => anchor("mast", node)}
                  collapsable={false}
                  style={{ flexDirection: "row", alignItems: "center", gap, paddingTop: gap }}
                >
                  <Tap
                    accessibilityRole="button"
                    onPress={() => editing && input.edit({ target: "logo" })}
                    disabled={!editing}
                    style={{
                      width: u(wide ? 138 : bakery ? 32 : 54),
                      height: u(bakery && !wide ? 32 : 54),
                      borderRadius: u(wide ? 5 : 27),
                      backgroundColor: !logo
                        ? accent
                        : p.logoBackground === "dark"
                          ? "#201f20"
                          : p.logoBackground === "light"
                            ? "white"
                            : "transparent",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                    }}
                  >
                    {logo ? (
                      <Image
                        source={{ uri: logo }}
                        resizeMode="contain"
                        style={{ width: "100%", height: "100%" }}
                      />
                    ) : (
                      <Text style={[h(bakery ? 19 : 28), { color: "white" }]}>{shop.name.slice(0, 1)}</Text>
                    )}
                  </Tap>
                  <Text numberOfLines={2} style={[copy, { flex: 1, fontWeight: "700", fontSize: u(13) }]}>
                    {mast}
                  </Text>
                  {!live && !editing && (
                    <Tap
                      accessibilityRole="button"
                      accessibilityLabel={"Carrito · " + units}
                      disabled={!units}
                      onPress={() => show(true)}
                      style={{
                        borderWidth: 1,
                        borderColor: rule,
                        borderRadius: u(25),
                        padding: u(10),
                        flexDirection: "row",
                        alignItems: "center",
                        gap: u(5),
                      }}
                    >
                      <Ionicons name="bag-outline" size={u(19)} color={ink} />
                      <Text style={copy}>{units}</Text>
                    </Tap>
                  )}
                </View>
                <View
                  style={{
                    flexDirection: desktop && !compact ? "row" : "column",
                    alignItems: "center",
                    gap,
                    backgroundColor: framed
                      ? "#fae9cd"
                      : shop.theme === "tinta"
                        ? "#ffaace"
                        : shop.theme === "costa"
                          ? wash
                          : bg,
                    ...((linen || dark) && {
                      borderTopWidth: 1,
                      borderBottomWidth: 1,
                      borderColor: dark ? "#bb965c80" : ink,
                    }),
                    ...(framed && {
                      borderRadius: u(radius),
                      borderWidth: 1,
                      borderColor: rule,
                      padding: u(5),
                    }),
                  }}
                >
                  <View
                    ref={(node) => anchor("copy", node)}
                    collapsable={false}
                    style={{
                      width: compact ? "100%" : desktop ? (inner - gap) * 0.51 : inner,
                      gap,
                      ...(compact && { alignItems: "center", padding: u(desktop ? 30 : 15) }),
                      ...((linen || dark) && {
                        borderTopWidth: 1,
                        borderBottomWidth: 1,
                        borderColor: dark ? "#bb965c80" : ink,
                      }),
                      ...(framed && { borderRadius: u(radius - 5), borderColor: rule, borderWidth: 1 }),
                    }}
                  >
                    <Tap
                      disabled={!editing}
                      onPress={() => input.edit({ target: "text" })}
                      style={{
                        gap,
                        width: "100%",
                        ...(splitHeading && { flexDirection: "row", alignItems: "center", flexWrap: "wrap" }),
                      }}
                    >
                      {!!tagline && (
                        <Text style={[copy, { fontWeight: "700", letterSpacing: u(1.3), width: "100%" }]}>
                          {tagline.toUpperCase()}
                        </Text>
                      )}
                      <Text
                        style={[
                          h(
                            dark
                              ? desktop
                                ? 72
                                : compact
                                  ? 30
                                  : 40
                              : linen
                                ? desktop
                                  ? 96
                                  : 48
                                : desktop
                                  ? compact
                                    ? 80
                                    : 66
                                  : 43,
                          ),
                          linen && serif && { fontWeight: "normal", fontStyle: "italic" },
                          dark && {
                            color: "#ffe4b8",
                            fontWeight: "normal",
                            textTransform: "uppercase",
                            letterSpacing: u(1),
                          },
                          compact && { textAlign: "center" },
                          splitHeading && { textAlign: "left", flex: 1.3 },
                          framed && { color: accent, fontStyle: serif ? "italic" : "normal" },
                        ]}
                      >
                        {shop.name}
                      </Text>
                      <Text
                        style={[
                          copy,
                          compact && { textAlign: "center" },
                          splitHeading && { textAlign: "left", flex: 1 },
                        ]}
                      >
                        {shop.intro || "Elige tus favoritos y solicita una fecha de entrega."}
                      </Text>
                    </Tap>
                    {action && (
                      <View ref={(node) => anchor("action", node)} collapsable={false}>
                        <Tap
                          onPress={() => jump("catalogo")}
                          style={[
                            button,
                            dark && menuAction,
                            linen && {
                              backgroundColor: "transparent",
                              borderBottomWidth: 1,
                              borderColor: ink,
                            },
                          ]}
                        >
                          <Text style={[label, { color: menuLabel }]}>
                            Ver{" "}
                            {shop.theme === "brasa"
                              ? "la carta"
                              : shop.theme === "estudio"
                                ? "servicios"
                                : "catálogo"}{" "}
                            ↓
                          </Text>
                        </Tap>
                      </View>
                    )}
                  </View>
                  {(!compact || editing) && (
                    <View ref={(node) => anchor("cover", node)} collapsable={false}>
                      <Tap disabled={!editing} onPress={() => input.edit({ target: "cover", device })}>
                        {compact ? (
                          <Text style={[copy, { padding: u(10), fontWeight: "700" }]}>+ Añadir portada</Text>
                        ) : (
                          picture(
                            main,
                            desktop ? (inner - gap) * 0.49 : inner,
                            desktop ? 1.25 : 1.64,
                            shop.name,
                            true,
                          )
                        )}
                      </Tap>
                    </View>
                  )}
                </View>
                {p.infoPosition === "top" && details}
                {p.sections?.map((block, i) => (
                  <View
                    key={i}
                    collapsable={false}
                    ref={(node) => anchor("section-" + i, node)}
                    style={{ gap }}
                  >
                    {!!block.title && <Text style={h(24)}>{block.title}</Text>}
                    {!!block.text && <Text style={copy}>{block.text}</Text>}
                    <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ gap }}>
                      {block.refs.map((id) => {
                        const item =
                          block.kind === "featured" ? items.find((row) => row.id === id) : undefined;
                        const w =
                          block.kind === "banner"
                            ? inner
                            : block.kind === "carousel"
                              ? inner * 0.88
                              : (inner - gap * 2) / 3;
                        return (
                          <Tap
                            key={id}
                            disabled={!item}
                            onPress={() => product(id)}
                            style={{ width: w, gap: u(4) }}
                          >
                            {picture(
                              item ? imageOf(item) : uri(id),
                              w,
                              w > inner / 2 ? 2 : 1,
                              item?.name || shop.name,
                            )}
                            {item && (
                              <Text style={copy}>
                                {item.name} · {money(item.price)}
                              </Text>
                            )}
                          </Tap>
                        );
                      })}
                    </ScrollView>
                  </View>
                ))}
                <View ref={(node) => anchor("catalogo", node)} collapsable={false} style={{ gap }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap }}>
                    <Text style={h(desktop ? 36 : 26)}>{title}</Text>
                    <View style={{ height: 1, backgroundColor: rule, flex: 1 }} />
                    <Text style={[copy, { fontSize: u(11), fontWeight: "bold" }]}>
                      {bakery ? "PRECIOS EN USD" : "USD · " + cards.length}
                    </Text>
                  </View>
                  {searchable && (
                    <TextBox
                      value={search}
                      onChangeText={find}
                      placeholder="Buscar productos"
                      style={{ color: ink }}
                    />
                  )}
                  {!!groups.length && !editing && !live && (
                    <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ gap }}>
                      {["", ...groups].map((key) => (
                        <Tap
                          key={key}
                          onPress={() => pick(key)}
                          style={[button, { backgroundColor: key === category ? accent : wash }]}
                        >
                          <Text style={[label, key !== category && { color: ink }]}>{key || "Todos"}</Text>
                        </Tap>
                      ))}
                    </ScrollView>
                  )}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
                    {cards.map((c) => {
                      const item = c.product;
                      const plain = bakery && !item.pictured && !editing;
                      const beside = !!sidePhoto && item.pictured;
                      const inline = plain && desktop;
                      const photo = item.pictured && (
                        <MenuPhoto
                          url={imageOf(item)}
                          width={photoWidth}
                          ratio={photoRatio}
                          dark={dark}
                          bakery={bakery}
                          radius={u(radius)}
                          fallback={wash}
                        />
                      );
                      const options = c.labels.join(" · ");
                      const description = c.grouped
                        ? bakery && options.length <= 36
                          ? options
                          : c.options.length + " opciones"
                        : item.description;
                      return (
                        <View
                          key={item.id}
                          ref={(node) => anchor("item-" + item.id, node)}
                          collapsable={false}
                          style={{
                            width: plain ? inner : cardWidth,
                            flexDirection: beside || inline ? "row" : "column",
                            ...((beside || inline) && { gap, alignItems: "center" }),
                            ...(plain && { borderTopWidth: 1, borderColor: rule, paddingTop: gap }),
                            backgroundColor: bakery ? bg : paper,
                            borderRadius: bakery ? 0 : u(radius),
                            overflow: "hidden",
                          }}
                        >
                          {beside && (
                            <Tap onPress={() => product(item.id)} accessibilityLabel={c.title}>
                              {photo}
                            </Tap>
                          )}
                          <View
                            style={
                              beside || inline
                                ? {
                                    flex: 1,
                                    flexDirection: inline ? "row" : "column",
                                    alignItems: inline ? "center" : "stretch",
                                  }
                                : { flexGrow: 1 }
                            }
                          >
                            <Tap
                              onPress={() => product(item.id)}
                              style={{
                                flexGrow: 1,
                                flexShrink: 1,
                                flexDirection: list && !beside ? "row" : "column",
                                alignItems: list && !beside ? "center" : "stretch",
                              }}
                            >
                              {!beside && photo}
                              <View
                                style={{
                                  padding: bakery && (!list || beside || plain) ? 0 : gap,
                                  paddingTop: beside || plain ? 0 : gap,
                                  gap: u(6),
                                  flexShrink: 1,
                                }}
                              >
                                {!!item.category && <Text style={copy}>{item.category}</Text>}
                                <Text style={h(desktop ? 24 : 18)}>{c.title}</Text>
                                {!!description && (
                                  <Text style={copy} numberOfLines={3}>
                                    {description}
                                  </Text>
                                )}
                                {!c.grouped && item.price < item.listPrice && (
                                  <Text style={[copy, { textDecorationLine: "line-through" }]}>
                                    {money(item.listPrice)}
                                  </Text>
                                )}
                                <Text style={[copy, { fontWeight: "bold" }]}>
                                  {c.grouped && (
                                    <Text
                                      style={{
                                        fontWeight: "400",
                                        fontSize: u(13),
                                        color: dark ? "#e1bb7e" : ink,
                                      }}
                                    >
                                      Desde{" "}
                                    </Text>
                                  )}
                                  {money(c.minimum)}
                                </Text>
                              </View>
                            </Tap>
                            {!live && (
                              <Tap
                                accessibilityRole="button"
                                disabled={!editing && !c.grouped && cart[item.id] >= 10000}
                                onPress={() => (editing || c.grouped ? product(item.id) : change(item.id, 1))}
                                style={[
                                  button,
                                  {
                                    marginTop: gap,
                                    marginHorizontal: bakery ? 0 : gap,
                                    marginBottom: gap,
                                    alignSelf: inline ? "center" : "stretch",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    minHeight: u(46),
                                    paddingHorizontal: u(6),
                                    borderRadius: u(bakery ? 26 : radius),
                                    ...menuAction,
                                    ...(inline && { minWidth: u(160) }),
                                  },
                                ]}
                              >
                                <Text style={[label, { color: menuLabel, textAlign: "center" }]}>
                                  {editing
                                    ? "Editar ficha"
                                    : c.grouped
                                      ? "Elegir opción ›"
                                      : cart[item.id]
                                        ? "En carrito · " + cart[item.id] + " +"
                                        : "Agregar  +"}
                                </Text>
                              </Tap>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                  {!cards.length && (
                    <Text style={copy}>
                      {items.length ? "Sin resultados" : "Elige productos para ver sus fichas aquí."}
                    </Text>
                  )}
                </View>
                {p.infoPosition !== "top" && details}
              </View>
            </View>
          </ScrollView>
        </ScrollView>
        {cartButton && (
          <Tap
            accessibilityRole="button"
            onPress={() => show(true)}
            style={{
              margin: 8,
              padding: 12,
              backgroundColor: accent,
              borderRadius: 16,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", textAlign: "center" }}>
              Ver carrito · {units} {units === 1 ? "ud." : "uds."} · {money(total)}
            </Text>
          </Tap>
        )}
      </View>
      {!!error && <GhostButton label="Reintentar cargar imágenes" onPress={reload} />}
      {!live && (
        <Row style={{ gap: 6 }}>
          <Text style={[s.small, { flex: 1 }]}>
            {editing
              ? "Toca el logo, texto, portada o producto para editar."
              : "Borrador privado · El carrito no envía pedidos."}
          </Text>
          {desktop && <GhostButton label={zoom ? "Reducir" : "Ampliar"} onPress={() => magnify(!zoom)} />}
        </Row>
      )}
      {chosen && (
        <Sheet
          visible
          fullHeight
          title={family?.title || chosen.name}
          onClose={() => open("")}
          footer={
            <PrimaryButton
              disabled={cart[chosen.id] >= 10000}
              label={"Agregar · " + money(addition?.price ?? chosen.price)}
              onPress={() => {
                change(chosen.id, 1);
                open("");
              }}
            />
          }
        >
          {family?.grouped &&
            family.options.map((item, i) => (
              <Tap
                key={item.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: item.id === selected }}
                onPress={() => open(item.id)}
                style={{
                  padding: 14,
                  borderRadius: 12,
                  backgroundColor: item.id === selected ? wash : paper,
                  borderWidth: 1,
                  borderColor: item.id === selected ? outline : "transparent",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <Ionicons
                  color={ink}
                  name={item.id === selected ? "radio-button-on" : "radio-button-off"}
                  size={20}
                />
                <Text style={[s.label, { color: ink, flex: 1 }]}>
                  {family.labels[i]} · {money(item.price)}
                </Text>
              </Tap>
            ))}
          {gallery.length > 0 && (
            <ScrollView key={chosen.id} horizontal nestedScrollEnabled contentContainerStyle={{ gap: 12 }}>
              {gallery.map((url, i) => (
                <View key={i}>{picture(url, Math.min(width, 320), 1, chosen.name)}</View>
              ))}
            </ScrollView>
          )}
          {!!chosen.description && <Text style={s.text}>{chosen.description}</Text>}
        </Sheet>
      )}
      {basket && (
        <Sheet visible fullHeight title="Carrito de prueba" onClose={() => show(false)}>
          <Note>Esta prueba no crea pedidos ni reserva productos.</Note>
          {lines.map((item) => (
            <View key={item.id}>
              <Text style={s.label}>{nameOf(item)}</Text>
              <Row style={{ alignItems: "center" }}>
                <GhostButton label="−" onPress={() => change(item.id, -1)} />
                <Text style={s.label}>{cart[item.id]}</Text>
                <GhostButton label="+" onPress={() => change(item.id, 1)} />
                <Text style={s.label}>{money(item.price * cart[item.id])}</Text>
              </Row>
              <Divider />
            </View>
          ))}
          {shop.offer?.kind === "coupon" && (
            <>
              <TextBox value={code} onChangeText={enter} placeholder="Cupón" autoCapitalize="characters" />
              {!!code && <Text style={s.small}>{coupon ? "Cupón válido" : "Revisa el código"}</Text>}
            </>
          )}
          <Text style={s.title}>Total · {money(total)}</Text>
          <PrimaryButton label="Seguir viendo" onPress={() => show(false)} />
        </Sheet>
      )}
    </View>
  );
}
function pCoupon(input: PreviewProps) {
  return input.draft.profile.campaign?.code.toUpperCase();
}

// La tienda pública conserva la imagen completa cuando solo hay una miniatura.
function MenuPhoto({
  url,
  width,
  ratio,
  dark,
  bakery,
  radius,
  fallback,
}: {
  url?: string;
  width: number;
  ratio: number;
  dark: boolean;
  bakery: boolean;
  radius: number;
  fallback: string;
}) {
  const [thumbnail, setThumbnail] = useState<string>();
  const small = !!url && bakery && thumbnail === url;
  const height = width / (small && dark && ratio > 1 ? 1.4 : ratio);
  const arch = dark ? height * 0.32 : radius;
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius,
        borderTopLeftRadius: arch,
        borderTopRightRadius: arch,
        overflow: "hidden",
        backgroundColor: small ? "#fff8ed" : url && bakery ? "transparent" : fallback,
      }}
    >
      {url && (
        <Image
          source={{ uri: url }}
          style={{ width: "100%", height: "100%" }}
          resizeMode={small ? "contain" : "cover"}
          onLoad={(e) => {
            if (bakery) setThumbnail(e.nativeEvent.source.width <= 240 ? url : undefined);
          }}
        />
      )}
    </View>
  );
}
