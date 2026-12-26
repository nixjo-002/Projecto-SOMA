import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { DatabaseService } from '../database.service';
import type { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private db: DatabaseService,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const base = this.reflector.get<string>(PATH_METADATA, ctx.getClass());
    const route = this.reflector.get<string>(PATH_METADATA, ctx.getHandler());
    const { user, params, groupAdmin } = ctx.switchToHttp().getRequest<{
      user?: AuthUser;
      params: Record<string, string>;
      groupAdmin?: { groupId: string };
    }>();
    if (base === 'catalog/:code') {
      const key = route === 'by-address' ? 'a.slug' : 'c.code::text';
      const { rows } = await this.db
        .getPool()
        .query(
          `SELECT 1 FROM business_catalogs c JOIN businesses b ON b.id=c.business_id LEFT JOIN business_catalog_addresses a ON a.business_id=b.id WHERE ${key}=$1 AND soma_access(b.owner_id,'business') IN ('legacy','web') LIMIT 1`,
          [params.code],
        );
      if (!rows.length) throw new NotFoundException('Catálogo no disponible.');
      return true;
    }
    if (user?.role !== 'user') return true;
    const service = groupAdmin
      ? 'group'
      : base === 'businesses/me'
        ? 'business'
        : base === 'personal-management'
          ? 'personal'
          : null;
    if (!service) return true;
    const {
      rows: [{ access }],
    } = await this.db
      .getPool()
      .query<{ access: string }>('SELECT soma_access($1,$2) AS access', [
        groupAdmin?.groupId ?? user.sub,
        service,
      ]);
    if (access === 'off')
      throw new ForbiddenException(
        'Servicio suspendido o vencido. Contacta con SOMA para reactivarlo.',
      );
    if (
      access === 'business' &&
      (route === 'catalog' ||
        route === 'catalog-stats' ||
        route === 'catalog-offer')
    )
      throw new ForbiddenException(
        'Tu plan incluye gestión. Para publicar una página necesitas Mi negocio con web.',
      );
    return true;
  }
}
