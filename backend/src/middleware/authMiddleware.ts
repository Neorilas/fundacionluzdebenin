import { Request, Response, NextFunction } from 'express';
import { normalizeRole, isFullAdmin, Role } from '../lib/roles';
import { readSession } from '../lib/session';

export interface AuthRequest extends Request {
  adminId?: string;
  adminEmail?: string;
  adminRole?: Role;
}

export async function authMiddleware(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const admin = await readSession(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ error: 'No autorizado. Inicia sesión de nuevo.' });
      return;
    }
    req.adminId = admin.id;
    req.adminEmail = admin.email;
    req.adminRole = normalizeRole(admin.role);
  } catch (err) {
    next(err);
    return;
  }
  next();
}

// Bloquea a usuarios sin acceso completo (p. ej. donations_viewer).
// Debe montarse SIEMPRE después de authMiddleware.
export function requireFullAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!isFullAdmin(req.adminRole)) {
    res.status(403).json({ error: 'Acceso restringido.' });
    return;
  }
  next();
}
