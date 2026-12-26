import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { Eyebrow, Hero, s } from "../member/ui";
import { FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { useMovementDraft } from "../updateAccess";
import { Choice } from "./Browse";
import { Editor } from "./Editor";
import { money, portions, type Product, type Quote, type Recipe, type Workshop } from "./model";
import { presentations, quoteRequest, withPackaging, type SalePlan } from "./quotePlan";
import { marginLabel } from "./simulation";

type Props = {
  recipe: Recipe;
  plan: SalePlan;
  data: Workshop;
  session: Session;
  close: () => void;
  added: (p: Product) => void;
  saved: (q: Workshop["quotes"][number], order: boolean) => void;
};

export function SimulationQuote({ recipe, plan, data, session, close, added, saved }: Props) {
  const options = useMemo(
    () => presentations(data.products, recipe.id, plan),
    [data.products, recipe.id, plan],
  );
  const compatible = options.filter((o) => !o.reason);
  const [id, select] = useState(compatible.length === 1 ? compatible[0].product.id : "");
  const product = compatible.find((o) => o.product.id === id)?.product;
  const [creating, create] = useState(false);
  useMovementDraft(!creating);
  const [busy, wait] = useState(false);
  const sending = useRef(false);
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const [adjusted, adjust] = useState<SalePlan>();
  const terms = adjusted ?? plan;
  function updatePrice(value?: SalePlan) {
    adjust(value);
    setPreview(undefined);
    fail("");
  }
  const [preview, setPreview] = useState<Quote>();
  const q = preview?.product.id === product?.id ? preview : undefined;
  const suggested = q && withPackaging(plan, q.cost, q.product.portions);
  function choose(key: string) {
    if (key !== id) {
      select(key);
      adjust(undefined);
      fail("");
      setPreview(undefined);
    }
  }
  useEffect(() => {
    if (!product || q || creating) return;
    let live = true;
    api<Quote>("business/quotes", session, { ...quoteRequest(recipe, product, terms), save: false })
      .then((value) => {
        if (live) setPreview(value);
      })
      .catch((e) => {
        if (live) fail(e instanceof Error ? e.message : "No se pudo revisar el precio.");
      });
    return () => {
      live = false;
    };
  }, [recipe, session, product, terms, q, attempt, creating]);
  async function save(order: boolean) {
    if (!product || !q || sending.current) return;
    sending.current = true;
    wait(true);
    fail("");
    try {
      const { id, created_at, ...snapshot } = await api<Quote & { id: string; created_at: string }>(
        "business/quotes",
        session,
        { ...quoteRequest(recipe, product, terms), save: true },
      );
      saved({ id, created_at, snapshot }, order);
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo guardar la cotización.");
      wait(false);
      sending.current = false;
    }
  }
  if (creating)
    return (
      <Editor
        data={data}
        session={session}
        edit={{
          kind: "product",
          recipe: recipe.id,
          perServing: {
            name: recipe.name,
            list: plan.list,
            created: (p) => {
              added(p);
              choose(p.id);
              create(false);
            },
          },
        }}
        close={() => create(false)}
        saved={() => create(false)}
      />
    );
  return (
    <Sheet
      visible
      fullHeight
      busy={busy}
      onClose={close}
      title="Revisar cotización"
      subtitle={recipe.name + " · v" + recipe.revision}
    >
      <View style={{ gap: 12 }} pointerEvents={busy ? "none" : "auto"}>
        <View style={{ backgroundColor: brand.paper, borderRadius: 16, padding: 14, gap: 4 }}>
          <Eyebrow>{adjusted ? "Precio ajustado para esta venta" : "Desde tu simulación"}</Eyebrow>
          <Text style={s.title}>
            {portions(plan.count)} × {money(terms.unit)}
          </Text>
          <Text style={s.small}>
            {plan.discount
              ? money(terms.list) + " por porción con " + plan.discount + " % de descuento"
              : "Sin descuento"}{" "}
            · Meta {plan.goal} %
          </Text>
        </View>
        {compatible.length > 0 ? (
          <Choice
            selected={id}
            hint="Buscar presentación"
            onPick={choose}
            items={compatible.map(({ product: p, quantity }) => ({
              key: p.id,
              label: quantity + " × " + p.name + " · " + portions(p.portions) + " c/u",
            }))}
          />
        ) : (
          <Text style={s.text}>
            {options.length
              ? "Ninguna presentación admite esta venta exacta."
              : "Esta versión todavía no tiene un producto vinculado."}
          </Text>
        )}
        {options
          .filter((o) => o.reason)
          .map(({ product: p, reason }) => (
            <Text key={p.id} style={s.small}>
              {p.name} · {reason}
            </Text>
          ))}
        {!compatible.some((o) => o.product.portions === 1) && (
          <GhostButton label="Crear producto por porción" onPress={() => create(true)} />
        )}
        {product && !q && !error && (
          <ActivityIndicator accessibilityLabel="Verificando costos" color={brand.forest} />
        )}
        {q && (
          <>
            <Hero>
              <Eyebrow light>
                {q.profit < 0
                  ? "Pérdida con empaque"
                  : q.profit === 0
                    ? "Punto de equilibrio"
                    : "Ganancia con empaque"}
              </Eyebrow>
              <Text style={[s.title, { fontSize: 30, color: "white" }]}>{money(Math.abs(q.profit))}</Text>
              <Text style={s.heroText}>
                Venta {money(q.sale)} · Costo {money(q.cost)}
              </Text>
              <Text style={s.heroText}>
                Margen {marginLabel((q.profit * 100) / q.sale, q.goal)} · {q.quantity} × {money(q.price)}
              </Text>
            </Hero>
            <Text style={s.text}>
              Empaque · {money(q.product.packaging)} por producto · {money(q.product.packaging * q.quantity)}{" "}
              en total
            </Text>
            {!adjusted && q.profit !== plan.profit && (
              <Text style={s.small}>Resultado sin empaque en el simulador · {money(plan.profit)}</Text>
            )}
            {q.price < q.suggested && (
              <View style={{ padding: 12, borderRadius: 14, backgroundColor: brand.goldWash, gap: 4 }}>
                <Text style={s.label}>
                  {q.profit < 0 ? "Venderías con pérdida" : "El margen queda por debajo de tu meta"}
                </Text>
                <Text style={s.text}>
                  Para {q.goal ? "alcanzar el " + q.goal + " %" : "cubrir costos"}, cobra al menos{" "}
                  {money(q.suggested)} por producto después del descuento.
                </Text>
                {suggested && (
                  <GhostButton
                    label={"Probar " + money(suggested.list) + " de lista por porción"}
                    onPress={() => updatePrice(suggested)}
                  />
                )}
              </View>
            )}
            {adjusted && (
              <GhostButton
                label={"Volver a " + money(plan.list) + " de lista por porción"}
                onPress={() => updatePrice()}
              />
            )}
            <Text style={s.small}>
              El precio solo se aplica a esta venta. El pedido se confirma después de elegir cliente y
              entrega.
            </Text>
          </>
        )}
        {!!error && <FormError text={error} />}
        {product && !q && !!error && (
          <GhostButton
            label="Reintentar"
            onPress={() => {
              fail("");
              retry(attempt + 1);
            }}
          />
        )}
        {q && (
          <>
            <PrimaryButton label="Guardar y continuar al pedido" busy={busy} onPress={() => save(true)} />
            <GhostButton label="Solo guardar cotización" disabled={busy} onPress={() => save(false)} />
          </>
        )}
        <GhostButton label="Volver al simulador" disabled={busy} onPress={close} />
      </View>
    </Sheet>
  );
}
