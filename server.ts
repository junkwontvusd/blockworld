import 'dotenv/config';
import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { MultiplayerServer } from './server/multiplayer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getLocalLanIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    const entries = nets[name];
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  const httpServer = http.createServer(app);
  const mpServer = new MultiplayerServer(httpServer);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: mpServer.getActiveRoomsSummary().length });
  });

  app.get('/api/network-info', (_req, res) => {
    const ips = getLocalLanIps();
    res.json({
      port: PORT,
      localUrl: `http://localhost:${PORT}`,
      lanUrls: ips.map((ip) => `http://${ip}:${PORT}`),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: mpServer.getActiveRoomsSummary() });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    const lan = getLocalLanIps();
    console.log(`Block World server running at http://localhost:${PORT}`);
    if (lan.length > 0) {
      console.log(`LAN multiplayer URL: ${lan.map((ip) => `http://${ip}:${PORT}`).join(', ')}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start Block World server:', err);
  process.exit(1);
});
