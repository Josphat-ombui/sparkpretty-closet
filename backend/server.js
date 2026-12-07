import './config/env.js'; // validates required env vars at startup (fail fast)
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import path from 'path';
import { fileURLToPath } from 'url';
import connectDB from './config/db.js';
import { env } from './config/env.js';
import { requestId } from './middleware/requestId.js';
import { errorHandler, AppError, notFound, asyncHandler } from './middleware/errorHandler.ts';
import { initSentry, sentryRequestHandler, captureException } from './config/sentry.ts';

import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import cartRoutes from './routes/cart.js';
import orderRoutes from './routes/orders.js';
import paymentRoutes from './routes/payments.js';
import adminRoutes from './routes/admin.js';
import newsletterRoutes from './routes/newsletter.js';
import contactRoutes from './routes/contact.js';
import blogRoutes from './routes/blog.js';
import uploadRoutes from './routes/uploads.js';
import siteRoutes from './routes/site.js';
import seoRoutes from './routes/seo.js';
import healthRoutes from './routes/health.js';

// Register all Mongoose models (ensures enterprise models are available)
import './models/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Trust reverse proxy / load balancer (Railway, Vercel edge)
app.set('trust proxy', 1);

// --- Initialize Sentry error tracking ---
initSentry();

// --- Request ID + structured logging ---
app.use(requestId);

// --- Sentry request handler (captures request context for errors) ---
app.use(sentryRequestHandler);

// --- Security middleware ---
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(mongoSanitize());

// --- Rate limiting ---
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api/', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'Too many authentication attempts, please try again later.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// --- Body parsing ---
const corsOrigins = (env.CORS_ORIGIN || '*').split(',').map((s) => s.trim());
app.use(cors({
  origin: (origin, cb) => {
    if (corsOrigins[0] === '*' || !origin || corsOrigins.includes(origin)) return cb(null, true);
    cb(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// --- Static files for uploads ---
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// --- Health check (public, no auth) ---
app.use('/api/health', healthRoutes);

// --- API routes ---
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/site', siteRoutes);

// --- SEO routes (outside /api prefix) ---
app.use('/', seoRoutes);

// --- 404 for unmatched API routes ---
app.use('/api', notFound);

// --- Centralized error handler (must be last) ---
app.use(errorHandler);

const start = async () => {
  await connectDB();
  const server = app.listen(env.PORT, () =>
    console.log(`Server running on port ${env.PORT} (${env.NODE_ENV})`)
  );

  // Graceful shutdown
  const shutdown = (signal) => {
    console.log(`${signal} received. Shutting down gracefully...`);
    server.close(() => {
      console.log('HTTP server closed');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

process.on('unhandledRejection', (err) => {
  console.error(`Unhandled rejection: ${err.message || err}`);
});

start();
