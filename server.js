'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const ENV_FILE = path.join(ROOT, '.env.local');

function loadLocalEnv() {
    if (!fs.existsSync(ENV_FILE)) return;
    for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
        if (!match || match[1].startsWith('#') || process.env[match[1]]) continue;
        let value = match[2];
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        process.env[match[1]] = value;
    }
}

loadLocalEnv();

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2'
};

function sendJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

async function readJson(req) {
    let raw = '';
    for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > 1024 * 1024) {
            const error = new Error('Request body is too large.');
            error.status = 413;
            throw error;
        }
    }
    if (!raw) return {};
    try {
        return JSON.parse(raw);
    } catch {
        const error = new Error('Invalid JSON request body.');
        error.status = 400;
        throw error;
    }
}

function requireSupabase(res) {
    if (SUPABASE_URL && SUPABASE_KEY) return true;
    sendJson(res, 503, { message: 'Supabase is not configured. Check .env.local.' });
    return false;
}

async function callSupabase(apiPath, { method = 'GET', body, accessToken } = {}) {
    const response = await fetch(`${SUPABASE_URL}${apiPath}`, {
        method,
        headers: {
            apikey: SUPABASE_KEY,
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const responseText = await response.text();
    let data = null;
    try { data = responseText ? JSON.parse(responseText) : null; }
    catch { data = { message: responseText }; }
    return { status: response.status, data };
}

async function handleApi(req, res, url) {
    if (!requireSupabase(res)) return;

    if (url.pathname === '/api/products' && req.method === 'GET') {
        const query = '/rest/v1/products?select=source_id,name,category,category_name,price,description,image_path,tag&is_active=eq.true&order=source_id.asc';
        const result = await callSupabase(query);
        return sendJson(res, result.status, result.data);
    }

    const authRoutes = {
        '/api/auth/signup': '/auth/v1/signup',
        '/api/auth/signin': '/auth/v1/token?grant_type=password',
        '/api/auth/refresh': '/auth/v1/token?grant_type=refresh_token',
        '/api/auth/signout': '/auth/v1/logout'
    };

    if (authRoutes[url.pathname] && req.method === 'POST') {
        const body = url.pathname === '/api/auth/signout' ? undefined : await readJson(req);
        const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
        const result = await callSupabase(authRoutes[url.pathname], {
            method: 'POST',
            body,
            accessToken: token
        });
        return sendJson(res, result.status, result.data);
    }

    if (url.pathname === '/api/orders' && req.method === 'POST') {
        const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
        if (!token) return sendJson(res, 401, { message: 'Sign in to place an order.' });
        const body = await readJson(req);
        const items = body.items;
        if (!Array.isArray(items) || items.length < 1 || items.length > 100 || items.some(item =>
            !Number.isInteger(item.source_id) || !Number.isInteger(item.quantity) || item.quantity < 1
        )) {
            return sendJson(res, 400, { message: 'Invalid order items.' });
        }
        const result = await callSupabase('/rest/v1/rpc/place_order', {
            method: 'POST',
            accessToken: token,
            body: { p_items: items }
        });
        return sendJson(res, result.status, result.data);
    }

    return sendJson(res, 404, { message: 'API route not found.' });
}

async function serveStatic(req, res, url) {
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); }
    catch { return sendJson(res, 400, { message: 'Invalid URL path.' }); }
    if (pathname === '/') pathname = '/index.html';

    const filePath = path.resolve(ROOT, `.${pathname}`);
    const relative = path.relative(ROOT, filePath);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
        return sendJson(res, 403, { message: 'Forbidden.' });
    }
    const normalized = relative.replace(/\\/g, '/');
    if (normalized.split('/').some(part => part.startsWith('.')) ||
        ['server.js', 'package.json'].includes(normalized)) {
        return sendJson(res, 404, { message: 'Not found.' });
    }

    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()];
    if (!contentType) return sendJson(res, 404, { message: 'Not found.' });
    try {
        const content = await fs.promises.readFile(filePath);
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
    } catch {
        sendJson(res, 404, { message: 'Not found.' });
    }
}

const server = http.createServer(async (req, res) => {
    try {
        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            return sendJson(res, 405, { message: 'Method not allowed.' });
        }
        return await serveStatic(req, res, url);
    } catch (error) {
        if (!res.headersSent) sendJson(res, error.status || 502, { message: error.message || 'Server error.' });
        else res.end();
    }
});

server.listen(PORT, () => {
    console.log(`SimpleStore running at http://localhost:${PORT}`);
});