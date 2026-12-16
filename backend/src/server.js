require('dotenv').config();
const express = require('express');
const cors = require('cors');
const pool = require('./config/db');
const { attachAuth } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const catalogRoutes = require('./routes/catalog');
const cartRoutes = require('./routes/cart');
const addressRoutes = require('./routes/addresses');
const orderRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');
const payURoutes = require('./routes/payu');
const billingRoutes =  require('./routes/billing')

const app = express();

const allowedOrigins = [
  process.env.FRONTEND_URL,
  'https://subhcollection.com',
  'https://www.subhcollection.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
].filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
    exposedHeaders: ['x-cart-session']
  })
);

app.use(express.json({ limit: '5mb' }));

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON request body'
    });
  }
  return next(err);
});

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
      message: `Database check failed: ${err.message}`
    });
  }
});

app.use('/api/auth', authRoutes);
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

app.use((err, req, res, next) => {
  console.error('[API Error]:', err);
  const status = err.statusCode || err.status || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Internal server error'
  });
});

const port = Number(process.env.PORT || 5000);
app.listen(port, '0.0.0.0', () => {
  console.log(`Subh Collection API running on http://localhost:${port}`);
});