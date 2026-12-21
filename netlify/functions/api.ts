import express from 'express';
import serverless from 'serverless-http';
import { createApiApp } from '../../server/apiApp';

const apiApp = createApiApp();
const wrapper = express();
wrapper.disable('x-powered-by');

// Normalize Netlify Function rewrite paths so all /api/* routes resolve identically
wrapper.use((req, _res, next) => {
  if (req.url.startsWith('/.netlify/functions/api')) {
    req.url = req.url.replace(/^\/\.netlify\/functions\/api/, '') || '/';
  }
  if (!req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  next();
});

wrapper.use(apiApp);

wrapper.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const message =
      err instanceof Error ? err.message : 'Unexpected server error.';
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    }
  }
);

export const handler = serverless(wrapper);
