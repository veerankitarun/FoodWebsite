import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createDatabase } from './db.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3001);
const dbPath = path.resolve(process.cwd(), 'data', 'foodstore.db');
const db = createDatabase(dbPath);
const app = createApp(db);

const storefrontDist = path.resolve(process.cwd(), 'dist', 'storefront');
const adminDist = path.resolve(process.cwd(), 'dist', 'admin');

function isAdminHost(req) {
  const host = String(req.hostname || req.headers.host || '').toLowerCase();
  return host.startsWith('admin.');
}

// Serve separated Admin bundle on admin.* subdomain (recommended production routing)
// and also mount /admin fallback for single-host local testing.
if (fs.existsSync(adminDist)) {
  const adminStatic = express.static(adminDist, {
    setHeaders: (res) => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store');
    },
  });

  app.use((req, res, next) => {
    if (
      isAdminHost(req) &&
      !req.path.startsWith('/api') &&
      !req.path.startsWith('/uploads')
    ) {
      return adminStatic(req, res, () => {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Cache-Control', 'no-store');
        res.sendFile(path.join(adminDist, 'index.html'));
      });
    }
    next();
  });

  app.use('/admin', (req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    next();
  }, adminStatic);

  app.get(['/admin', '/admin/*'], (_req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path.join(adminDist, 'index.html'));
  });
}

// Serve separated Storefront bundle (zero admin code shipped to customers)
if (fs.existsSync(storefrontDist)) {
  app.use(express.static(storefrontDist));
  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/uploads') ||
      req.path.startsWith('/admin')
    ) {
      return next();
    }
    res.sendFile(path.join(storefrontDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Amma's Pantry API & Host Router listening on http://localhost:${PORT}`);
});
