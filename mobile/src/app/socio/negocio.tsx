import { CashPanel } from "../../business/CashPanel";
import { CatalogPanel } from "../../business/CatalogPanel";
import { InsightsPanel } from "../../business/InsightsPanel";
import { Inventory } from "../../business/InventoryPanel";
import { Agenda, Customers } from "../../business/Agenda";
import { OrderSheet, type Task } from "../../business/OrderSheet";
import { openOrder, when } from "../../business/orders";
import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Image, Text, View, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { brand } from "../../brand";
import { api, type Session } from "../../api";
import { useSession } from "../../sessionContext";
import { Hero, Card, Screen, Eyebrow, s, useGroupPage } from "../../member/ui";
import Tap from "../../components/Tap";
import { PrimaryButton, GhostButton, FormError } from "../../member/finance/kit";
import { Editor, type Edit } from "../../business/Editor";
import { money, offerLabel, portions, latest, recipeName, type Workshop } from "../../business/model";

function Photo({ session, id }: { session: Session; id: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true;
    api<{ photo: string }>("business/products/" + id + "/photo", session)
      .then(({ photo }) => {
        if (live) setUrl("data:image/jpeg;base64," + photo);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id, session]);
  return url ? (
    <Image style={{ width: "100%", height: 180, borderRadius: 16 }} source={{ uri: url }} />
  ) : null;
}
const tabs = [
  { key: "order", label: "Pedidos" },
  { key: "customer", label: "Clientes" },
  { key: "offer", label: "Insumos" },
  { key: "recipe", label: "Recetas" },
  { key: "product", label: "Productos" },
  { key: "quote", label: "Cotizaciones" },
  { key: "stock", label: "Inventario" },
  { key: "insights", label: "Resultados" },
  { key: "cash", label: "Caja" },
];
function Business({ session }: { session: Session }) {
  const [task, setTask] = useState<Task | null>(null);
  const [data, setData] = useState<Workshop | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [recipeHistory, showRecipes] = useState(false);
  const [productHistory, showProducts] = useState(false);
  const recipes = latest(data?.recipes ?? []);
  const products = latest(data?.products ?? []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { page, setPage, scrollRef } = useGroupPage();
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api<Workshop | { shop: null }>("business", session);
      setData(result.shop ? (result as Workshop) : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el negocio.");
    } finally {
      setLoading(false);
    }
  }, [session]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const upcoming = data?.orders?.find(openOrder);
  const section =
    page === "results" ? (upcoming ? "order" : data?.products.length ? "product" : "offer") : page;
  return (
    <SafeAreaView edges={["bottom", "left", "right"]} style={s.screen}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Mi negocio",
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
              <Eyebrow light>Mi negocio</Eyebrow>
              <Text style={[s.title, { color: "white", fontSize: 28 }]}>¿Cuánto te cuesta producir?</Text>
              <Text style={s.heroText}>Compara proveedores y calcula cuánto cobrar por tu trabajo.</Text>
            </Hero>
            <Card>
              <Text style={s.label}>De la receta al precio</Text>
              <Text style={s.text}>
                1. Anota cuánto cuesta cada insumo.{"\n"}2. Define cantidades y tiempo por tanda.{"\n"}3. Crea
                productos y cotiza sin afectar tus ahorros.
              </Text>
              <PrimaryButton label="Empezar" onPress={() => setEdit({ kind: "shop" })} />
            </Card>
          </>
        )}
        {data && (
          <>
            <Hero>
              <Eyebrow light>Mi negocio</Eyebrow>
              <Text style={[s.title, { color: "white", fontSize: 26 }]}>{data.shop.name}</Text>
              <Text style={s.heroText}>
                {recipes.length} {recipes.length === 1 ? "receta" : "recetas"} · {products.length}{" "}
                {products.length === 1 ? "producto" : "productos"}
              </Text>
              {upcoming && <Text style={s.heroText}>Próxima entrega {when(upcoming.delivery)}</Text>}
            </Hero>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(data.localCatalog
                ? [...tabs, { key: "catalog", label: "Catálogo y solicitudes" }]
                : tabs
              ).map((t) => (
                <Tap
                  key={t.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: section === t.key }}
                  onPress={() => setPage(t.key)}
                  style={{
                    flexBasis: "45%",
                    flexGrow: 1,
                    minHeight: 46,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: section === t.key ? brand.goldWash : "white",
                    borderWidth: 1,
                    borderColor: section === t.key ? brand.gold : brand.line,
                    borderRadius: 16,
                  }}
                >
                  <Text style={[s.label, { color: brand.forest }]}>{t.label}</Text>
                </Tap>
              ))}
            </View>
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
              <CatalogPanel data={data} session={session} open={setTask} />
            )}
            {section === "stock" && <Inventory data={data} session={session} refresh={load} />}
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
                {data.offers.map((o) => (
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
                ))}
              </>
            )}
            {section === "recipe" && (
              <>
                {data.offers.length ? (
                  <PrimaryButton label="Nueva receta" onPress={() => setEdit({ kind: "recipe" })} />
                ) : (
                  <GhostButton label="Registra un insumo primero" onPress={() => setPage("offer")} />
                )}
                {data.recipes.length > recipes.length && (
                  <GhostButton
                    label={recipeHistory ? "Ocultar versiones anteriores" : "Ver versiones anteriores"}
                    onPress={() => showRecipes(!recipeHistory)}
                  />
                )}
                {(recipeHistory ? data.recipes : recipes).map((r) => (
                  <Card key={r.id}>
                    <Eyebrow>
                      Versión {r.revision} · {recipes.includes(r) ? "Actual" : "Anterior"}
                    </Eyebrow>
                    <Text style={s.title}>{r.name}</Text>
                    <Text style={s.label}>
                      {portions(r.portions)} · {r.active + r.waiting} min
                      {r.components?.length ? " + subrecetas" : ""}
                    </Text>
                    {r.ingredients.map((i, j) => (
                      <Text key={j} style={s.text}>
                        {i.quantity} {i.unit} · {i.name} ({i.supplier})
                        {i.waste ? " · Merma " + i.waste + " %" : ""}
                      </Text>
                    ))}
                    {r.components?.map((part) => (
                      <Text key={part.recipe} style={s.text}>
                        {portions(part.quantity)} de {recipeName(data.recipes, part.recipe)}
                      </Text>
                    ))}
                    <Text style={s.small}>
                      {r.active} min a {money(r.hourly)}/h · {r.waiting} min de espera · Extras{" "}
                      {money(r.extras)}
                    </Text>
                    {!!r.steps && <Text style={s.text}>{r.steps}</Text>}
                    {recipes.includes(r) && (
                      <GhostButton
                        label="Editar receta"
                        onPress={() => setEdit({ kind: "recipe", original: r })}
                      />
                    )}
                    <GhostButton
                      label="Crear producto"
                      onPress={() => setEdit({ kind: "product", recipe: r.id })}
                    />
                  </Card>
                ))}
              </>
            )}
            {section === "product" && (
              <>
                <PrimaryButton label="Nuevo producto" onPress={() => setEdit({ kind: "product" })} />
                {data.products.length > products.length && (
                  <GhostButton
                    label={productHistory ? "Ocultar versiones anteriores" : "Ver versiones anteriores"}
                    onPress={() => showProducts(!productHistory)}
                  />
                )}
                {(productHistory ? data.products : products).map((p) => (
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
                      <Text style={s.fine}>
                        Hay una versión más reciente de la receta. Esta ficha conserva su versión.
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
                ))}
              </>
            )}
            {section === "quote" && (
              <>
                <PrimaryButton label="Elegir producto para cotizar" onPress={() => setPage("product")} />
                <Text style={s.small}>
                  Últimas 50 cotizaciones. Los costos se conservan al cambiar de proveedor.
                </Text>
                {data.quotes.map((quote) => {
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
                      <Text style={s.label}>
                        Venta {money(q.sale)} · Resultado {money(q.profit)}
                      </Text>
                      <GhostButton
                        label="Ver desglose"
                        onPress={() => setEdit({ kind: "quote", history: q })}
                      />
                      <PrimaryButton
                        label={order ? "Ver pedido" : "Crear pedido"}
                        onPress={() => setTask(order ? { kind: "detail", order } : { kind: "create", quote })}
                      />
                    </Card>
                  );
                })}
              </>
            )}
          </>
        )}
      </Screen>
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
            setPage(edit.kind === "shop" ? "offer" : edit.kind === "link" ? "product" : edit.kind);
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
