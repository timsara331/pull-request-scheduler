import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import prsRouter from './routes/prs.js';
import schedulesRouter from './routes/schedules.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(): express.Application {
  const app = express();
  app.use(express.json());

  // API routes
  app.use('/api/prs', prsRouter);
  app.use('/api/schedules', schedulesRouter);

  // Serve the static SPA — resolve correctly from both src/ (tsx) and dist/ (tsc)
  const staticDir = path.resolve(__dirname, 'static');
  app.use(express.static(staticDir));

  // Fallback to index.html for SPA routing
  app.get('*', (_req, res) => {
    res.sendFile(path.join(staticDir, 'index.html'));
  });

  return app;
}

export function startServer(port: number): Promise<void> {
  return new Promise((resolve) => {
    const app = createApp();
    app.listen(port, () => {
      console.log(`PRR web server running at http://localhost:${port}`);
      resolve();
    });
  });
}
