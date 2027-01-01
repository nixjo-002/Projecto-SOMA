import { createListMemory, useListPosition } from "../../components/listMemory";
import { retainCash, retainedSnapshot, retainInventory, retainOrders, workspacePage } from "./retention";
import { ModuleBell } from "../../member/ModuleBell";
import { businessAlerts } from "../../member/moduleAlerts";
import { useTabPreferences } from "../../components/TabPreferences";
import { ordered } from "../../tabOrder";
import { FirstAction, FirstProductAction } from "../../business/FirstAction";
import { purchasedUnits } from "../../business/counterSale";
import { todayEcuador } from "../../member/finance/input";
import { TeamSheet } from "../../business/TeamSheet";
import { BusinessOptions } from "../../business/BusinessOptions";
import { IdentitySheet } from "../../business/IdentitySheet";
import { PurchaseRow } from "../../business/PurchaseRow";
import { palette } from "../../business/panelIdentity";
import { ModuleBar } from "../../components/ModuleBar";
import { initialSection } from "../../business/shortcuts";
import { OrderStart } from "../../business/OrderStart";
import { ProductCard } from "../../business/ProductCard";
import { QuotePreview } from "../../business/QuotePreview";
import { RecipeCard } from "../../business/RecipeCard";
import { OffersPanel } from "../../business/OffersPanel";
import SomaDialog from "../../components/SomaDialog";
import { CashPanel } from "../../business/CashPanel";
import { CatalogPanel } from "../../business/CatalogPanel";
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
import { businessTabs, sections } from "../../business/navigation";
import { SomaMascot } from "../../components/SomaMascot";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { currentRevision, readAcrossWrites } from "../../offline/freshness";
import { useLayoutEffect, useCallback, useEffect, useState, useRef, useMemo } from "react";
import { AppState, BackHandler, Text, View, ActivityIndicator, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { brand } from "../../brand";
import { api, ApiError, type Session } from "../../api";
import { storageOwner } from "../storageOwner";
import { Eyebrow, Hero, Card, Screen, s, useGroupPage } from "../../member/ui";
import Tap from "../../components/Tap";
import { PrimaryButton, GhostButton, FormError, Sheet } from "../../member/finance/kit";
import { CostSettings, CostShortcut } from "../../business/CostSettings";
import { Editor, type Edit } from "../../business/Editor";
import { collectionDetail, type CollectionNotice } from "../../business/collection";
import { latest, money, type Workshop, type Product, type Recipe } from "../../business/model";

const recipeLabel = (r: Recipe) => r.name + " " + r.ingredients.map(i => i.name).join(" ");
const quoteLabel = (quote: Workshop["quotes"][number]) => [quote.snapshot.product.name, quote.snapshot.client].join(" ");

// Cada pestaña conserva sus medidas. Cambiar la altura del mismo ScrollView
// obligaba a Android a recalcular también las filas de la página que salía.
const pane = StyleSheet.create({
  hidden: { ...StyleSheet.absoluteFill, opacity: 0 },
});

function WorkspacePane({ active, data, children }: {
  active: boolean;
  data: Workshop;
  children: React.ReactNode;
}) {
  const [seen, remember] = useState<Workshop | null>(active ? data : null);
  const snapshot = retainedSnapshot(active, data, seen);
  if (snapshot !== seen) remember(snapshot);
  if (!snapshot) return null;
  return (
    <View collapsable={false} style={active ? StyleSheet.absoluteFill : pane.hidden}
      pointerEvents={active ? "auto" : "none"} accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      {children}
    </View>
  );
}

export function BusinessWorkspace({ session, managed }: {
  session: Session;
  managed?: { name: string; close: () => void };
}) {
  const { orders } = useTabPreferences();
  const [preferred] = useState(orders.business);
  const [identityOpen, personalize] = useState(false);
  const [settingCosts, configureCosts] = useState(false);
  const [batch, prepareBatch] = useState<boolean | string>(false);
  const resumeSale = useRef<((shop: Workshop) => void) | undefined>(undefined);
  const [counter, sellNow] = useState<boolean | string>(false);
  const [starting, startOrder] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const orderRevision = useRef(0);
  const orderOpen = !!task;
  useLayoutEffect(() => {
    if (orderOpen) orderRevision.current = currentRevision();
  }, [orderOpen]);
  const [data, setData] = useState<Workshop | null>(null);
  const [inquiries, setInquiries] = useState<string[]>();
  const alertDay = data?.stock.today ?? todayEcuador();
  const alerts = useMemo(() => data ? businessAlerts(inquiries ? { ...data, inquiryIds: inquiries } : data, alertDay) : [], [data, inquiries, alertDay]);
  const [notice, setNotice] = useState<CollectionNotice>();
  const recorded = data && notice && collectionDetail(data, notice);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), 12000);
    return () => clearTimeout(timer);
  }, [notice]);
  const colors = palette(data?.identity?.theme);
  const [edit, setEdit] = useState<Edit | null>(null);
  const recipeRevision = useRef(0);
  const editingRecipe = edit?.kind === "recipe";
  useLayoutEffect(() => {
    if (editingRecipe) recipeRevision.current = currentRevision();
  }, [editingRecipe]);
  const [recipeHistory, showRecipes] = useState(false);
  const estimates = useMemo(
    () => new Map(data?.priceReview?.map((line) => [line.id, line])),
    [data?.priceReview],
  );
  const [productHistory, showProducts] = useState(false);
  const tabs = data ? businessTabs(data) : [];
  const recipes = useMemo(() => latest(data?.recipes ?? []), [data?.recipes]);
  const productLabel = useMemo(() => {
    let names: Map<string, string> | undefined;
    return (p: Product) => {
      names ??= new Map(data?.recipes.map(r => [r.id, r.name + " · v" + r.revision]));
      return p.name + " " + (p.recipe && names.get(p.recipe) || "Costo incompleto");
    };
  }, [data?.recipes]);
  const products = useMemo(() => latest(data?.products ?? []), [data?.products]);
  const resale = useMemo(() => {
    const units = purchasedUnits(data?.stock.lots ?? [], data?.stock.today ?? todayEcuador());
    return new Map(data?.offers.filter(o => o.unit === "u").map(o => [o.id, {
      name: o.name + " · " + o.supplier, units: units.get(o.id) ?? 0,
    }]));
  }, [data]);
  const [error, setError] = useState("");
  const [pulling, pull] = useState(false);
  const [loading, setLoading] = useState(true);
  const params = useLocalSearchParams<{ section?: string; alert?:string }>();
  const entry = managed ? undefined : params.section;
  const alert = managed ? undefined : params.alert;
  const { page, setPage, scrollRef } = useGroupPage(initialSection(entry), true);
  const positions = useMemo(() => createListMemory(JSON.stringify([session.sessionId, data?.shop.id])), [session.sessionId, data?.shop.id]);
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
    [setPage, setLeave],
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
  const quoteHistory = data?.moreQuotes && (
                    <>
                      {!!historyError && <FormError text={historyError} />}
                      <GhostButton label={readingHistory ? "Cargando…" : "Cargar cotizaciones anteriores"} disabled={readingHistory} onPress={earlierQuotes} />
                    </>
                  );
  const [menu, toggleMenu] = useState(false);
  const landed = useRef(!!entry || !!alert);
  useEffect(()=>{
    if(!data||!alert)return;
    const destination=alerts.find(row=>row.page===alert&&row.ids.length);
    router.setParams({alert:undefined});
    if(destination)go(destination.page);
  },[data,alert,alerts,go]);
  const loadId = useRef(0);
  const refresh = useCallback(async (manual = false) => {
    if (editing.current) return;
    const request = ++loadId.current;
    pull(manual);
    setLoading(true);
    setError("");
    try {
      const active = () => request === loadId.current && !editing.current;
      const result = await readAcrossWrites(
        () => api<Workshop | { shop: null }>("business", session), active,
      );
      if (!result || !active()) return;
      setSavedDays(undefined);
      setHistoryError("");
      const fresh = result.shop ? (result as Workshop) : null;
      if (fresh && !landed.current) {
        landed.current = true;
        const [first] = ordered(businessTabs(fresh).map(([id]) => id), preferred);
        if (first === "more") toggleMenu(true);
        else setPage(first);
      }
      setInquiries(undefined);
      setData(fresh);
      return fresh;
    } catch (e) {
      if (request !== loadId.current) return;
      if (e instanceof ApiError && (e.status === 403 || e.status === 401)) setData(null);
      setError(e instanceof Error ? e.message : "No se pudo cargar el negocio.");
    } finally {
      if (request === loadId.current) { setLoading(false); pull(false); }
    }
  }, [session, setLoading, setError, setSavedDays, setHistoryError, setData, preferred, setPage, toggleMenu]);
  const load = useCallback(async () => { await refresh(); }, [refresh]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useFocusEffect(useCallback(() => {
    if (page !== "results" || edit || task || counter || starting || batch) return;
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") void load();
    });
    return () => sub.remove();
  }, [page, edit, task, counter, starting, batch, load]));
  const [optionsOpen, showOptions] = useState(false);
  const [teamOpen, showTeam] = useState(false);
  const homePanel = useMemo(() => data && (
    <BusinessHome configure={()=>showOptions(true)} sell={(id) => sellNow(id ?? true)} personalize={() => personalize(true)} costs={<CostShortcut defaults={data.costDefaults} open={() => configureCosts(true)} />} edit={setEdit} data={data} go={setPage} open={setTask} startOrder={() => startOrder(true)} />
  ), [data, setPage, showOptions, sellNow, personalize, configureCosts, setEdit, setTask, startOrder]);
  const bills = page === "cash/bills";
  const cashPanel = useMemo(() => data?.cash && (
    <CashPanel
      openOrder={(order) => setTask(order.cart ? { kind: "sale", cart: order.cart } : { kind: "detail", order })}
      buy={() => setPage("purchases/new")}
      showSummary={() => scrollRef.current?.scrollTo({ y: 0, animated: false })}
      bills={bills}
      data={data}
      book={data.cash}
      session={session}
      reload={load}
      orders={() => setPage("balances")}
    />
  ), [bills, data, load, scrollRef, session, setPage, setTask]);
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
  const failure = !!error && (
    <Card>
      <FormError text={error} />
      <GhostButton label="Volver a intentar" onPress={load} />
    </Card>
  );
  const showingHome = !!data && !section;
  const showingCash = !!data?.cash && section === "cash";
  const showingOrders = section === "order";
  const showingInventory = section === "stock" && data?.stock.inventoryMode !== "off";
  const orderPage = workspacePage(section, page, "order");
  const stockPage = workspacePage(section, page, "stock");
  const sectionPosition = useListPosition("section-" + page, positions);
  const homePosition = useListPosition("home", positions);
  const cashPosition = useListPosition(bills ? "bills" : "cash", positions);
  const salesPosition = useListPosition(orderPage, positions);
  const stockPosition = useListPosition(stockPage, positions);
  const orderPanel = useMemo(() => data && (
    <Agenda
      session={session}
      go={setPage}
      todayOnly={orderPage === "order/today" || orderPage === "order/collect"}
      initialFilter={orderPage === "order/work" ? "work" : orderPage === "balances" || orderPage === "order/collect" ? "due" : orderPage === "order/history" ? "history" : "open"}
      sell={() => sellNow(true)}
      data={data}
      open={setTask}
      prepare={(kind) => kind === "link" ? startOrder(true) : setEdit({ kind })}
      choose={() => startOrder(true)}
    />
  ), [data, orderPage, session, setPage, sellNow, setTask, startOrder, setEdit]);
  const inventoryPanel = useMemo(() => data && (
    <Inventory
      restock={stockPage === "stock/restock"}
      review={stockPage === "stock/review"}
      prepare={() => prepareBatch(true)}
      expiryOnly={stockPage === "stock/expiry"}
      resume={home}
      initialOpening={stockPage === "stock/opening"}
      orders={() => setPage("suppliers/orders")}
      purchases={() => setPage("purchases")}
      data={data}
      session={session}
      refresh={load}
    />
  ), [data, stockPage, session, setPage, prepareBatch, home, load]);
  const pullToRefresh = useCallback(() => { void refresh(true); }, [refresh]);
  return (
    <SafeAreaView edges={managed ? [] : ["bottom", "left", "right"]} style={s.screen}>
      {managed ? (
        <View style={{ backgroundColor: colors.deep, flexDirection:"row", alignItems:"center", paddingRight:16 }}>
          <Tap accessibilityRole="button" accessibilityLabel={active ? "Volver al negocio" : "Volver a Negocios"}
            onPress={active ? home : managed.close} style={{width:52,height:60,alignItems:"center",justifyContent:"center"}}>
            <Ionicons name="arrow-back" color="white" size={22}/>
          </Tap>
          <View style={{flex:1,paddingVertical:8}}>
            <Text numberOfLines={1} style={{color:"white",fontSize:17,fontWeight:"700"}}>{data?.shop.name || (loading || error ? "Negocio" : "Configurar negocio")}</Text>
            <Text numberOfLines={1} style={{color:"white",opacity:0.86,fontSize:13}}>Administración · {managed.name}</Text>
          </View>
        </View>
      ) : <Stack.Screen
        options={{
          headerShown: true,
          headerRight: data ? () => <ModuleBell key={data.shop.id} user={session.user.id} scope={"shop-"+data.shop.id}
            module="business" rows={alerts} synced={!loading && !error && !session.offline} visit={go} /> : undefined,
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
      />}
      <View style={s.screen}>
        {data && (
          <WorkspacePane key={"home-" + data.shop.id} active={showingHome} data={data}>
            <Screen position={homePosition} scrollRef={showingHome ? scrollRef : undefined} refreshing={pulling} onRefresh={pullToRefresh}>
              {failure}
              {homePanel}
            </Screen>
          </WorkspacePane>
        )}
        {data?.cash && (showingCash || retainCash(data)) && (
          <WorkspacePane key={(bills ? "bills-" : "cash-") + data.shop.id} active={showingCash} data={data}>
            <Screen position={cashPosition} scrollRef={showingCash ? scrollRef : undefined} refreshing={pulling} onRefresh={pullToRefresh}>
              {failure}
              {cashPanel}
            </Screen>
          </WorkspacePane>
        )}
        {data && (showingOrders || retainOrders(data)) && (
          <WorkspacePane key={"sales-" + data.shop.id + "-" + orderPage} active={showingOrders} data={data}>
            <Screen position={salesPosition} scrollRef={showingOrders ? scrollRef : undefined} refreshing={pulling} onRefresh={pullToRefresh}>
              {failure}
              {notice && !task && (
                <Card>
                  <Text style={s.label} accessibilityLiveRegion="polite">
                    {notice.repeated ? "Este cobro ya estaba registrado" : "Cobro registrado"} · {money(notice.cents)}
                  </Text>
                  {recorded && (
                    <GhostButton label="Ver o corregir el cobro" onPress={() => {
                      setNotice(undefined);
                      setTask(recorded);
                    }} />
                  )}
                </Card>
              )}
              {orderPanel}
            </Screen>
          </WorkspacePane>
        )}
        {data && (showingInventory || retainInventory(data.stock)) && (
          <WorkspacePane key={"inventory-" + data.shop.id + "-" + stockPage} active={showingInventory} data={data}>
            <Screen position={stockPosition} scrollRef={showingInventory ? scrollRef : undefined} refreshing={pulling} onRefresh={pullToRefresh}>
              {failure}
              {inventoryPanel}
            </Screen>
          </WorkspacePane>
        )}
        {!showingHome && !showingCash && !showingOrders && !showingInventory && (
      <Screen key={page} position={sectionPosition} scrollRef={scrollRef} refreshing={pulling} onRefresh={pullToRefresh}>
        {failure}
        {loading && !data && <ActivityIndicator color={brand.forest} />}
        {!loading && !error && !data && (
          <>
            <Hero>
              <SomaMascot pose="notebook" size={86} />
              <Text style={[s.title, { color: "white", fontSize: 28 }]}>Repostería y preparaciones</Text>
              <Text style={s.heroText}>Calcula cuánto te cuesta cada receta, define tus precios y organiza los pedidos.</Text>
            </Hero>
            <Card>
              <Text style={s.label}>Empieza con el nombre</Text>
              <Text style={s.text}>
                Para probar tu primera receta solo necesitas saber cuánto te costó un ingrediente.
              </Text>
              <PrimaryButton label={managed ? "Configurar negocio" : "Crear mi negocio"} onPress={() => setEdit({ kind: "shop" })} />
            </Card>
          </>
        )}
        {data && (
          <>
            {section === "catalog" && data.localCatalog && (
              <CatalogPanel
                onRequests={setInquiries}
                manageProducts={() => go("product")}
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
              <Purchases updating={loading || !!error} sell={sellNow} edit={setEdit} data={data} session={session} refresh={load} go={setPage} initial={page.split("/")[1]} />
            )}
            {section === "customer" && <Customers data={data} open={setTask} />}
            {section === "offer" && <OffersPanel opening={data.stock.inventoryMode === "off" ? undefined : () => setPage("stock/opening")} buy={() => setPage("purchases")} offers={data.offers} edit={setEdit} />}
            {section === "recipe" && (
              <>
                <CostShortcut defaults={data.costDefaults} open={() => configureCosts(true)} />
                {recipes.length ? (
                  <PrimaryButton label="Nueva receta" onPress={() => setEdit({ kind: "recipe" })} />
                ) : (
                  <FirstAction
                    theme={data.identity?.theme}
                    icon="book-outline"
                    title="¿Qué preparas con frecuencia?"
                    hint="Empieza con una receta que ya conoces. Indica cuánto rinde, qué usas y cuánto tardas. Puedes añadir los ingredientes mientras avanzas."
                    label="Crear mi primera receta"
                    press={() => setEdit({ kind: "recipe" })}
                  />
                )}
                {data.recipes.length > recipes.length && (
                  <GhostButton
                    label={recipeHistory ? "Ocultar versiones anteriores" : "Ver versiones anteriores"}
                    onPress={() => showRecipes(!recipeHistory)}
                  />
                )}
                <Browse
                  memory={{ store: positions, key: page }}
                  items={recipeHistory ? data.recipes : recipes}
                  hint="Buscar receta o ingrediente"
                  label={recipeLabel}
                >
                  {(r) => (
                    <RecipeCard
                      key={r.id}
                      recipe={r}
                      presentations={products.filter((p) => p.recipe === r.id)}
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
                {products.length ? (
                  <PrimaryButton label="Nuevo producto" onPress={() => setEdit({ kind: "product" })} />
                ) : (
                  <FirstProductAction data={data} prepare={(kind) => setEdit({ kind })} />
                )}
                {data.products.length > products.length && (
                  <GhostButton
                    label={productHistory ? "Ocultar versiones anteriores" : "Ver versiones anteriores"}
                    onPress={() => showProducts(!productHistory)}
                  />
                )}
                <Browse
                  memory={{ store: positions, key: page }}
                  items={productHistory ? data.products : products}
                  hint="Buscar producto o receta"
                  label={productLabel}
                >
                  {(p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      current={products.includes(p)}
                      recipes={data.recipes}
                      latestRecipes={recipes}
                      estimate={estimates.get(p.id)}
                      session={session}
                      theme={data.identity?.theme}
                      edit={setEdit}
                      source={p.stockOffer ? resale.get(p.stockOffer) : undefined}
                      restock={() => setPage("purchases/" + p.stockOffer)}
                      sell={() => sellNow(p.id)}
                    />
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
                  memory={{ store: positions, key: page }}
                  items={data.quotes}
                  footer={quoteHistory}
                  hint="Buscar producto o cliente"
                  label={quoteLabel}
                >
                  {(quote) => {
                    const { id, snapshot: q } = quote;
                    const order = data.orders.find((o) => o.quote === id);
                    const current = products.find((p) => p.id === q.product.id && p.recipe);
                    return (
                      <QuotePreview
                        key={id}
                        quote={quote}
                        theme={data.identity?.theme}
                        details={() => setEdit({ kind: "quote", history: q, historyId: id })}
                        reprice={!order && !quote.webRequest && current ? (price) =>
                          setEdit({ kind: "quote", product: current, retryPrice: { price, quantity: q.quantity, goal: q.goal } }) : undefined}
                        disabled={!order && quote.webRequest === true && !data.localCatalog}
                        action={order ? "Ver pedido" : quote.webRequest ? (data.localCatalog ? "Revisar en la bandeja web" : "Bandeja web no disponible") : "Crear pedido"}
                        proceed={() => {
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
                    );
                  }}
                </Browse>
              </>
            )}
          </>
        )}
      </Screen>
        )}
      </View>
      {data && (
        <ModuleBar bar="business"
          colors={colors}
          items={tabs}
          active={menu ? "more" : !section ? "results" : tabs.some(([key]) => key === section) ? section : "more"}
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
      {optionsOpen && data && <BusinessOptions session={session} stock={data.stock} close={() => showOptions(false)} saved={(review) => {
        showOptions(false);
        setPage("results");
        void refresh().then(fresh => {
          if (review && fresh && fresh.stock.inventoryMode !== "off") setPage("stock/review");
        });
      }} />}
      {teamOpen && data && <TeamSheet key={data.shop.id} session={session} shop={data.shop} close={() => showTeam(false)} />}
      {menu && data && (
        <Sheet visible title="Más opciones" subtitle={data.identity?.name ?? data.shop.name} onClose={() => toggleMenu(false)}>
          <Directory
            active={section}
            data={data}
            go={(key) => {
              toggleMenu(false);
              go(key);
            }}
          />
          <Eyebrow>Configuración</Eyebrow>
          {data.activity === "preparations" && (
            <PurchaseRow icon="options-outline" title="Cómo trabajo" hint="Inventario y productos sin receta"
              onPress={() => { toggleMenu(false); showOptions(true); }} />
          )}
          <PurchaseRow icon="color-palette-outline" title="Identidad del negocio" hint="Nombre, logotipo y color del panel"
            onPress={() => { toggleMenu(false); personalize(true); }} />
          {!managed && <PurchaseRow icon="people-outline" title="Mi equipo" hint="Invitar personas y gestionar sus permisos"
            onPress={() => { toggleMenu(false); showTeam(true); }} />}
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
          userId={storageOwner(session)}
          history={quoteHistory}
          data={data}
          products={products}
          close={() => startOrder(false)}
          cake={(recipeTemplate) => {
            startOrder(false);
            setEdit({ kind: "recipe", cake: true, recipeTemplate, forOrder: true });
          }}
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
        <StockBatchSheet initialRecipe={typeof batch === "string" ? batch : undefined} data={data} session={session} close={() => { resumeSale.current = undefined; prepareBatch(false); }}
          buy={() => { resumeSale.current = undefined; sellNow(false); prepareBatch(false); setPage("purchases"); }}
          saved={(sell, productRecipe) => {
            const resume = resumeSale.current;
            resumeSale.current = undefined;
            if (sell && counter && resume) {
              void refresh().then((fresh) => {
                if (fresh) resume(fresh);
                else sellNow(false);
                prepareBatch(false);
              });
              return;
            }
            sellNow(false);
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
        <CounterSaleSheet paused={!!batch} initialProduct={typeof counter === "string" ? counter : undefined} data={data} session={session} close={() => sellNow(false)}
          restock={() => { sellNow(false); setPage("purchases/new"); }}
          prepare={(recipe, resume) => { resumeSale.current = resume; prepareBatch(recipe ?? true); }}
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
            if (currentRevision() !== orderRevision.current) void load();
          }}
          saved={(tab, collection) => {
            setNotice(collection);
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
          back={edit.forOrder ? () => { setEdit(null); startOrder(true); } : undefined}
          close={() => {
            setEdit(null);
            if (editingRecipe && currentRevision() !== recipeRevision.current) void load();
          }}
          continueOrder={(quote) => {
            setEdit(null);
            setTask({ kind: "create", quote });
            if (!quote.input) void load();
          }}
          saved={(next) => {
            setEdit(null);
            if (next) {
              setPage(edit.kind === "link" ? (edit.forOrder ? "order" : "quote") : edit.kind);
              void refresh().then((fresh) => {
                if (!fresh) return;
                const following = afterSave(next, fresh);
                if (following) setEdit((existing) => existing ?? { ...following, forOrder: edit.forOrder, cake: edit.cake });
                else setError("Se guardó el registro. Actualiza para continuar.");
              });
              return;
            }
            if (edit.received) {
              void load();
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
