/**
 * Ruta del backend para `/api/user/business/<ruta>`: «Mi negocio» del propio socio va a
 * `/businesses/me/<ruta>`, que el backend resuelve con la sesión (`@Roles('user')`).
 * Lista cerrada, como el pasaje de la app (`mobileGateway.ts` → `business/*`): la web solo
 * abre lo que ya dibuja. Devuelve null para cualquier otra ruta o método.
 */
const READS = new Set(['', 'summary']);
// Crear el negocio, avanzar un pedido, registrar un cobro o una devolución, y preparar un
// pedido con el inventario: calcular el consumo (`preview`), iniciar (`produce`) y cerrar con el
// costo real (`finish`, que con `confirm: false` solo calcula). Una venta de varios productos se
// cobra (`sale-payment`), se entrega o cancela (`sale-status`) y muestra su comprobante
// (`sale-receipt`) entera; crearla (`sale-book`) sigue en la app, desde el catálogo. Inventario:
// registrar una compra, dar de baja un lote y fijar el mínimo de un insumo (las órdenes a
// proveedores — `supply`, `receive` — siguen en la app). Insumos y recetas: registrar un precio
// (`offers`) y guardar una versión de receta (`recipes`). Productos y cotizaciones: guardar una
// versión de producto (`products`), vincularle una receta (`products/<id>/link`) y calcular o
// guardar una cotización (`quotes`). De la Caja solo se abre el abono a la cuenta de un proveedor
// (`cash` con `kind: 'payment'`, ver businessBodyAllowed); lo demás de la Caja sigue en la app.
const WRITES = new Set(['', 'status', 'collections', 'preview', 'produce', 'finish', 'sale-payment', 'sale-status', 'sale-receipt', 'purchase', 'discard', 'minimum', 'offers', 'recipes', 'products', 'quotes', 'customers', 'orders', 'reschedule', 'supply', 'receive', 'supplier', 'contact', 'cash']);
// Lecturas de una receta (su foto y el costo de una tanda o de las tandas que cubren N porciones)
// y de un producto (su foto).
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ITEM_READ = new RegExp(`^(?:recipes/${UUID}/(?:photo|cost(?:/[1-9]\\d{0,4})?)|products/${UUID}/photo)$`);
const ITEM_WRITE = new RegExp(`^products/${UUID}/link$`);

/** Del cuerpo de `cash` solo pasa un abono a una cuenta por pagar; el resto de rutas no se mira. */
export function businessBodyAllowed(path: string[] | undefined, body: string): boolean {
  if ((path ?? []).join('/') !== 'cash') return true;
  try {
    const parsed = JSON.parse(body) as { kind?: unknown; bill?: unknown };
    return parsed.kind === 'payment' && Number.isInteger(parsed.bill);
  } catch {
    return false;
  }
}

export function backendBusinessPath(method: string, path: string[] | undefined): string | null {
  const parts = path ?? [];
  const joined = parts.join('/');
  if ((method === 'GET' && ITEM_READ.test(joined)) || (method === 'POST' && ITEM_WRITE.test(joined))) return '/businesses/me/' + joined;
  if (parts.length > 1) return null;
  const route = parts[0] ?? '';
  const allowed = method === 'GET' ? READS : method === 'POST' ? WRITES : null;
  if (!allowed?.has(route)) return null;
  return '/businesses/me' + (route ? '/' + route : '');
}
