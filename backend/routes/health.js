import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

// GET /api/health — overall service health
router.get('/', (_, res) => {
  res.json({ ok: true, service: 'sparkpretty-backend', time: new Date().toISOString() });
});

// GET /api/health/db — database connectivity check
router.get('/db', async (req, res) => {
  try {
    const state = mongoose.connection.readyState;
    const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
    if (state !== 1) {
      return res.status(503).json({
        ok: false,
        service: 'sparkpretty-backend',
        db: states[state] || 'unknown',
      });
    }
    // Ping the database to confirm it can respond
    await mongoose.connection.db.admin().ping();
    res.json({
      ok: true,
      service: 'sparkpretty-backend',
      db: 'connected',
      host: mongoose.connection.host,
      time: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      ok: false,
      service: 'sparkpretty-backend',
      db: 'error',
      message: err.message,
    });
  }
});

export default router;
