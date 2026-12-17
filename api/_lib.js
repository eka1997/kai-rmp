// Shared helpers for the API routes. Files starting with "_" are not exposed as routes by Vercel.
import crypto from 'node:crypto';

export const env = () => ({
  url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''),
  anon: process.env.SUPABASE_ANON_KEY || '',
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  pin: String(process.env.APP_PIN || '').trim().replace(/^["']|["']$/g, '').trim(),
});

export const BUCKET = 'bukti';

// Simple in-memory throttle for wrong PIN attempts (per warm function instance).
const fails = new Map();
const ipOf = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';

export function checkPin(req, res) {
  const { pin } = env();
  if (!pin) { res.status(500).json({ error: 'APP_PIN belum diatur di Vercel' }); return false; }
  const ip = ipOf(req);
  const f = fails.get(ip);
  if (f && f.n >= 8 && Date.now() - f.t < 10 * 60 * 1000) { res.status(429).json({ error: 'Terlalu banyak percobaan' }); return false; }
  const given = String(req.headers['x-pin'] || '').trim();
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(pin).digest();
  if (!given || !crypto.timingSafeEqual(a, b)) {
    fails.set(ip, { n: (f && Date.now() - f.t < 10 * 60 * 1000 ? f.n : 0) + 1, t: Date.now() });
    res.status(401).json({ error: 'PIN salah' });
    return false;
  }
  fails.delete(ip);
  return true;
}

export function requirePost(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).json({ error: 'Method not allowed' }); return false; }
  return true;
}

export async function sb(path, init = {}) {
  const { url, service } = env();
  if (!url || !service) throw Object.assign(new Error('Supabase belum diatur di Vercel'), { status: 500 });
  const r = await fetch(url + path, {
    ...init,
    headers: { apikey: service, Authorization: `Bearer ${service}`, ...(init.headers || {}) },
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw Object.assign(new Error(`Supabase ${r.status}: ${t.slice(0, 300)}`), { status: 502 });
  }
  return r;
}

export async function removeFiles(paths) {
  const list = (paths || []).filter((p) => typeof p === 'string' && /^(bon|tf)\/[\w\-./]+$/.test(p) && !p.includes('..'));
  if (!list.length) return;
  await sb(`/storage/v1/object/${BUCKET}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: list }),
  });
}

export function fail(res, e) {
  console.error(e);
  res.status(e.status || 500).json({ error: e.status === 500 ? e.message : 'Gagal menghubungi database' });
}
