import { expect, it } from 'vitest';
import { groupNavigationOrder } from './groupNavigationOrder';

it('migra el orden guardado sin duplicar reportes ni perder módulos nuevos', () => {
  expect(groupNavigationOrder('["resumen","pagos","reportes","distribucion"]'))
    .toEqual(['reportes', 'pagos', 'miembros', 'capital', 'configuracion']);
});

it('usa el orden inicial para otro grupo sin preferencias o con datos dañados', () => {
  for (const value of [null, 'mal', '{}']) expect(groupNavigationOrder(value)).toEqual(groupNavigationOrder());
});
