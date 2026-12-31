import { Router, Response } from 'express';
import Stripe from 'stripe';
import prisma from '../../lib/prisma';
import { authMiddleware, AuthRequest } from '../../middleware/authMiddleware';
import { isFullAdmin } from '../../lib/roles';
import { extractConcept, fullNamesByDni } from '../../lib/donorName';
import { fetchSubscriptionSummary, SubscriptionSummary } from '../../lib/subscriptionPayments';

const router = Router();
router.use(authMiddleware);

const PAGE_SIZE = 20;

let _stripe: Stripe | null = null;
function getStripe(): Stripe {
  if (!_stripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error('STRIPE_SECRET_KEY is not configured');
    _stripe = new Stripe(key, { apiVersion: '2026-02-25.clover' });
  }
  return _stripe;
}

// GET /api/admin/donations
// - admin: historial completo con filtros (estado/tipo) y datos del producto.
// - donations_viewer: solo donaciones realizadas (completadas) con
//   nombre, concepto, email, DNI, tipo, importe y fecha.
router.get('/', async (req: AuthRequest, res: Response, next) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const fullAdmin = isFullAdmin(req.adminRole);

    const where: Record<string, unknown> = {};
    if (fullAdmin) {
      const status = req.query.status as string | undefined;
      const type = req.query.type as string | undefined;
      if (status) where.status = status;
      if (type) where.type = type;
    } else {
      // El visor solo ve donaciones efectivamente realizadas.
      where.status = 'completed';
    }

    const [total, rows] = await Promise.all([
      prisma.donation.count({ where }),
      prisma.donation.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: fullAdmin ? { stripeProduct: true } : undefined,
      }),
    ]);

    // El DNI se guarda tal como se escribió: se compara ya normalizado.
    const named = await prisma.donation.findMany({
      where: { donorFullName: { not: null } },
      select: { donorDni: true, donorFullName: true },
    });
    const fullNameOf = fullNamesByDni(named);
    const nameFields = (d: typeof rows[0]) => {
      const donorFullName = fullNameOf(d);
      return { donorFullName, concept: extractConcept(d.donorName, donorFullName) };
    };

    // Para el visor, exponer únicamente los campos permitidos.
    const data = fullAdmin
      ? rows.map((d: typeof rows[0]) => ({ ...d, ...nameFields(d) }))
      : rows.map((d: typeof rows[0]) => ({
          ...nameFields(d),
          id: d.id,
          type: d.type,
          donorName: d.donorName,
          donorEmail: d.donorEmail,
          donorDni: d.donorDni,
          amount: d.amount,
          currency: d.currency,
          createdAt: d.createdAt,
        }));

    res.json({
      data,
      total,
      page,
      pageSize: PAGE_SIZE,
      totalPages: Math.ceil(total / PAGE_SIZE),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/donations/payments?ids=a,b,c
// - admin: total y desglose de cobros de cualquier suscripción.
// - donations_viewer: solo el total, y solo de las completadas.
// Cobros de cada suscripción, leídos de Stripe. Va aparte del listado para que
// un Stripe lento o caído no deje la pantalla sin donaciones: la suscripción
// que no se pueda leer llega como null.
router.get('/payments', async (req: AuthRequest, res: Response, next) => {
  try {
    const fullAdmin = isFullAdmin(req.adminRole);
    const ids = String(req.query.ids ?? '').split(',').filter(Boolean).slice(0, PAGE_SIZE);
    const rows = await prisma.donation.findMany({
      where: {
        id: { in: ids },
        type: 'subscription',
        stripeSubscriptionId: { not: null },
        ...(fullAdmin ? {} : { status: 'completed' }),
      },
      select: { id: true, stripeSubscriptionId: true, stripeCustomerId: true },
    });

    const result: Record<string, SubscriptionSummary | Pick<SubscriptionSummary, 'total'> | null> = {};
    await Promise.all(rows.map(async (d: typeof rows[0]) => {
      try {
        const summary = await fetchSubscriptionSummary(getStripe(), d.stripeSubscriptionId as string, d.stripeCustomerId);
        result[d.id] = fullAdmin ? summary : { total: summary.total };
      } catch (err) {
        console.error(`❌ Could not read Stripe payments for donation ${d.id}:`, (err as Error).message);
        result[d.id] = null;
      }
    }));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
