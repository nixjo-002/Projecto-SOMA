import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DatabaseService } from '../database.service';
import {
  CatalogController,
  StorefrontController,
} from '../businesses/catalog.controller';
import { SubscriptionGuard } from './subscription.guard';

function check(
  access: string,
  controller: typeof CatalogController | typeof StorefrontController,
  handler: string,
  groupAdmin?: { groupId: string },
) {
  const query = jest.fn().mockResolvedValue({
    rows:
      controller === StorefrontController && access !== 'web'
        ? []
        : [{ access }],
  });
  const guard = new SubscriptionGuard(new Reflector(), {
    getPool: () => ({ query }),
  } as unknown as DatabaseService);
  const ctx = {
    getClass: () => controller,
    getHandler: () =>
      Object.getOwnPropertyDescriptor(controller.prototype, handler)
        ?.value as unknown,
    switchToHttp: () => ({
      getRequest: () => ({
        user: { role: 'user', sub: 'owner' },
        params: { code: 'shop' },
        groupAdmin,
      }),
    }),
  } as unknown as ExecutionContext;
  return guard.canActivate(ctx);
}
it('mantiene la biblioteca y protege la publicación y el catálogo público', async () => {
  await expect(check('business', CatalogController, 'media')).resolves.toBe(
    true,
  );
  await expect(check('business', CatalogController, 'save')).rejects.toThrow(
    'con web',
  );
  await expect(check('off', CatalogController, 'media')).rejects.toThrow(
    'vencido',
  );
  await expect(check('web', CatalogController, 'save')).resolves.toBe(true);
  await expect(check('legacy', CatalogController, 'save')).resolves.toBe(true);
  await expect(check('business', StorefrontController, 'page')).rejects.toThrow(
    'disponible',
  );
  await expect(check('web', StorefrontController, 'address')).resolves.toBe(
    true,
  );
});
it('bloquea al administrador delegado de un grupo suspendido', async () => {
  await expect(
    check('off', CatalogController, 'save', { groupId: 'group' }),
  ).rejects.toThrow('vencido');
});
