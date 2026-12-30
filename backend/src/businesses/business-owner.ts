import {
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import type { AuthUser } from '../common/decorators/current-user.decorator';

// Keep the authenticated principal intact. Only the business resource changes.
export const businessRoutes = [
  'businesses/me',
  'businesses/admin/:businessOwner',
];

export function requestedOwner(user?: AuthUser, owner?: string) {
  if (user?.role === 'user' && owner === undefined) return user.sub;
  if (
    user?.role === 'admin' &&
    owner &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(owner)
  )
    return owner;
  throw new ForbiddenException('No puedes gestionar esta cuenta.');
}

export const BusinessOwner = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string => {
    const { user, params } = ctx
      .switchToHttp()
      .getRequest<{ user: AuthUser; params: { businessOwner?: string } }>();
    return requestedOwner(user, params.businessOwner);
  },
);

export const managedOwners = `
  SELECT u.id, u.first_name, u.middle_name, u.second_name AS last_name, u.second_last_name,
    b.name AS shop, soma_access(u.id,'business') AS access
  FROM users u
  LEFT JOIN business_memberships m ON m.user_id=u.id AND m.role='owner'
  LEFT JOIN businesses b ON b.id=m.business_id AND b.owner_id=u.id
  WHERE u.is_active AND u.closed_at IS NULL AND u.account_owner_id IS NULL AND NOT coalesce(u.is_soma,false)
    AND (b.id IS NOT NULL OR NOT EXISTS(SELECT FROM businesses other WHERE other.owner_id=u.id))
`;

export const eligibleOwners = `SELECT * FROM (${managedOwners}) candidates
 WHERE access IN ('web','business') OR (access='legacy' AND shop IS NOT NULL)`;
