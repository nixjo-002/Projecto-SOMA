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
// proveedores — `supply`, `receive` — siguen en la app).
const WRITES = new Set(['', 'status', 'collections', 'preview', 'produce', 'finish', 'sale-payment', 'sale-status', 'sale-receipt', 'purchase', 'discard', 'minimum']);

export function backendBusinessPath(method: string, path: string[] | undefined): string | null {
  const parts = path ?? [];
  if (parts.length > 1) return null;
  const route = parts[0] ?? '';
  const allowed = method === 'GET' ? READS : method === 'POST' ? WRITES : null;
  if (!allowed?.has(route)) return null;
  return '/businesses/me' + (route ? '/' + route : '');
}
