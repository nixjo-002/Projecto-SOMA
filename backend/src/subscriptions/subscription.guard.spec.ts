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

it('exige administrador, titular explícito y permiso web en cada operación delegada', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const query = jest.fn().mockResolvedValue({ rows: [{ access: 'business' }] });
  const guard = new SubscriptionGuard(new Reflector(), {
    getPool: () => ({ query }),
  } as unknown as DatabaseService);
  const run = (role: string, businessOwner?: string) =>
    guard.canActivate({
      getClass: () => CatalogController,
      // Nest lee los metadatos del método original, sin invocarlo.
      getHandler: () => Reflect.get(CatalogController.prototype, 'save'),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { role, sub: 'actor' },
          params: { businessOwner },
        }),
      }),
    } as unknown as ExecutionContext);
  await expect(run('user', id)).rejects.toThrow();
  await expect(run('admin')).rejects.toThrow();
  await expect(run('admin', 'invalid')).rejects.toThrow();
  expect(query).not.toHaveBeenCalled();
  await expect(run('admin', id)).rejects.toThrow('con web');
  expect(query).toHaveBeenCalledWith(expect.stringContaining('soma_access'), [
    id,
  ]);
  query.mockResolvedValueOnce({ rows: [] });
  await expect(run('admin', id)).rejects.toThrow('vencido');
  query.mockResolvedValueOnce({ rows: [{ access: 'web' }] });
  await expect(run('admin', id)).resolves.toBe(true);
});
