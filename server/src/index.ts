import path from 'path';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../server/.env') });

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import agentRoutes from './routes/agent';
import hospitalRoutes from './routes/hospital';
import adminRoutes from './routes/admin';
import reportsRoutes from './routes/reports';
import authRoutes from './routes/auth';
import appointmentsRoutes from './routes/appointments';
import journeyRoutes from './routes/journey';
import patientsRoutes from './routes/patients';
import ttsRoutes from './routes/tts';
import queueRoutes from './routes/queue';
import http from 'http';
import { WebSocketServer } from 'ws';
import { registerRealtimeListener } from './services/queueService';
import { checkDatabaseHealth, disconnectDatabase } from './lib/prisma';

import rateLimit from 'express-rate-limit';

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3001;

// General API rate limiter (1000 requests per 15 min per IP)
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP. Please try again later.' }
});

// Auth limiter for authentication & password recovery (500 requests per 15 min per IP)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again after 15 minutes.' }
});

// Security & middleware
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "blob:"],
      mediaSrc: ["'self'", "data:", "blob:", "https://translate.google.com"],
      connectSrc: ["'self'", "http://localhost:*", "ws://localhost:*", "http://127.0.0.1:*", "ws://127.0.0.1:*", "http://localhost:5173", "http://localhost:5174", "http://localhost:3001", "ws://localhost:3001"]
    }
  }
}));

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (curl, server-to-server, mobile apps)
    if (!origin) return callback(null, true);
    // Allow local dev origins in non-production
    if (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    const allowedOrigins = (process.env.CLIENT_URL || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    if (process.env.VERCEL_URL) {
      allowedOrigins.push(`https://${process.env.VERCEL_URL}`);
    }
    if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
      allowedOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
    }
    if (allowedOrigins.includes(origin) || (process.env.VERCEL && /\.vercel\.app$/.test(origin))) {
      return callback(null, true);
    }
    return callback(new Error(`CORS policy denied access for origin: ${origin}`), false);
  },
  credentials: true
}));

app.use(globalLimiter);
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check with live PostgreSQL connectivity probe
const healthCheck = async (_req: express.Request, res: express.Response) => {
  const db = await checkDatabaseHealth();
  res.status(db.ok ? 200 : 503).json({
    status: db.ok ? 'ok' : 'degraded',
    service: 'MediGuide AI Backend',
    hospital: 'NovaCare Multispeciality Hospital',
    database: db.ok ? 'postgresql (connected)' : `postgresql (error: ${db.error})`,
    dbLatencyMs: db.latencyMs,
    mode: process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY ? 'LIVE AI' : 'DEMO (Mock AI)',
    timestamp: new Date().toISOString()
  });
};

app.get('/health', healthCheck);
app.get('/api/health', healthCheck);

// Routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/hospital', hospitalRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/appointments', appointmentsRoutes);
app.use('/api/journey', journeyRoutes);
app.use('/api/patients', patientsRoutes);
app.use('/api/tts', ttsRoutes);
app.use('/api/queue', queueRoutes);

// WebSocket Server initialization (only for persistent non-serverless processes)
if (!process.env.VERCEL) {
  const wss = new WebSocketServer({ server, path: '/ws/queue' });

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'WS_CONNECTED', timestamp: new Date().toISOString() }));
  });

  // Forward realtime queue events to all connected WebSocket clients
  registerRealtimeListener((event) => {
    const payload = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === 1) { // OPEN
        client.send(payload);
      }
    }
  });
}

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Error handler (including strict CORS rejection)
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err.message?.includes('CORS policy')) {
    return res.status(403).json({ error: 'CORS origin not allowed' });
  }
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

if (!process.env.VERCEL) {
  const httpServer = server.listen(PORT, () => {
    console.log(`\n🏥 MediGuide AI Server running on http://localhost:${PORT}`);
    console.log(`🗄️ Database: PostgreSQL via Prisma ORM`);
    console.log(`📡 Real-Time Queue: WebSocket at ws://localhost:${PORT}/ws/queue & SSE at /api/queue/stream`);
    console.log(`🏨 Hospital: NovaCare Multispeciality Hospital\n`);
  });

  const gracefulShutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

export default app;
