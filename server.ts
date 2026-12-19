/**
 * Standalone Highline Multiplayer + Web Server (`npm run server` or `npm start`)
 *
 * Serves the Express API, WebSocket multiplayer server (`/ws`), and either Vite dev middleware
 * (development) or the built production bundle in `dist/` (production).
 * Binds `0.0.0.0` so LAN friends can join using the copyable IP:port shown in-game!
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { attachMultiplayerServer } from './server/mpServer';

const PORT = Math.max(1024, Math.min(65535, Number(process.env.MP_PORT || process.env.PORT || 3000)));
const isProd = process.env.NODE_ENV === 'production';

async function main() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const httpServer = http.createServer(app);
  const mp = attachMultiplayerServer(app, httpServer, PORT);

  const distDir = path.resolve(process.cwd(), 'dist');
  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    const status = mp.getStatus();
    console.log('');
    console.log('Highline Multiplayer Server running');
    console.log(`  Port: ${PORT}  |  WebSocket: ws://0.0.0.0:${PORT}${status.wsPath}`);
    console.log(`  Join URLs: ${status.joinAddresses.join('  ,  ')}`);
    console.log('');
  });

  const shutdown = () => {
    mp.close();
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start Highline server:', err);
  process.exit(1);
});
