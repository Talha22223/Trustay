import { getStayService } from '@/server/container';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { extractBearerToken } from '@/server/http/auth-context';
import { verifyAdminApiKey } from '@/server/security/tokens';

export type RbacRole = 'super_admin' | 'ops_staff' | 'det_operator';

export type RbacPermission =
  | 'bookings:create'
  | 'ops:pipeline:read'
  | 'ops:guest:verify'
  | 'ops:reception:approve'
  | 'ops:keyless:mark'
  | 'ops:pdf:generate'
  | 'ops:maintenance:manage'
  | 'cms:units:read'
  | 'cms:units:write'
  | 'det:read'
  | 'det:mark_registered'
  | 'admin:settings:read'
  | 'admin:settings:write'
  | 'admin:retention:purge'
  | 'admin:workers:run'
  | 'admin:staff_session:issue';

export interface AuthenticatedActor {
  role: RbacRole;
  actorId: string;
  permissions: readonly RbacPermission[];
}

const ROLE_PERMISSIONS: Record<RbacRole, readonly RbacPermission[]> = {
  super_admin: [
    'bookings:create',
    'ops:pipeline:read',
    'ops:guest:verify',
    'ops:reception:approve',
    'ops:keyless:mark',
    'ops:pdf:generate',
    'ops:maintenance:manage',
    'cms:units:read',
    'cms:units:write',
    'det:read',
    'det:mark_registered',
    'admin:settings:read',
    'admin:settings:write',
    'admin:retention:purge',
    'admin:workers:run',
    'admin:staff_session:issue',
  ],
  ops_staff: [
    'ops:pipeline:read',
    'ops:guest:verify',
    'ops:reception:approve',
    'ops:keyless:mark',
    'ops:pdf:generate',
    'ops:maintenance:manage',
    'cms:units:read',
    'cms:units:write',
    'det:read',
    'det:mark_registered',
    'admin:settings:read',
  ],
  det_operator: ['det:read', 'det:mark_registered'],
};

export async function authenticateStaffOrAdmin(
  request: Request
): Promise<AuthenticatedActor> {
  const adminKey = request.headers.get('x-admin-api-key');
  if (adminKey !== null) {
    verifyAdminApiKey(adminKey);
    const staffEmail = request.headers.get('x-staff-email')?.trim().toLowerCase();
    return {
      role: 'super_admin',
      actorId: staffEmail || 'super-admin',
      permissions: ROLE_PERMISSIONS.super_admin,
    };
  }

  const bearer = extractBearerToken(request);
  if (bearer) {
    const claims = await getStayService().verifyActiveStaffToken(bearer);
    const role: RbacRole =
      claims.scope === 'ops_admin' ? 'ops_staff' : 'det_operator';
    return {
      role,
      actorId: claims.sub,
      permissions: ROLE_PERMISSIONS[role],
    };
  }

  throw new AppError(
    ERROR_CODES.UNAUTHORIZED,
    'Staff Bearer token or X-Admin-Api-Key is required.',
    401
  );
}

export async function requireRbacPermission(
  request: Request,
  permission: RbacPermission
): Promise<AuthenticatedActor> {
  const actor = await authenticateStaffOrAdmin(request);
  if (!actor.permissions.includes(permission)) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      `Role '${actor.role}' is not permitted to perform '${permission}'.`,
      403,
      { role: actor.role, requiredPermission: permission }
    );
  }
  return actor;
}
