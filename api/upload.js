// Uploads one photo of a receipt (bon) or transfer proof (tf) to Supabase Storage.
// Body: { kind: "bon" | "tf", ext: "jpg" | "png" | "webp" | "pdf", data: base64 }
import crypto from 'node:crypto';
import { checkPin, requirePost, sb, fail, BUCKET } from './_lib.js';

const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };

export default async function handler(req, res) {
  if (!requirePost(req, res)) return;
  if (!checkPin(req, res)) return;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const kind = body.kind === 'tf' ? 'tf' : body.kind === 'bon' ? 'bon' : null;
    const ext = TYPES[body.ext] ? body.ext : null;
    if (!kind || !ext || typeof body.data !== 'string') return res.status(400).json({ error: 'Data tidak valid' });
    const buf = Buffer.from(body.data, 'base64');
    if (!buf.length) return res.status(400).json({ error: 'File kosong' });
    if (buf.length > 3.3 * 1024 * 1024) return res.status(413).json({ error: 'File terlalu besar' });
    const d = new Date();
    const path = `${kind}/${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
    await sb(`/storage/v1/object/${BUCKET}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': TYPES[ext], 'x-upsert': 'false', 'Cache-Control': 'max-age=31536000' },
      body: buf,
    });
    res.status(200).json({ ok: true, path });
  } catch (e) {
    fail(res, e);
  }
}
