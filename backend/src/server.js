require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const pool = require('./config/db');
const { attachAuth } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const catalogRoutes = require('./routes/catalog');
const cartRoutes = require('./routes/cart');
const addressRoutes = require('./routes/addresses');
const orderRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');
const payURoutes = require('./routes/payu');
const billingRoutes = require('./routes/billing');

const app = express();
const isProd = process.env.NODE_ENV === 'production';

// Trust Nginx / reverse proxy IP headers on AWS EC2 for accurate rate limiting
if (isProd) {
  app.set('trust proxy', 1);
}

// 1. Security Headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);

// 2. Strict CORS in production, flexible in local dev




const allowedOrigins = [
  process.env.FRONTEND_URL,
  'https://subhcollection.com',
  'https://www.subhcollection.com',
  ...(!isProd ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : []),
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://secure.payu.in'
].filter(Boolean);



app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server requests (PayU webhooks, curl, Postman) & whitelisted origins
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      if (!isProd) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    exposedHeaders: ['x-cart-session']
  })
);

app.use(express.json({ limit: '5mb' }));

// Handle malformed JSON bodies cleanly
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON request body'
    });
  }
  return next(err);
});

// 3. Rate Limiting (skip health checks and PayU payment callbacks)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 300 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) =>
    req.path === '/health' || req.path.startsWith('/payu'),
  message: {
    success: false,
    message: 'Too many requests, please try again after a few minutes.'
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 25 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.'
  }
});

app.use('/api', apiLimiter);

app.use(attachAuth);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      success: true,
      data: {
        ok: true,
        service: 'subhcollection-backend',
        db: 'connected'
      }
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      message: isProd
        ? 'Database check failed'
        : `Database check failed: ${err.message}`
    });
  }
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', catalogRoutes);
app.use('/api/payu', payURoutes);
app.use('/api/billing', billingRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`
  });
});

// 4. Global Error Handler (hides raw DB/stack messages in production)
app.use((err, req, res, next) => {
  console.error('[API Error]:', err);
  const status = err.statusCode || err.status || 500;
  res.status(status).json({
    success: false,
    message:
      isProd && status >= 500
        ? 'Something went wrong on our server. Please try again.'
        : err.message || 'Internal server error'
  });
});

const port = Number(process.env.PORT || 5000);
app.listen(port, '0.0.0.0', () => {
  console.log(`Subh Collection API running on http://localhost:${port}`);
});