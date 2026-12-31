import express from 'express';
import cors from 'cors';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

// Public routes
import projectsPublic from './routes/public/projects';
import blogPublic from './routes/public/blog';
import pagesPublic from './routes/public/pages';
import settingsPublic from './routes/public/settings';
import contactPublic from './routes/public/contact';
import stripeWebhook from './routes/public/stripeWebhook';
import stripePublic from './routes/public/stripe';
import campaignsPublic from './routes/public/campaigns';
import newsletterPublic from './routes/public/newsletter';
import faqsPublic from './routes/public/faqs';
import llmsPublic from './routes/public/llms';
import santoLeadPublic from './routes/public/santoLead';

// Admin routes
import authAdmin from './routes/admin/auth';
import projectsAdmin from './routes/admin/projects';
import blogAdmin from './routes/admin/blog';
import pagesAdmin from './routes/admin/pages';
import contactsAdmin from './routes/admin/contacts';
import settingsAdmin from './routes/admin/settings';
import uploadAdmin from './routes/admin/upload';
import stripeAdmin from './routes/admin/stripe';
import campaignsAdmin from './routes/admin/campaigns';
import translateAdmin from './routes/admin/translate';
import usersAdmin from './routes/admin/users';
import dashboardAdmin from './routes/admin/dashboard';
import faqsAdmin from './routes/admin/faqs';
import santoLeadsAdmin from './routes/admin/santoLeads';
import categoriesAdmin from './routes/admin/categories';
import subscribersAdmin from './routes/admin/subscribers';
import donationsAdmin from './routes/admin/donations';

import { authMiddleware, requireFullAdmin } from './middleware/authMiddleware';
import { errorHandler } from './middleware/errorHandler';
import { imageOptimizer } from './middleware/imageOptimizer';
import { startScheduler } from './lib/scheduler';

const app = express();
const PORT = process.env.PORT || 3001;

// Behind the shared Caddy: req.ip is the visitor's IP, not the proxy's. The
// login lockout counts by it; without this, one visitor would lock everyone out.
app.set('trust proxy', 1);

// IMPORTANT: Stripe webhook must be mounted BEFORE express.json()
// because it needs the raw body for signature verification
app.use('/api/stripe/webhook', stripeWebhook);

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000', 'http://localhost:5173'],
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve uploaded images (with on-the-fly optimization when ?w= is present)
const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
app.use('/uploads', imageOptimizer, express.static(uploadDir));

// Serve admin panel (React SPA built in admin/dist)
const adminDistPath = path.join(__dirname, '../admin/dist');
app.use('/admin', express.static(adminDistPath));
app.get(['/admin', '/admin/', '/admin/*'], (_req, res) => {
  res.sendFile(path.join(adminDistPath, 'index.html'));
});

// Public API routes
app.use('/api/projects', projectsPublic);
app.use('/api/blog', blogPublic);
app.use('/api/pages', pagesPublic);
app.use('/api/settings', settingsPublic);
app.use('/api/contact', contactPublic);
app.use('/api/stripe', stripePublic);
app.use('/api/campaigns', campaignsPublic);
app.use('/api/newsletter', newsletterPublic);
app.use('/api/faqs', faqsPublic);
app.use('/api/llms.txt', llmsPublic);
app.use('/api/santo-lead', santoLeadPublic);

// Admin API routes
// Login abierto (sin rol). El resto de rutas, salvo donaciones, exigen rol
// admin completo; el visor de donaciones (donations_viewer) solo accede a
// /api/admin/auth y /api/admin/donations.
app.use('/api/admin/auth', authAdmin);
app.use('/api/admin/donations', donationsAdmin);

const fullAdminOnly = [authMiddleware, requireFullAdmin];
app.use('/api/admin/projects', fullAdminOnly, projectsAdmin);
app.use('/api/admin/blog', fullAdminOnly, blogAdmin);
app.use('/api/admin/pages', fullAdminOnly, pagesAdmin);
app.use('/api/admin/contacts', fullAdminOnly, contactsAdmin);
app.use('/api/admin/settings', fullAdminOnly, settingsAdmin);
app.use('/api/admin/upload', fullAdminOnly, uploadAdmin);
app.use('/api/admin/stripe', fullAdminOnly, stripeAdmin);
app.use('/api/admin/campaigns', fullAdminOnly, campaignsAdmin);
app.use('/api/admin/translate', fullAdminOnly, translateAdmin);
app.use('/api/admin/users', fullAdminOnly, usersAdmin);
app.use('/api/admin/dashboard', fullAdminOnly, dashboardAdmin);
app.use('/api/admin/faqs', fullAdminOnly, faqsAdmin);
app.use('/api/admin/blog-categories', fullAdminOnly, categoriesAdmin);
app.use('/api/admin/santo-leads', fullAdminOnly, santoLeadsAdmin);
app.use('/api/admin/subscribers', fullAdminOnly, subscribersAdmin);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', commit: process.env.GIT_COMMIT || 'dev', timestamp: new Date().toISOString() });
});

// Error handler (must be last)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`\n🚀 Backend API running at http://localhost:${PORT}`);
  console.log(`📊 Admin panel: http://localhost:${PORT}/admin`);
  console.log(`🔗 API health: http://localhost:${PORT}/api/health`);
  startScheduler();
});

export default app;
