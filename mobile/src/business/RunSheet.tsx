import { OrderInstructions } from "./OrderInstructions";
import { cakeDetails, finishingDetails } from "./cake";
import { QuoteReference } from "./QuoteReference";
import { CakeSummary } from "./CakeSummary";
import { BusinessInput } from "./BusinessInput";
import { Details } from "./Details";
import { brand } from "../brand";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Eyebrow, s } from "../member/ui";
import { todayEcuador } from "../member/finance/input";
import { DateField, Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { money, portions, numberField, type Workshop, type Quote } from "./model";
import { purchaseForRun } from "./planning";
import { StockSheet } from "./InventoryPanel";
import { consumptionBalances, preparationUses, type Run, type Outcome } from "./inventory";
import type { Order } from "./orders";

export function CostSummary({ result: r, cancelled = false }: { result: Outcome; cancelled?: boolean }) {
  return (
    <Card>
      <Eyebrow>Costo real · {money(r.total)}</Eyebrow>
      {!cancelled && (
        <Text style={s.title}>
          {r.profit < 0 ? "Pérdida" : r.profit === 0 ? "Sin ganancia ni pérdida" : "Ganancia"} ·{" "}
          {money(Math.abs(r.profit))}
        </Text>
      )}
      <Text style={s.label}>
        {r.variance === 0
          ? "Coincide con lo cotizado"
          : money(Math.abs(r.variance)) + (r.variance > 0 ? " más" : " menos") + " de costo que lo previsto"}
      </Text>
      <Text style={s.text}>
        {!!r.extraCost && "Adicional " + money(r.extraCost) + "\n"}
        Insumos {money(r.materials)} · Trabajo {money(r.labor)}
        {"\n"}Extras {money(r.extras)} · Empaque {money(r.packaging)}
      </Text>
      {!!r.extraCost && (
        <Text style={s.small}>
          Si pagaste el adicional, elige este pedido en Caja → Gasto pagado para evitar descontarlo dos veces.
        </Text>
      )}
      {(r.reused > 0 || r.retained > 0) && (
        <Text style={s.small}>
          Reutilizado +{money(r.reused)} · Guardado −{money(r.retained)}
        </Text>
      )}
      {r.results.map((x) =>
        x.keep || x.discarded ? (
          <Text key={x.recipe} style={s.small}>
            {x.name} · {x.keep} guardadas ({money(x.held)}) · {x.discarded} descartadas
          </Text>
        ) : null,
      )}
    </Card>
  );
}
type Props = {
  session: Session;
  data: Workshop;
  order: Order;
  plan?: Quote;
  close: () => void;
  refresh: () => Promise<void>;
  saved: () => void;
};
export function RunSheet({ session, data, order, plan, close, saved, refresh }: Props) {
  const finish = !!order.production;
  const [run, setRun] = useState(order.production);
  const [reuse, select] = useState<string[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const [result, setResult] = useState<Outcome>();
  const [buy, setBuy] = useState<{ id: string; packs: number; cents: number }>();
  const [purchasedAt, setPurchasedAt] = useState<number>();
  const pending = purchasedAt === data.stock.version;
  const base = { quote: order.quote, version: data.stock.version };
  const recipes = plan ? [plan.recipe, ...(plan.preparations ?? []).map((p) => p.recipe)] : [];
  const today = data.stock.today ?? todayEcuador();
  const lots = data.stock.lots.filter(
    (l) => (!l.expiry || l.expiry >= today) && recipes.some((r) => r.id === l.recipe),
  );
  const customer = data.customers.find((c) => c.id === order.customer)?.name;
  const [chooseLots, setChooseLots] = useState(() => !finish && lots.length > 0);
  const [attempt, retry] = useState(0);
  const preview = !run && !chooseLots;
  useEffect(() => {
    if (!preview) return;
    let current = true;
    api<Run>("business/preview", session, { quote: order.quote, version: data.stock.version, reuse })
      .then((next) => {
        if (current) setRun(next);
      })
      .catch((e: Error) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [preview, order.quote, data.stock.version, reuse, session, attempt]);

  const value = (id: string, n: number) => fields[id] ?? String(n);
  function field(id: string, label: string, n: number) {
    return (
      <Field label={label}>
        <BusinessInput
          accessibilityLabel={label}
          keyboardType="decimal-pad"
          selectTextOnFocus
          editable={!busy}
          value={value(id, n)}
          onChangeText={(text) => {
            setResult(undefined);
            setFields({ ...fields, [id]: text });
          }}
        />
      </Field>
    );
  }
  async function request(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function confirm(
    title: string,
    message: string,
    path: string,
    body: object,
    details?: SomaDialogSpec["details"],
  ) {
    setDialog({
      title,
      message,
      details,
      actions: [
        { label: "Volver", tone: "cancel" },
        {
          label: title,
          onPress: () =>
            void request(async () => {
              await api("business/" + path, session, body);
              saved();
            }),
        },
      ],
    });
  }
  async function review() {
    if (!run) {
      setChooseLots(false);
      retry((n) => n + 1);
      return;
    }
    if (!finish) {
      if (pending || invalid || missing.length) return;
      await api("business/produce", session, { ...base, reuse, uses: preparationUses(run, fields) });
      saved();
      return;
    }
    const body = {
      ...base,
      extraCost:
        run.extraCost === undefined
          ? undefined
          : numberField(value("extraCost", run.extraCost / 100), "Adicional", true, 0, 1e11),
      packaging: numberField(value("pack", run.packaging / 100), "Empaque", true, 0, 1e10),
      yields: run.steps.map((t) => ({
        recipe: t.recipe,
        produced: numberField(value(t.recipe + "made", t.produced), "Rendimiento", false, t.fresh, 1e12),
        expiry: Number(fields[t.recipe + "keep"]) > 0 ? fields[t.recipe + "expiry"] || undefined : undefined,
        keep: numberField(value(t.recipe + "keep", 0), "Para guardar", false, 0, 1e12),
        active: numberField(value(t.recipe + "time", t.active), "Minutos", false, 0),
        extras: numberField(value(t.recipe + "extras", t.extras / 100), "Extras", true, 0, 1e10),
      })),
    };
    if (!result) {
      setResult(await api<Outcome>("business/finish", session, { ...body, confirm: false }));
      return;
    }
    confirm(
      "Marcar listo",
      order.product +
        " · " +
        money(result.total) +
        " de costo real. Se guardarán solo las porciones indicadas.",
      "finish",
      { ...body, confirm: true },
      finishingDetails(order.notes, plan),
    );
  }
  let balances: ReturnType<typeof consumptionBalances> = [];
  let invalid = "";
  if (run && !finish) {
    try {
      balances = consumptionBalances(run, data.stock, today, fields);
    } catch (e) {
      invalid = (e as Error).message;
    }
  }
  const missing = balances.filter((item) => item.shortage > 0);
  const reused = run?.steps.filter((t) => t.required > t.fresh) ?? [];
  if (buy)
    return (
      <StockSheet
        data={data}
        session={session}
        lot={null}
        plan={buy}
        close={() => setBuy(undefined)}
        refresh={() => {
          setPurchasedAt(data.stock.version);
          void request(refresh);
        }}
      />
    );
  return (
    <>
      <Sheet
        visible
        busy={busy}
        pageKey={result ? "result" : run ? "details" : "start"}
        title={result ? "Revisar costo real" : finish ? "Cerrar preparación" : "Preparar pedido"}
        subtitle={[customer, order.quantity + " × " + order.product].filter(Boolean).join(" · ")}
        onClose={close}
      >
        {preview && !error && <Text style={s.text}>Comprobando ingredientes…</Text>}
        {chooseLots && (
          <>
            <Text style={s.title}>¿Quieres usar lo que ya preparaste?</Text>
            <Text style={s.text}>
              Elige solo lo que esté en buen estado. Usaremos primero lo que vence antes.
            </Text>
            {lots.map((l) => {
              const recipe = recipes.find((r) => r.id === l.recipe)!;
              const chosen = reuse.includes(l.id);
              return (
                <Card key={l.id}>
                  <Eyebrow>Preparado el {l.created.split("-").reverse().join("/")}</Eyebrow>
                  <Text style={s.label}>
                    {recipe.name} · {portions(l.remaining)}
                  </Text>
                  <Text style={s.small}>
                    {l.expiry
                      ? "Usar hasta el " + l.expiry.split("-").reverse().join("/")
                      : "Sin fecha de uso registrada"}
                  </Text>
                  <GhostButton
                    label={chosen ? "Quitar de la selección" : "Reutilizar lote"}
                    disabled={busy}
                    onPress={() => select(chosen ? reuse.filter((id) => id !== l.id) : [...reuse, l.id])}
                  />
                </Card>
              );
            })}
          </>
        )}
        {run && !finish && !pending && (
          <Card>
            <View style={s.row}>
              <Ionicons
                accessible={false}
                size={26}
                color={brand.forest}
                name={invalid || missing.length ? "alert-circle-outline" : "checkmark-circle"}
              />
              <Text accessibilityLiveRegion="polite" style={[s.title, { flex: 1 }]}>
                {invalid
                  ? "Revisa las cantidades"
                  : missing.length
                    ? missing.length === 1
                      ? "Falta un ingrediente"
                      : "Faltan " + missing.length + " ingredientes"
                    : "Todo listo para empezar"}
              </Text>
            </View>
            {reused.map((t) => (
              <Text key={t.recipe} style={s.label}>
                {t.name} · {portions(t.required - t.fresh)} del inventario
              </Text>
            ))}
            {!invalid && !missing.length && !!balances.length && (
              <Details
                label={
                  balances.length === 1 ? "Ver ingrediente" : "Ver los " + balances.length + " ingredientes"
                }
              >
                {balances.map(({ id, used, after }) => {
                  const offer = data.offers.find((o) => o.id === id);
                  if (!offer) return null;
                  return (
                    <View key={id}>
                      <Text style={s.label}>
                        {offer.name} · {used} {offer.unit}
                      </Text>
                      <Text style={s.small}>
                        {offer.supplier} · Quedarán {after} {offer.unit}
                      </Text>
                    </View>
                  );
                })}
              </Details>
            )}
          </Card>
        )}
        {run && !result && (
          <>
            <OrderInstructions notes={order.notes} />
            {!!cakeDetails(plan).length && (
              <Details label="Ver composición de la torta">
                <CakeSummary quote={plan} />
              </Details>
            )}
            <QuoteReference q={plan} id={order.quote} session={session} />
          </>
        )}
        {!result && finish && run && (
          <>
            <Text style={s.text}>
              Usamos los valores de tu receta. Ajusta solo lo que cambió y guarda las porciones que sobraron.
            </Text>
            {run.steps.map((t) => (
              <Card key={t.recipe}>
                <Text style={s.label}>{t.name}</Text>
                {t.required > t.fresh && (
                  <Text style={s.small}>Ya preparadas · {portions(t.required - t.fresh)}</Text>
                )}
                {t.batches > 0 && (
                  <>
                    <Text style={s.text}>
                      {value(t.recipe + "made", t.produced)} porciones · {value(t.recipe + "time", t.active)}{" "}
                      min
                    </Text>
                    {Number(value(t.recipe + "made", t.produced)) > t.fresh && (
                      <Text style={s.label}>
                        Excedente · {portions(Number(value(t.recipe + "made", t.produced)) - t.fresh)}.
                        Guardarás {value(t.recipe + "keep", 0) || "0"}. El resto se descarta.
                      </Text>
                    )}
                    <Details label="Ajustar o guardar sobrantes" initiallyOpen={t.produced > t.fresh}>
                      {field(t.recipe + "made", "Porciones obtenidas", t.produced)}
                      {field(t.recipe + "keep", "De las sobrantes, guardar", 0)}
                      {Number(fields[t.recipe + "keep"]) > 0 && (
                        <Field
                          label="Usar hasta (opcional)"
                          hint="Después de esta fecha, SOMA excluirá estas porciones al preparar otro pedido."
                        >
                          <DateField
                            today={today}
                            min={today}
                            optional
                            value={fields[t.recipe + "expiry"] ?? ""}
                            onChange={(day) => {
                              setResult(undefined);
                              setFields({ ...fields, [t.recipe + "expiry"]: day });
                            }}
                          />
                        </Field>
                      )}
                      {field(t.recipe + "time", "Minutos de trabajo", t.active)}
                      {field(
                        t.recipe + "extras",
                        run.extraCost !== undefined
                          ? "Otros gastos sin el adicional (USD)"
                          : "Servicios y otros gastos (USD)",
                        t.extras / 100,
                      )}
                    </Details>
                  </>
                )}
              </Card>
            ))}
          </>
        )}
        {!result &&
          finish &&
          run?.extraCost !== undefined &&
          field("extraCost", "Costo total del adicional · USD", run.extraCost / 100)}
        {!result && finish && run && field("pack", "Empaque total · USD", run.packaging / 100)}
        {result && <CostSummary result={result} />}
        {purchasedAt !== undefined && (
          <Text style={s.label} accessibilityLiveRegion="polite">
            {pending
              ? "Compra guardada. Actualiza las existencias antes de continuar."
              : "Compra guardada · Inventario actualizado"}
          </Text>
        )}
        {!pending &&
          missing.map(({ id, shortage }) => {
            const offer = data.offers.find((o) => o.id === id);
            if (!offer) return null;
            const packs = Math.ceil(Math.round(shortage * 100) / (offer.size * 100));
            return (
              <Card key={id}>
                <Text style={s.label}>
                  {offer.name} · Faltan {shortage} {offer.unit}
                </Text>
                <Text style={s.small}>
                  {offer.supplier} · {packs === 1 ? "1 paquete" : packs + " paquetes"} de {offer.size}{" "}
                  {offer.unit}
                </Text>
                <PrimaryButton
                  disabled={busy}
                  label="Registrar compra"
                  onPress={() => setBuy(purchaseForRun(data.offers, offer, shortage))}
                />
              </Card>
            );
          })}
        {!finish && run && (balances.length > 0 || !!invalid) && (
          <Details label="Ajustar cantidades">
            {run.steps
              .filter((t) => t.supplies.length > 0)
              .map((t) => (
                <Card key={t.recipe}>
                  <Text style={s.label}>
                    {t.name} · {t.batches === 1 ? "1 tanda" : t.batches + " tandas"}
                  </Text>
                  {t.supplies.map((i) => (
                    <View key={i.offer}>
                      {field(t.recipe + i.offer, i.name + " · " + i.unit, i.amount / 100)}
                      <Text style={s.small}>{i.supplier}</Text>
                    </View>
                  ))}
                </Card>
              ))}
          </Details>
        )}
        {!finish && run && !pending && !missing.length && !invalid && (
          <Text style={s.small}>
            {reused.length > 0
              ? "Al iniciar se descontarán los ingredientes y las porciones que uses."
              : "Al iniciar se descontarán los ingredientes del inventario."}
            {" "}Cancelar el pedido después no los devuelve.
          </Text>
        )}
        <FormError text={invalid || error} />
        {pending ? (
          <PrimaryButton busy={busy} label="Actualizar inventario" onPress={() => void request(refresh)} />
        ) : (
          !missing.length &&
          !invalid &&
          (!preview || !!error) && (
            <PrimaryButton
              busy={busy}
              label={
                !run
                  ? chooseLots
                    ? reuse.length
                      ? "Usar selección"
                      : "Preparar desde cero"
                    : "Reintentar"
                  : !finish
                    ? "Confirmar e iniciar"
                    : result
                      ? "Confirmar cierre"
                      : "Calcular costo real"
              }
              onPress={() => void request(review)}
            />
          )
        )}
        {result && (
          <GhostButton
            label="Ajustar preparación"
            disabled={busy}
            onPress={() => {
              setResult(undefined);
              setError("");
            }}
          />
        )}
        {!finish && !chooseLots && !!lots.length && (
          <GhostButton
            disabled={busy}
            label="Cambiar lotes"
            onPress={() => {
              setChooseLots(true);
              setRun(null);
              setFields({});
              setError("");
            }}
          />
        )}
      </Sheet>
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
