import SomaDialog from "../../components/SomaDialog";
import { CashPanel } from "../../business/CashPanel";
import { CatalogPanel } from "../../business/CatalogPanel";
import { InsightsPanel } from "../../business/InsightsPanel";
import { Inventory } from "../../business/InventoryPanel";
import { Agenda, Customers } from "../../business/Agenda";
import { OrderSheet, type Task } from "../../business/OrderSheet";
import { Browse } from "../../business/Browse";
import { BusinessHome, Directory } from "../../business/BusinessHome";
import { sections } from "../../business/navigation";
import { SomaMascot } from "../../components/SomaMascot";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, useRef, useMemo } from "react";
import { BackHandler, Image, Text, View, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { brand } from "../../brand";
import { api, type Session } from "../../api";
import { useSession } from "../../sessionContext";
import { Hero, Card, Screen, Eyebrow, s, useGroupPage } from "../../member/ui";
import Tap from "../../components/Tap";
import { PrimaryButton, GhostButton, FormError, Sheet } from "../../member/finance/kit";
import { Editor, type Edit } from "../../business/Editor";
import { money, offerLabel, portions, latest, recipeName, type Workshop } from "../../business/model";

function Photo({ session, id }: { session: Session; id: string }) {
  const [url, setUrl] = useState("");
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    api<{ photo: string }>("business/products/" + id + "/photo", session)
      .then(({ photo }) => {
        if (live) setUrl("data:image/jpeg;base64," + photo);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [id, session, attempt]);
  if (failed)
    return (
      <GhostButton
        label="Reintentar cargar foto"
        onPress={() => {
          fail(false);
          retry(attempt + 1);
        }}
      />
    );
  return url ? (
    <Image
      accessibilityLabel="Foto del producto"
      style={{ width: "100%", height: 180, borderRadius: 16 }}
      source={{ uri: url }}
    />
  ) : (
    <View style={{ height: 180, justifyContent: "center", backgroundColor: brand.paper, borderRadius: 16 }}>
      <ActivityIndicator color={brand.forest} accessibilityLabel="Cargando foto" />
    </View>
  );
}
function Business({ session }: { session: Session }) {
  const [task, setTask] = useState<Task | null>(null);
  const [data, setData] = useState<Workshop | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [recipeHistory, showRecipes] = useState(false);
  const [productHistory, showProducts] = useState(false);
  const recipes = useMemo(() => latest(data?.recipes ?? []), [data]);
  const products = useMemo(() => latest(data?.products ?? []), [data]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { page, setPage, scrollRef } = useGroupPage();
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
  const loadId = useRef(0);
  const load = useCallback(async () => {
    if (editing.current) return;
    const request = ++loadId.current;
    setLoading(true);
    setError("");
    try {
      const result = await api<Workshop | { shop: null }>("business", session);
      if (request !== loadId.current || editing.current) return;
      setData(result.shop ? (result as Workshop) : null);
    } catch (e) {
      if (request !== loadId.current) return;
      setError(e instanceof Error ? e.message : "No se pudo cargar el negocio.");
    } finally {
      if (request === loadId.current) setLoading(false);
    }
  }, [session]);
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
      .find(([key]) => key === page);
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
          title: section === "catalog" ? "Catálogo" : (active?.[1] ?? "Mi negocio"),
          headerBackVisible: !active,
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
            : undefined,
          headerRight: active
            ? () => (
                <Tap
                  accessibilityLabel="Cambiar sección"
                  accessibilityRole="button"
                  style={{ minWidth: 48, minHeight: 48, justifyContent: "center", alignItems: "center" }}
                  onPress={() => toggleMenu(true)}
                >
                  <Ionicons name="grid-outline" color="white" size={23} />
                </Tap>
              )
            : undefined,
          headerStyle: { backgroundColor: brand.forestDeep },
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
                1. Anota cuánto cuesta cada insumo.{"\n"}2. Define cantidades y tiempo por tanda.{"\n"}3. Crea
                productos y cotiza sin afectar tus ahorros.
              </Text>
              <PrimaryButton label="Crear mi negocio" onPress={() => setEdit({ kind: "shop" })} />
            </Card>
          </>
        )}
        {data && (
          <>
            {!section && <BusinessHome data={data} go={setPage} open={setTask} />}
            {section === "cash" && data.cash && (
              <CashPanel
                data={data}
                book={data.cash}
                session={session}
                reload={load}
                orders={() => setPage("order")}
              />
            )}
            {section === "insights" && (
              <InsightsPanel data={data} session={session} inventory={() => setPage("stock")} />
            )}
            {section === "catalog" && data.localCatalog && (
              <CatalogPanel onEditing={onEditing} data={data} session={session} open={setTask} />
            )}
            {section === "stock" && (
              <Inventory addOffer={() => setPage("offer")} data={data} session={session} refresh={load} />
            )}
            {section === "order" && <Agenda data={data} open={setTask} choose={() => setPage("quote")} />}
            {section === "customer" && <Customers data={data} open={setTask} />}
            {section === "offer" && (
              <>
                <PrimaryButton label="Registrar precio" onPress={() => setEdit({ kind: "offer" })} />
                {!data.offers.length && (
                  <Text style={s.text}>
                    Comienza por un ingrediente. Registra varias ofertas para comparar el precio por kilo,
                    litro o unidad.
                  </Text>
                )}
                <Browse
                  items={data.offers}
                  hint="Buscar insumo o proveedor"
                  label={(o) => o.name + " " + o.supplier}
                >
                  {(o) => (
                    <Card key={o.id}>
                      <Text style={s.title}>{o.name}</Text>
                      <Text style={s.text}>{offerLabel(o)}</Text>
                      <Text style={s.small}>
                        Registrado el {new Date(o.created_at).toLocaleDateString("es-EC")}
                      </Text>
                      <GhostButton
                        label="Otra oferta"
                        onPress={() => setEdit({ kind: "offer", ingredient: o.name })}
                      />
                    </Card>
                  )}
                </Browse>
              </>
            )}
            {section === "recipe" && (
              <>
                {data.offers.length ? (
                  <PrimaryButton label="Nueva receta" onPress={() => setEdit({ kind: "recipe" })} />
                ) : (
                  <GhostButton label="Registra un insumo primero" onPress={() => setPage("offer")} />
                )}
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
                        <Text style={[s.title, { flex: 1 }]}>{p.name}</Text>
                        <Text style={s.amount}>{money(p.price)}</Text>
                      </View>
                      <Text style={s.text}>
                        {recipeName(data.recipes, p.recipe)} · {portions(p.portions)}
                      </Text>
                      {p.recipe && !recipes.some((r) => r.id === p.recipe) && (
                        <Text
                          style={[
                            s.small,
                            { backgroundColor: brand.goldWash, padding: 12, borderRadius: 12 },
                          ]}
                        >
                          Hay una receta más reciente. Este producto sigue usando la versión indicada.
                        </Text>
                      )}
                      {products.includes(p) && (
                        <GhostButton
                          label="Editar producto"
                          onPress={() => setEdit({ kind: "product", product: p })}
                        />
                      )}
                      {p.recipe ? (
                        <GhostButton label="Cotizar" onPress={() => setEdit({ kind: "quote", product: p })} />
                      ) : !products.includes(p) ? null : recipes.length ? (
                        <GhostButton
                          label="Vincular receta"
                          onPress={() => setEdit({ kind: "link", product: p })}
                        />
                      ) : (
                        <GhostButton label="Ir a recetas" onPress={() => setPage("recipe")} />
                      )}
                    </Card>
                  )}
                </Browse>
              </>
            )}
            {section === "quote" && (
              <>
                <PrimaryButton label="Elegir producto para cotizar" onPress={() => setPage("product")} />
                <Text style={s.small}>
                  {data.quotes.length
                    ? "Últimas 50 cotizaciones. Los costos se conservan al cambiar de proveedor."
                    : "Elige un producto con receta y guarda el cálculo para convertirlo en pedido."}
                </Text>
                <Browse
                  items={data.quotes}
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
                        <Text style={s.title}>
                          {q.quantity} × {q.product.name}
                        </Text>
                        <Text style={s.text}>
                          Venta {money(q.sale)} · Costo {money(q.cost)}
                        </Text>
                        <View
                          style={[
                            s.row,
                            {
                              padding: 10,
                              borderRadius: 12,
                              backgroundColor: q.profit < 0 ? brand.goldWash : brand.paper,
                            },
                          ]}
                        >
                          <Ionicons
                            name={
                              q.profit < 0
                                ? "warning-outline"
                                : q.profit > 0
                                  ? "trending-up-outline"
                                  : "remove-outline"
                            }
                            color={brand.forest}
                            size={21}
                          />
                          <Text style={[s.label, { flex: 1 }]}>
                            {q.profit < 0
                              ? "Pérdida prevista de " + money(-q.profit)
                              : q.profit > 0
                                ? "Ganancia prevista de " + money(q.profit)
                                : "El precio solo cubre el costo"}
                          </Text>
                        </View>
                        <GhostButton
                          label="Ver desglose"
                          onPress={() => setEdit({ kind: "quote", history: q })}
                        />
                        <PrimaryButton
                          label={order ? "Ver pedido" : "Crear pedido"}
                          onPress={() =>
                            setTask(
                              order?.cart
                                ? { kind: "sale", cart: order.cart }
                                : order
                                  ? { kind: "detail", order }
                                  : { kind: "create", quote },
                            )
                          }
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
      {menu && data && (
        <Sheet visible title="Mi negocio" subtitle={data.shop.name} onClose={() => toggleMenu(false)}>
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
      {task && data && (
        <OrderSheet
          open={setTask}
          task={task}
          session={session}
          data={data}
          close={() => {
            setTask(null);
            void load();
          }}
          saved={(tab) => {
            setTask(null);
            setPage(tab);
            void load();
          }}
        />
      )}
      {edit && (
        <Editor
          edit={edit}
          session={session}
          data={data}
          close={() => setEdit(null)}
          saved={() => {
            setEdit(null);
            const firstStep =
              edit.kind === "shop" ||
              (!data?.orders.length &&
                !data?.quotes.length &&
                ((edit.kind === "offer" && !data?.offers.length) ||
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

function RecipeCard({
  recipe: r,
  data,
  current,
  edit,
}: {
  recipe: Workshop["recipes"][number];
  data: Workshop;
  current: boolean;
  edit: (e: Edit) => void;
}) {
  const [details, show] = useState(false);
  return (
    <Card>
      <Eyebrow>
        Versión {r.revision} · {current ? "Actual" : "Anterior"}
      </Eyebrow>
      <Text style={s.title}>{r.name}</Text>
      <Text style={s.label}>
        {portions(r.portions)} · {r.active + r.waiting} min
        {r.components?.length ? " + subrecetas" : ""}
      </Text>
      <GhostButton
        label={details ? "Ocultar preparación" : "Ver ingredientes y preparación"}
        onPress={() => show(!details)}
      />
      {details && (
        <>
          {r.ingredients.map((i, j) => (
            <Text key={j} style={s.text}>
              {i.quantity} {i.unit} · {i.name} ({i.supplier}){i.waste ? " · Merma " + i.waste + " %" : ""}
            </Text>
          ))}
          {r.components?.map((part) => (
            <Text key={part.recipe} style={s.text}>
              {portions(part.quantity)} de {recipeName(data.recipes, part.recipe)}
            </Text>
          ))}
          <Text style={s.small}>
            {r.active} min a {money(r.hourly)}/h · {r.waiting} min de espera · Extras {money(r.extras)}
          </Text>
          {!!r.steps && <Text style={s.text}>{r.steps}</Text>}
        </>
      )}
      {current && <GhostButton label="Editar receta" onPress={() => edit({ kind: "recipe", original: r })} />}
      <GhostButton label="Crear producto" onPress={() => edit({ kind: "product", recipe: r.id })} />
    </Card>
  );
}
