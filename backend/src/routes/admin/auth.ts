import { Router } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../../lib/prisma';
import { readSession, signSession } from '../../lib/session';

const router = Router();

// POST /api/admin/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'Email y contraseña requeridos' });
      return;
    }

    const admin = await prisma.adminUser.findUnique({ where: { email } });
    if (!admin) {
      res.status(401).json({ error: 'Credenciales incorrectas' });
      return;
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Credenciales incorrectas' });
      return;
    }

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
