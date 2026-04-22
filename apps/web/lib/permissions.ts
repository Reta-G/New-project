import { SessionUser, UserRole } from './types';

export function isAdmin(role?: UserRole) {
  return role === 'ADMIN';
}

export function isManager(role?: UserRole) {
  return role === 'MANAGER';
}

export function isSales(role?: UserRole) {
  return role === 'SALES';
}

export function canAccessManagerArea(role?: UserRole) {
  return role === 'ADMIN' || role === 'MANAGER';
}

export function canAccessInventory(role?: UserRole) {
  return role === 'ADMIN' || role === 'MANAGER' || role === 'SALES';
}

export function canAccessTeam(role?: UserRole) {
  return role === 'ADMIN';
}

export function visibleNavLinks(role?: UserRole) {
  if (role === 'ADMIN') {
    return [
      '/dashboard',
      '/records',
      '/sales',
      '/inventory',
      '/procurement',
      '/expenses',
      '/logistics',
      '/reports',
      '/team',
    ];
  }

  if (role === 'MANAGER') {
    return [
      '/dashboard',
      '/records',
      '/sales',
      '/inventory',
      '/procurement',
      '/expenses',
      '/logistics',
      '/reports',
    ];
  }

  if (role === 'SALES') {
    return ['/dashboard', '/sales', '/inventory', '/logistics', '/reports'];
  }

  return [];
}

export function roleLabel(user?: SessionUser | null) {
  if (!user) return 'No access';
  if (user.role === 'ADMIN') return 'Admin';
  if (user.role === 'MANAGER') return 'Manager';
  return 'Sales';
}
