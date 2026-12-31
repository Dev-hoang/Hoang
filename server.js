'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { decodeQuantumJobId, isUuid } = require('./src/decoder');
const { resolveEvent } = require('./src/events');

const PORT = Number(process.env.PORT || 3000);
const QUANTUM_BASE = (process.env.QUANTUM_BASE_URL || 'https://api.quantumonyx.cc').replace(/\/$/, '');
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const CACHE_TTL_MS = Math.max(0, Number(process.env.CACHE_TTL_SECONDS || 10)) * 1000;
const REQUEST_TIMEOUT_MS = Math.max(1000, Number(process.env.REQUEST_TIMEOUT_MS || 12000));
const cache = new Map();

function send(res, status, data, headers = {}) {
  const body = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': typeof data === 'string' ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(body);
}

function basicAuth(req) {
  if (!ADMIN_PASSWORD) return false;
  const header = req.headers.authorization || '';
  if (!header.startsWith('Basic ')) return false;
  let decoded;
  try { decoded = Buffer.from(header.slice(6), 'base64').toString('utf8'); } catch { return false; }
  const split = decoded.indexOf(':');
  if (split < 0) return false;
  const user = decoded.slice(0, split);
  const password = decoded.slice(split + 1);
  return user === ADMIN_USER && password === ADMIN_PASSWORD;
}

function requireAdmin(req, res) {
  if (!ADMIN_PASSWORD) {
    send(res, 503, { error: 'Admin is locked. Set a strong ADMIN_PASSWORD environment variable.' });
    return false;
  }
  if (!basicAuth(req)) {
    send(res, 401, { error: 'Authentication required.' }, { 'WWW-Authenticate': 'Basic realm="Hoang.xyz Admin", charset="UTF-8"' });
    return false;
  }
  return true;
}

function extractRows(payload, eventKey) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return null;
  const candidates = [
    payload[eventKey],
    payload[eventKey.toLowerCase()],
    payload.data,
    payload.servers,
    payload.events,
  ];
  for (const value of candidates) {
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') {
      if (Array.isArray(value.data)) return value.data;
      if (Array.isArray(value.servers)) return value.servers;
    }
  }
  return null;
}

async function fetchQuantum(event) {
  const now = Date.now();
  const cached = cache.get(event.key);
  if (cached && now - cached.at < CACHE_TTL_MS) return { ...cached.value, cached: true };

  const url = `${QUANTUM_BASE}/api/logs/${encodeURIComponent(event.route)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'Hoang.xyz-API/1.0' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const error = new Error(`QuantumOnyx returned HTTP ${response.status}`);
    error.status = 502;
    throw error;
  }

  let payload;
  try { payload = await response.json(); }
  catch {
    const error = new Error('QuantumOnyx returned invalid JSON.');
    error.status = 502;
    throw error;
  }

  const rows = extractRows(payload, event.route);
  if (!rows) {
    const error = new Error('Unexpected QuantumOnyx response format; expected an event array.');
    error.status = 502;
    throw error;
  }

  const servers = [];
  let rejected = 0;
  for (const row of rows) {
    if (!row || typeof row !== 'object') { rejected++; continue; }
    const raw = row.jobId ?? row.jobid;
    if (typeof raw !== 'string') { rejected++; continue; }
    const decoded = decodeQuantumJobId(raw);
    if (!decoded || !isUuid(decoded)) { rejected++; continue; }
    // Preserve every upstream field, but publish the decoded, canonical JobId.
    servers.push({ ...row, jobId: decoded, jobid: decoded });
  }

  const result = {
    success: true,
    api: 'Hoang.xyz',
    source: 'QuantumOnyx',
    event: event.key,
    count: servers.length,
    rejected,
    servers,
    updatedAt: new Date().toISOString(),
    cached: false,
  };
  cache.set(event.key, { at: now, value: result });
  return result;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === 'GET' && pathname === '/') {
    return send(res, 200, '<!doctype html><meta charset="utf-8"><title>Hoang.xyz API</title><h1>Hoang.xyz API</h1><p>QuantumOnyx event proxy with JobId decoding.</p><p>Endpoint: <code>/API/name=mirage</code></p><p>Admin: <a href="/Admin">/Admin</a></p>');
  }

  if (req.method === 'GET' && pathname === '/Admin') {
    if (!requireAdmin(req, res)) return;
    const html = fs.readFileSync(path.join(__dirname, 'public', 'admin.html'), 'utf8');
    return send(res, 200, html);
  }

  if (req.method === 'GET' && pathname === '/Admin/status') {
    if (!requireAdmin(req, res)) return;
    return send(res, 200, {
      success: true,
      service: 'Hoang.xyz API',
      upstream: QUANTUM_BASE,
      cacheTtlSeconds: CACHE_TTL_MS / 1000,
      cachedEvents: [...cache.keys()],
      supportedEvents: require('./src/events').listEvents(),
    });
  }

  if (req.method === 'GET' && pathname.startsWith('/API/name=')) {
    const name = pathname.slice('/API/name='.length).trim();
    if (!name || name.length > 80) return send(res, 400, { success: false, error: 'Invalid event name.' });
    const event = resolveEvent(name);
    if (!event) return send(res, 404, { success: false, error: 'Unsupported event name.', supportedEvents: require('./src/events').listEvents() });
    try {
      const result = await fetchQuantum(event);
      return send(res, 200, result, { 'Access-Control-Allow-Origin': '*' });
    } catch (error) {
      return send(res, error.status || 502, { success: false, api: 'Hoang.xyz', source: 'QuantumOnyx', event: event.key, error: error.message });
    }
  }

  if (req.method === 'OPTIONS' && pathname.startsWith('/API/')) {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    });
    return res.end();
  }

  return send(res, 404, { success: false, error: 'Not found.' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Hoang.xyz API listening on port ${PORT}`);
  console.log(`Quantum upstream: ${QUANTUM_BASE}`);
  console.log(`Admin password configured: ${Boolean(ADMIN_PASSWORD)}`);
});
