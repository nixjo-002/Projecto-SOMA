import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { s } from "../member/ui";
import { FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { useMovementDraft } from "../updateAccess";
import { Choice } from "./Browse";
import { Editor } from "./Editor";
import { money, portions, type Product, type Quote, type Recipe, type Workshop } from "./model";
import { presentations, quoteRequest, withPackaging, type SalePlan } from "./quotePlan";
import { FinancialSummary, InlineAction, AmountRow } from "./FinancialSummary";
import { ItemIcon } from "./ItemIcon";
import { Photo } from "./Photo";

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
  async function updatePrice(value?: SalePlan) {
    if (!product || sending.current) return;
    sending.current = true;
    wait(true);
    fail("");
    try {
      const updated = await api<Quote>("business/quotes", session, {
        ...quoteRequest(recipe, product, value ?? plan),
        save: false,
      });
      setPreview(updated);
      adjust(value);
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo revisar el precio.");
    } finally {
      sending.current = false;
      wait(false);
    }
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
        { ...quoteRequest(recipe, product, terms), expectedCost: q.cost, save: true },
      );
      saved({ id, created_at, snapshot }, order);
    } catch (e) {
      if (e instanceof Error && e.message.includes("Cambió el costo")) {
        setPreview(undefined);
        retry((n) => n + 1);
      }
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
    <Sheet visible busy={busy} onClose={close} title="Revisar cotización">
      <View style={{ gap: 16 }} pointerEvents={busy ? "none" : "auto"}>
        <View style={[s.row, { gap: 16, paddingVertical: 4 }]}>
          {product?.pictured ? (
            <Photo session={session} id={product.id} size={70} />
          ) : (
            <ItemIcon name={product?.name ?? recipe.name} icon={product?.icon} size={70} />
          )}
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.title}>{product?.name ?? recipe.name}</Text>
            <Text style={s.text}>
              {portions(plan.count)} a {money(terms.unit)} cada una
            </Text>
            <Text style={s.small}>
              {plan.discount
                ? money(terms.list) + " de lista · " + plan.discount + " % de descuento"
                : "Sin descuento"}{" "}
              · Receta v{recipe.revision}
            </Text>
          </View>
        </View>
        {compatible.length > 1 ? (
          <Choice
            selected={id}
            hint="Buscar presentación"
            onPick={choose}
            items={compatible.map(({ product: p, quantity }) => ({
              key: p.id,
              label: quantity + " × " + p.name + " · " + portions(p.portions) + " c/u",
            }))}
          />
        ) : !compatible.length ? (
          <Text style={s.text}>
            {options.length
              ? "Ninguna presentación admite esta venta exacta."
              : "Esta versión todavía no tiene un producto vinculado."}
          </Text>
        ) : product && product.portions > 1 ? (
          <Text style={s.text}>
            {plan.count / product.portions} productos de {portions(product.portions)}
          </Text>
        ) : null}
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
            <FinancialSummary
              sale={q.sale}
              cost={q.cost}
              goal={q.goal}
              packaging={q.product.packaging * q.quantity}
            />
            {q.pricing?.replacement && (
              <Text style={s.small}>
                Precios actualizados de {q.pricing.names.join(", ")}. El precio al cliente se conserva.
              </Text>
            )}
            {q.price < q.suggested && (
              <View style={{ gap: 2 }}>
                <AmountRow
                  label={q.goal ? "Cobro para lograr el " + q.goal + " %" : "Cobro para cubrir costos"}
                  value={money(q.suggested) + (q.product.portions > 1 ? " por producto" : " por porción")}
                />
                {suggested && (
                  <InlineAction
                    label={"Probar precio de lista de " + money(suggested.list)}
                    onPress={() => updatePrice(suggested)}
                  />
                )}
              </View>
            )}
            {adjusted && (
              <InlineAction
                back
                label={"Volver a " + money(plan.list) + " por porción"}
                onPress={() => updatePrice()}
              />
            )}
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
          <View style={{ gap: 4 }}>
            <Text style={[s.small, { textAlign: "center", marginBottom: 10, lineHeight: 18 }]}>
              El precio de catálogo se mantiene. Podrás confirmar el pedido en el siguiente paso.
            </Text>
            <PrimaryButton label="Guardar y preparar pedido" busy={busy} onPress={() => save(true)} />
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-around",
                flexWrap: "wrap",
                columnGap: 12,
              }}
            >
              <GhostButton label="Volver al simulador" disabled={busy} onPress={close} />
              <GhostButton label="Solo guardar" disabled={busy} onPress={() => save(false)} />
            </View>
          </View>
        )}
        {!q && <GhostButton label="Volver al simulador" disabled={busy} onPress={close} />}
      </View>
    </Sheet>
  );
}
