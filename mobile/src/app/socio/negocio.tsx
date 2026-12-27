import { IdentitySheet } from "../../business/IdentitySheet";
import { PurchaseRow } from "../../business/PurchaseRow";
import { palette } from "../../business/panelIdentity";
import { ModuleBar } from "../../components/ModuleBar";
import { initialSection } from "../../business/shortcuts";
import { OrderStart } from "../../business/OrderStart";
import { ItemAction } from "../../business/ItemAction";
import { AmountRow } from "../../business/FinancialSummary";
import { RecipeCard } from "../../business/RecipeCard";
import { OffersPanel } from "../../business/OffersPanel";
import { Photo } from "../../business/Photo";
import { ItemIcon } from "../../business/ItemIcon";
import SomaDialog from "../../components/SomaDialog";
import { CashPanel } from "../../business/CashPanel";
import { CatalogPanel } from "../../business/CatalogPanel";
import { InsightsPanel } from "../../business/InsightsPanel";
import { SupplyOrdersPanel } from "../../business/SupplyOrdersPanel";
import { Suppliers } from "../../business/Suppliers";
import { Purchases } from "../../business/Purchases";
import { StockBatchSheet } from "../../business/StockBatchSheet";
import { Inventory } from "../../business/InventoryPanel";
import { CounterSaleSheet } from "../../business/CounterSaleSheet";
import { Agenda, Customers } from "../../business/Agenda";
import { OrderSheet, type Task } from "../../business/OrderSheet";
import { Browse } from "../../business/Browse";
import { BusinessHome, Directory } from "../../business/BusinessHome";
import { afterSave, quoteEntry } from "../../business/guidance";
import { sections } from "../../business/navigation";
import { SomaMascot } from "../../components/SomaMascot";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState, useRef, useMemo } from "react";
import { BackHandler, Text, View, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { brand } from "../../brand";
import { api, type Session } from "../../api";
import { useSession } from "../../sessionContext";
import { Hero, Card, Screen, Eyebrow, s, useGroupPage } from "../../member/ui";
import Tap from "../../components/Tap";
import { PrimaryButton, GhostButton, FormError, Sheet } from "../../member/finance/kit";
import { CostSettings, CostShortcut } from "../../business/CostSettings";
import { Editor, type Edit } from "../../business/Editor";
import { money, portions, latest, recipeName, type Workshop } from "../../business/model";

function Business({ session }: { session: Session }) {
  const [identityOpen, personalize] = useState(false);
  const [settingCosts, configureCosts] = useState(false);
  const [batch, prepareBatch] = useState(false);
  const [counter, sellNow] = useState(false);
  const [starting, startOrder] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const [data, setData] = useState<Workshop | null>(null);
  const colors = palette(data?.identity?.theme);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [recipeHistory, showRecipes] = useState(false);
  const estimates = useMemo(
    () => new Map(data?.priceReview?.map((line) => [line.id, line])),
    [data?.priceReview],
  );
  const [productHistory, showProducts] = useState(false);
  const recipes = useMemo(() => latest(data?.recipes ?? []), [data]);
  const products = useMemo(() => latest(data?.products ?? []), [data]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { section: entry } = useLocalSearchParams<{ section?: string }>();
  const { page, setPage, scrollRef } = useGroupPage(initialSection(entry));
  const editing = useRef(false);
  const onEditing = useCallback((value: boolean) => {
    editing.current = value;
  }, []);
  const [leave, setLeave] = useState<string>();
  const go = useCallback(
    (target: string) => {
      if (editing.current && target !== "catalog") setLeave(target);
      else setPage(target);
    },
    [setPage],
  );
  const [savedDays, setSavedDays] = useState<string[]>();
  const [readingHistory, setReadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");
  async function earlierQuotes() {
    const cursor = data?.quotes.at(-1)?.id;
    if (!cursor || readingHistory) return;
    setReadingHistory(true);
    setHistoryError("");
    try {
      const page = await api<Pick<Workshop, "quotes" | "moreQuotes">>("business/quotes/" + cursor, session);
      setData((current) => current === data && current
        ? { ...current, quotes: [...current.quotes, ...page.quotes], moreQuotes: page.moreQuotes }
        : current);
    } catch {
      setHistoryError("No se pudo cargar el historial. Vuelve a intentarlo.");
    } finally {
      setReadingHistory(false);
    }
  }
  const loadId = useRef(0);
  const refresh = useCallback(async () => {
    if (editing.current) return;
    const request = ++loadId.current;
    setLoading(true);
    setError("");
    try {
      const result = await api<Workshop | { shop: null }>("business", session);
      if (request !== loadId.current || editing.current) return;
      setSavedDays(undefined);
      setHistoryError("");
      const fresh = result.shop ? (result as Workshop) : null;
      setData(fresh);
      return fresh;
    } catch (e) {
      if (request !== loadId.current) return;
      setError(e instanceof Error ? e.message : "No se pudo cargar el negocio.");
    } finally {
      if (request === loadId.current) setLoading(false);
    }
  }, [session]);
  const load = useCallback(async () => { await refresh(); }, [refresh]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const [menu, toggleMenu] = useState(false);
  const active =
    data &&
    sections(data)
      .flatMap((g) => g.items)
      .find(([key]) => key === (page === "balances" ? "order" : page.split("/")[0]));
  const section = active?.[0];
  const home = useCallback(() => go("results"), [go]);
  useFocusEffect(
    useCallback(() => {
      if (!section) return;
      const listener = BackHandler.addEventListener("hardwareBackPress", () => {
        home();
        return true;
      });
      return () => listener.remove();
    }, [section, home]),
  );
  return (
    <SafeAreaView edges={["bottom", "left", "right"]} style={s.screen}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: page === "suppliers/orders" ? "Órdenes de compra" : section === "catalog" ? "Presencia digital" : (active?.[1] ?? "Mi negocio"),
          headerBackVisible: false,
          headerLeft: active
            ? () => (
                <Tap
                  accessibilityLabel="Volver a Mi negocio"
                  accessibilityRole="button"
                  style={{ minWidth: 48, minHeight: 48, justifyContent: "center" }}
                  onPress={home}
                >
                  <Ionicons name="arrow-back" color="white" size={24} />
                </Tap>
              )
            : () => (
              <Tap accessibilityRole="button" accessibilityLabel="Volver a SOMA" onPress={() => router.canGoBack() ? router.back() : router.replace("/socio")} style={{minHeight:48,flexDirection:"row",alignItems:"center",paddingRight:10}}>
                <Ionicons name="chevron-back" color="white" size={20} />
                <Text style={{color:"white",fontWeight:"700"}}>SOMA</Text>
              </Tap>
            ),
          headerStyle: { backgroundColor: colors.deep },
          headerTintColor: "white",
        }}
      />
      <Screen scrollRef={scrollRef} refreshing={loading} onRefresh={load}>
        {!!error && (
          <Card>
            <FormError text={error} />
            <GhostButton label="Volver a intentar" onPress={load} />
          </Card>
        )}
        {loading && !data && <ActivityIndicator color={brand.forest} />}
        {!loading && !error && !data && (
          <>
            <Hero>
              <SomaMascot pose="notebook" size={86} />
              <Text style={[s.title, { color: "white", fontSize: 28 }]}>¿Cuánto te cuesta producir?</Text>
              <Text style={s.heroText}>Compara proveedores y calcula cuánto cobrar por tu trabajo.</Text>
            </Hero>
            <Card>
              <Text style={s.label}>De la receta al precio</Text>
              <Text style={s.text}>
                Empieza con el nombre de tu negocio y el precio de un ingrediente. Te guiaremos hasta tu primer pedido con un ejemplo de brownies. Puedes volver cuando quieras.
              </Text>
              <PrimaryButton label="Crear mi negocio" onPress={() => setEdit({ kind: "shop" })} />
            </Card>
          </>
        )}
        {data && (
          <>
            {!section && (
              <BusinessHome sell={() => sellNow(true)} personalize={() => personalize(true)} costs={<CostShortcut defaults={data.costDefaults} open={() => configureCosts(true)} />} edit={setEdit} data={data} go={setPage} open={setTask} startOrder={() => startOrder(true)} />
            )}
            {section === "cash" && data.cash && (
              <CashPanel
                bills={page === "cash/bills"}
                data={data}
                book={data.cash}
                session={session}
                reload={load}
                orders={() => setPage("balances")}
              />
            )}
            {section === "insights" && (
              <InsightsPanel plan={page === "insights/plan"} data={data} session={session} inventory={() => setPage("stock")} />
            )}
            {section === "catalog" && data.localCatalog && (
              <CatalogPanel
                calendarSaved={setSavedDays}
                archived={(id) =>
                  setData((prev) => prev && ({
                    ...prev,
                    quotes: prev.quotes.map((q) => q.id === id ? { ...q, webRequest: false } : q),
                  }))
                }
                onEditing={onEditing}
                data={data}
                session={session}
                open={setTask}
              />
            )}
            {page === "suppliers/orders" && (
              <SupplyOrdersPanel data={data} session={session} refresh={load} bills={() => setPage("cash/bills")} />
            )}
            {section === "suppliers" && page !== "suppliers/orders" && (
              <Suppliers reload={load} orders={() => setPage("suppliers/orders")} data={data} session={session} add={() => setPage("offer")} />
            )}
            {section === "purchases" && (
              <Purchases data={data} session={session} refresh={load} go={setPage} initial={page.split("/")[1]} />
            )}
            {section === "stock" && (
              <Inventory key={page} prepare={() => prepareBatch(true)} expiryOnly={page === "stock/expiry"} resume={home} initialOpening={page === "stock/opening"} orders={() => setPage("suppliers/orders")} purchases={() => setPage("purchases")} data={data} session={session} refresh={load} />
            )}
            {section === "order" && (
              <Agenda
                key={page}
                todayOnly={page === "order/today" || page === "order/collect"}
                initialFilter={page === "order/work" ? "work" : page === "balances" || page === "order/collect" ? "due" : page === "order/history" ? "history" : "open"}
                sell={() => sellNow(true)}
                data={data}
                open={setTask}
                prepare={(kind) => kind === "link" ? startOrder(true) : setEdit({ kind })}
                choose={() => startOrder(true)}
              />
            )}
            {section === "customer" && <Customers data={data} open={setTask} />}
            {section === "offer" && <OffersPanel opening={() => setPage("stock/opening")} buy={() => setPage("purchases")} offers={data.offers} edit={setEdit} />}
            {section === "recipe" && (
              <>
                <CostShortcut defaults={data.costDefaults} open={() => configureCosts(true)} />
                <PrimaryButton label="Nueva receta" onPress={() => setEdit({ kind: "recipe" })} />
                {!recipes.length && (
                  <Text style={s.text}>
                    Define el rendimiento de una tanda, los ingredientes y el tiempo de trabajo para calcular
                    su costo.
                  </Text>
                )}
                {data.recipes.length > recipes.length && (
                  <GhostButton
                    label={recipeHistory ? "Ocultar versiones anteriores" : "Ver versiones anteriores"}
                    onPress={() => showRecipes(!recipeHistory)}
                  />
                )}
                <Browse
                  items={recipeHistory ? data.recipes : recipes}
                  hint="Buscar receta o ingrediente"
                  label={(r) => r.name + " " + r.ingredients.map((i) => i.name).join(" ")}
                >
                  {(r) => (
                    <RecipeCard
                      key={r.id}
                      recipe={r}
                      added={(product) =>
                        setData((prev) => (prev ? { ...prev, products: [product, ...prev.products] } : prev))
                      }
                      quoted={(quote, order) => {
                        setPage("quote");
                        setData((prev) =>
                          prev
                            ? {
                                ...prev,
                                quotes: [quote, ...prev.quotes.filter((q) => q.id !== quote.id)],
                              }
                            : prev,
                        );
                        if (order) setTask({ kind: "create", quote });
                        void load();
                      }}
                      session={session}
                      data={data}
                      current={recipes.includes(r)}
                      edit={setEdit}
                    />
                  )}
                </Browse>
              </>
            )}
            {section === "product" && (
              <>
                <PrimaryButton label="Nuevo producto" onPress={() => setEdit({ kind: "product" })} />
                {!products.length && (
                  <Text style={s.text}>
                    Un producto puede ser una porción o una caja completa. Vincula una receta para cotizarlo.
                  </Text>
                )}
                {data.products.length > products.length && (
                  <GhostButton
                    label={productHistory ? "Ocultar versiones anteriores" : "Ver versiones anteriores"}
                    onPress={() => showProducts(!productHistory)}
                  />
                )}
                <Browse
                  items={productHistory ? data.products : products}
                  hint="Buscar producto o receta"
                  label={(p) => p.name + " " + recipeName(data.recipes, p.recipe)}
                >
                  {(p) => (
                    <Card key={p.id}>
                      <Eyebrow>
                        Versión {p.revision} · {products.includes(p) ? "Actual" : "Anterior"}
                      </Eyebrow>
                      {p.pictured && <Photo session={session} id={p.id} />}
                      <View style={s.row}>
                        {!p.pictured && <ItemIcon icon={p.icon} name={p.name} />}
                        <Text style={[s.title, { flex: 1 }]}>{p.name}</Text>
                        <Text style={s.amount}>{money(p.price)}</Text>
                      </View>
                      <Text style={s.text}>
                        {recipeName(data.recipes, p.recipe)} · {portions(p.portions)}
                      </Text>
                      <CostNotice estimate={estimates.get(p.id)} price={p.price} />
                      {p.recipe && !recipes.some((r) => r.id === p.recipe) && (
                        <Text style={[s.small, { lineHeight: 19 }]}>
                          Hay una receta más reciente. Este producto sigue usando la versión indicada.
                        </Text>
                      )}
                      <View
                        style={{
                          flexDirection: "row",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          columnGap: 12,
                        }}
                      >
                        {products.includes(p) && (
                          <ItemAction
                            icon="create-outline"
                            item={p.name}
                            label="Editar producto"
                            onPress={() => setEdit({ kind: "product", product: p })}
                          />
                        )}
                        {products.includes(p) && !!p.recipe && (
                          <ItemAction
                            icon="copy-outline"
                            item={p.name}
                            label="Crear variante"
                            onPress={() => setEdit({ kind: "product", variantOf: p })}
                          />
                        )}
                        {p.recipe ? (
                          <ItemAction
                            icon="calculator-outline"
                            item={p.name}
                            label="Cotizar"
                            onPress={() => setEdit({ kind: "quote", product: p })}
                          />
                        ) : !products.includes(p) ? null : recipes.length ? (
                          <GhostButton
                            label="Vincular receta"
                            onPress={() => setEdit({ kind: "link", product: p })}
                          />
                        ) : (
                          <GhostButton label="Ir a recetas" onPress={() => setPage("recipe")} />
                        )}
                      </View>
                    </Card>
                  )}
                </Browse>
              </>
            )}
            {section === "quote" && (
              <>
                {products.length && recipes.length ? (
                  <PrimaryButton label="Nueva cotización" onPress={() => setEdit({ kind: "quote" })} />
                ) : (
                  <PrimaryButton label="Preparar un producto para cotizar" onPress={() => setPage("product")} />
                )}
                <Text style={s.small}>
                  {data.quotes.length
                    ? data.moreQuotes ? "La búsqueda incluye las cotizaciones cargadas. Puedes consultar las anteriores al final de la lista." : "Los costos guardados se conservan al cambiar de proveedor."
                    : "Elige un producto con receta y guarda el cálculo para convertirlo en pedido."}
                </Text>
                <Browse
                  items={data.quotes}
                  footer={data.moreQuotes && (
                    <>
                      {!!historyError && <FormError text={historyError} />}
                      <GhostButton label={readingHistory ? "Cargando…" : "Cargar cotizaciones anteriores"} disabled={readingHistory} onPress={earlierQuotes} />
                    </>
                  )}
                  hint="Buscar producto cotizado"
                  label={(quote) => quote.snapshot.product.name}
                >
                  {(quote) => {
                    const { id, snapshot: q, created_at } = quote;
                    const order = data.orders.find((o) => o.quote === id);
                    return (
                      <Card key={id}>
                        <Eyebrow>
                          {new Date(created_at).toLocaleDateString("es-EC")} · Producto v
                          {q.product.revision ?? 1}
                        </Eyebrow>
                        <View style={s.row}>
                          {!q.product.pictured && (
                            <ItemIcon icon={q.product.icon} name={q.product.name} size={56} />
                          )}
                          <Text style={[s.title, { flex: 1 }]}>
                            {q.quantity} × {q.product.name}
                          </Text>
                        </View>
                        <View style={{ borderTopWidth: 1, borderColor: brand.line, paddingTop: 12, gap: 8 }}>
                          <AmountRow label="Venta" value={money(q.sale)} />
                          <AmountRow label="Costo" value={money(q.cost)} />
                          <AmountRow
                            label={q.profit < 0 ? "Pérdida prevista" : "Ganancia prevista"}
                            value={money(Math.abs(q.profit))}
                          />
                        </View>
                        <GhostButton
                          label="Ver desglose"
                          onPress={() => setEdit({ kind: "quote", history: q })}
                        />
                        <PrimaryButton
                          disabled={!order && quote.webRequest === true && !data.localCatalog}
                          label={order ? "Ver pedido" : quote.webRequest ? (data.localCatalog ? "Revisar en la bandeja web" : "Bandeja web no disponible") : "Crear pedido"}
                          onPress={() => {
                            if (!order && quote.webRequest) return setPage("catalog");
                            setTask(
                              order?.cart
                                ? { kind: "sale", cart: order.cart }
                                : order
                                  ? { kind: "detail", order }
                                  : { kind: "create", quote },
                            );
                          }}
                        />
                      </Card>
                    );
                  }}
                </Browse>
              </>
            )}
          </>
        )}
      </Screen>
      {data && (
        <ModuleBar
          colors={colors}
          items={[
            ["results","Panel","home-outline","home"],
            ["order","Ventas","bag-handle-outline","bag-handle"],
            ["recipe","Recetas","book-outline","book"],
            ["stock","Inventario","cube-outline","cube"],
            ["more","Más","grid-outline","grid"],
          ] as const}
          active={menu ? "more" : !section ? "results" : ["order","recipe","stock"].includes(section) ? section : "more"}
          select={(key) => key === "more" ? toggleMenu(true) : go(key)}
        />
      )}
      {identityOpen && data && (
        <IdentitySheet session={session} data={data} close={() => personalize(false)}
          saved={(identity) => {
            setData(current => current && { ...current, identity });
            personalize(false);
          }}
        />
      )}
      {menu && data && (
        <Sheet visible title="Mi negocio" subtitle={data.identity?.name ?? data.shop.name} onClose={() => toggleMenu(false)}>
          <PurchaseRow icon="color-palette-outline" title="Identidad del negocio" hint="Nombre, logotipo y color del panel"
            onPress={() => { toggleMenu(false); personalize(true); }} />
          <Directory
            active={section}
            data={data}
            go={(key) => {
              toggleMenu(false);
              go(key);
            }}
          />
        </Sheet>
      )}
      {leave && (
        <SomaDialog
          spec={{
            title: "¿Salir del catálogo?",
            message: "Los cambios de diseño aún no se han guardado.",
            actions: [
              { label: "Descartar y salir", tone: "danger", onPress: () => setPage(leave) },
              { label: "Seguir editando", tone: "cancel" },
            ],
          }}
          onClose={() => setLeave(undefined)}
        />
      )}
      {starting && data && (
        <OrderStart
          data={data}
          products={products}
          close={() => startOrder(false)}
          manage={() => {
            startOrder(false);
            setPage("product");
          }}
          selectQuote={(quote) => {
            startOrder(false);
            setTask({ kind: "create", quote });
          }}
          selectProduct={(product) => {
            startOrder(false);
            setEdit(quoteEntry(product, true));
          }}
        />
      )}
      {batch && data && (
        <StockBatchSheet data={data} session={session} close={() => prepareBatch(false)}
          buy={() => { prepareBatch(false); setPage("purchases"); }}
          saved={(sell, productRecipe) => {
            prepareBatch(false);
            setPage("stock");
            void refresh().then((fresh) => {
              if (!fresh) return;
              if (sell) sellNow(true);
              else if (productRecipe) setEdit({ kind: "product", recipe: productRecipe });
            });
          }}
        />
      )}
      {counter && data && (
        <CounterSaleSheet data={data} session={session} close={() => sellNow(false)}
          prepare={() => { sellNow(false); prepareBatch(true); }}
          schedule={() => { sellNow(false); startOrder(true); }}
          saved={(quote) => {
            sellNow(false);
            setPage("order/history");
            void refresh().then((fresh) => {
              const order = fresh?.orders.find((o) => o.quote === quote);
              if (order) setTask(order.cart ? { kind: "sale", cart: order.cart } : { kind: "detail", order });
            });
          }}
        />
      )}
      {task && data && (
        <OrderSheet
          refresh={load}
          open={setTask}
          task={task}
          session={session}
          data={savedDays ? { ...data, closedDays: savedDays } : data}
          close={() => {
            setTask(null);
            void load();
          }}
          saved={(tab) => {
            setTask(null);
            setPage((page === "balances" || page === "order/collect") && tab === "order" && (task.kind === "detail" || task.kind === "sale") ? page : tab);
            void load();
          }}
        />
      )}
      {data && settingCosts && (
        <CostSettings session={session} defaults={data.costDefaults} close={() => configureCosts(false)}
          saved={(costDefaults) => {
            setData((current) => current && { ...current, costDefaults });
            configureCosts(false);
          }}
        />
      )}
      {edit && (
        <Editor
          createRecipe={() => setEdit({ kind: "recipe" })}
          edit={edit}
          session={session}
          data={data}
          close={() => {
            setEdit(null);
            if (edit.forOrder) startOrder(true);
            if (edit.kind === "recipe") void load();
          }}
          continueOrder={(quote) => {
            setEdit(null);
            setTask({ kind: "create", quote });
            void load();
          }}
          saved={(next) => {
            setEdit(null);
            if (next) {
              setPage(edit.kind === "link" ? (edit.forOrder ? "order" : "quote") : edit.kind);
              void refresh().then((fresh) => {
                if (!fresh) return;
                const following = afterSave(next, fresh);
                if (following) setEdit((existing) => existing ?? { ...following, forOrder: edit.forOrder });
                else setError("Se guardó el registro. Actualiza para continuar.");
              });
              return;
            }
            const firstStep =
              edit.kind === "shop" ||
              (!data?.orders.length &&
                !data?.quotes.length &&
                ((edit.kind === "offer" && !recipes.length) ||
                  edit.kind === "quote" ||
                  (edit.kind === "recipe" && !recipes.length) ||
                  ((edit.kind === "product" || edit.kind === "link") && !products.some((p) => p.recipe))));
            setPage(firstStep ? "results" : edit.kind === "link" ? "product" : edit.kind);
            void load();
          }}
        />
      )}
    </SafeAreaView>
  );
}
export default function BusinessPage() {
  const { session } = useSession();
  return session ? <Business key={session.user.id} session={session} /> : null;
}

function CostNotice({
  estimate,
  price,
}: {
  estimate?: NonNullable<Workshop["priceReview"]>[number];
  price: number;
}) {
  if (!estimate || estimate.cost <= estimate.original) return null;
  const { quantity, cost, original } = estimate;
  const net = quantity * price - cost;
  return (
    <View style={{ borderTopWidth: 1, borderColor: brand.line, paddingTop: 12, gap: 6 }}>
      <Text style={s.label}>Subió el costo de reposición</Text>
      <Text style={s.small}>
        Con los últimos precios, producir {quantity} {quantity === 1 ? "unidad" : "unidades"} costaría{" "}
        {money(cost - original)} más. {net < 0 ? "Pérdida" : "Ganancia"} estimada por unidad ·{" "}
        {money(Math.abs(net) / quantity)}
      </Text>
    </View>
  );
}
