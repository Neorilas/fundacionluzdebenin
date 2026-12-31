import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../../lib/prisma';
import { readSession, signSession } from '../../lib/session';
import { countAttempt, forgiveAccount, secondsLocked } from '../../lib/loginThrottle';

const router = Router();

function rejectLocked(res: Response, retryAfter: number): void {
  res.set('Retry-After', String(retryAfter));
  res.status(429).json({ error: 'Demasiados intentos fallidos. Espera antes de volver a intentarlo.', retryAfter });
}

// POST /api/admin/auth/login
router.post('/login', async (req, res, next) => {
  try {
    // JSON only: a form on another website can post here from the admin's browser
    // without a CORS preflight, and its fake attempts would lock the admin out.
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Formato no admitido' });
      return;
    }
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'Email y contraseña requeridos' });
      return;
    }

    const ip = req.ip || 'unknown';
    const locked = secondsLocked(ip);
    if (locked) {
      rejectLocked(res, locked);
      return;
    }
    countAttempt(ip, email);

    const admin = await prisma.adminUser.findUnique({ where: { email } });
    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      const retryAfter = secondsLocked(ip);
      if (retryAfter) rejectLocked(res, retryAfter);
      else res.status(401).json({ error: 'Credenciales incorrectas' });
      return;
    }
    forgiveAccount(ip, email);

    const token = signSession(admin);

    res.json({ token, admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role } });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/auth/logout
router.post('/logout', (_req, res) => {
  res.json({ success: true });
});

// GET /api/admin/auth/me
router.get('/me', async (req, res, next) => {
  try {
    const admin = await readSession(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ error: 'No autorizado' });
      return;
    }
    res.json({ id: admin.id, email: admin.email, name: admin.name, role: admin.role });
  } catch (error) {
    next(error);
  }
});

export default router;
