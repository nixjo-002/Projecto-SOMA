/**
 * Ruta del backend para `/api/user/business/<ruta>`: «Mi negocio» del propio socio va a
 * `/businesses/me/<ruta>`, que el backend resuelve con la sesión (`@Roles('user')`).
 * Lista cerrada, como el pasaje de la app (`mobileGateway.ts` → `business/*`): la web solo
 * abre lo que ya dibuja. Devuelve null para cualquier otra ruta o método.
 */
const READS = new Set(['', 'summary', 'catalog']);
// Crear el negocio, avanzar un pedido, registrar un cobro o una devolución, y preparar un
// pedido con el inventario: calcular el consumo (`preview`), iniciar (`produce`) y cerrar con el
// costo real (`finish`, que con `confirm: false` solo calcula). Una venta de varios productos se
// cobra (`sale-payment`), se entrega o cancela (`sale-status`) y muestra su comprobante
// (`sale-receipt`) entera; se crea desde la bandeja del catálogo (`sale-book`). Inventario:
// registrar una compra, dar de baja un lote y fijar el mínimo de un insumo (las órdenes a
// proveedores — `supply`, `receive` — siguen en la app). Insumos y recetas: registrar un precio
// (`offers`) y guardar una versión de receta (`recipes`). Productos y cotizaciones: guardar una
// versión de producto (`products`), vincularle una receta (`products/<id>/link`) y calcular o
// guardar una cotización (`quotes`), la caja (`cash`) y el informe del mes (`insights/AAAA-MM`).
// Presencia digital: leer y guardar la tienda (`catalog`), su biblioteca de imágenes
// (`catalog-media`, `catalog-image`), sus métricas (`catalog-stats`) y la rentabilidad de una
// promoción (`catalog-offer`). El backend solo la abre con
// SOMA_LOCAL_CATALOG=1 (piloto local). Bandeja: cotizar o archivar una solicitud (`review`) y
// preparar y confirmar una venta conjunta (`sale-preview`, `sale-book`). Fecha de pago acordada
// de un pedido o una venta (`payment-due`).
const WRITES = new Set(['', 'status', 'collections', 'preview', 'produce', 'finish', 'sale-payment', 'sale-status', 'sale-receipt', 'purchase', 'discard', 'minimum', 'offers', 'recipes', 'products', 'quotes', 'customers', 'orders', 'reschedule', 'supply', 'receive', 'supplier', 'contact', 'cash', 'link-expense', 'counter-cart', 'stock-batch', 'catalog', 'catalog-media', 'catalog-image', 'catalog-stats', 'catalog-offer', 'review', 'sale-preview', 'sale-book', 'payment-due']);
// Lecturas de una receta (su foto y el costo de una tanda o de las tandas que cubren N porciones)
// y de un producto (su foto).
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ITEM_READ = new RegExp(`^(?:recipes/${UUID}/(?:photo|cost(?:/[1-9]\\d{0,4})?)|products/${UUID}/photo|insights/20\\d{2}-(?:0[1-9]|1[0-2]))$`);
const ITEM_WRITE = new RegExp(`^products/${UUID}/link$`);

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
