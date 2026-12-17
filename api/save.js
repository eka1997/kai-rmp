// All writes go through here, after the PIN check, using the service-role key.
import { checkPin, requirePost, sb, removeFiles, fail } from './_lib.js';

const str = (v, max) => String(v ?? '').slice(0, max);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
const paths = (a) => (Array.isArray(a) ? a.filter((p) => typeof p === 'string' && /^(bon|tf)\/[\w\-./]+$/.test(p) && !p.includes('..')).slice(0, 30) : []);
const uuid = (v) => (/^[0-9a-f-]{36}$/i.test(String(v || '')) ? String(v) : null);

const TABLES = {
  bahan: {
    pk: 'id',
    clean: (r) => {
      const o = {
        no: Math.trunc(num(r.no)), nama: str(r.nama, 200).trim(), harga: num(r.harga), qty: num(r.qty),
        tanggal: date(r.tanggal), ket: str(r.ket, 500), bon: paths(r.bon), tf: paths(r.tf),
      };
      if (r.satuan !== undefined) o.satuan = str(r.satuan, 20).trim();
      if (uuid(r.id)) o.id = r.id;
      if (!o.nama) throw Object.assign(new Error('Nama barang wajib diisi'), { status: 400 });
      return o;
    },
    key: (id) => uuid(id),
  },
  upah: {
    pk: 'tanggal',
    clean: (r) => {
      const t = date(r.tanggal);
      if (!t) throw Object.assign(new Error('Tanggal wajib diisi'), { status: 400 });
      const gaji = {};
      for (const [k, v] of Object.entries(r.gaji || {}).slice(0, 30)) { const n = num(v); if (n) gaji[str(k, 60)] = n; }
      return { tanggal: t, gaji, ket: str(r.ket, 500) };
    },
    key: (id) => date(id),
  },
  config: {
    pk: 'id',
    clean: (r) => ({
      id: 1, modal: num(r.modal), mulai: date(r.mulai),
      pekerja: Array.isArray(r.pekerja) ? r.pekerja.map((p) => str(p, 60).trim()).filter(Boolean).slice(0, 30) : [],
    }),
    key: () => 1,
  },
};

// If the "satuan" column has not been added yet, retry without it.
async function sbWrite(path, init) {
  try { return await sb(path, init); }
  catch (e) {
    if (!/satuan/i.test(e.message) || typeof init.body !== 'string') throw e;
    const strip = (o) => { const c = { ...o }; delete c.satuan; return c; };
    const b = JSON.parse(init.body);
    return sb(path, { ...init, body: JSON.stringify(Array.isArray(b) ? b.map(strip) : strip(b)) });
  }
}

export default async function handler(req, res) {
  if (!requirePost(req, res)) return;
  if (!checkPin(req, res)) return;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { table, op } = body;

    if (op === 'rmfiles') { await removeFiles(body.files); return res.status(200).json({ ok: true }); }

    if (op === 'cekmany' && (table === 'bahan' || table === 'upah')) {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map((x) => (table === 'bahan' ? uuid(x) : date(x))).filter(Boolean).slice(0, 2000);
      if (!ids.length) return res.status(400).json({ error: 'Tidak ada data' });
      const col = table === 'bahan' ? 'id' : 'tanggal';
      for (let i = 0; i < ids.length; i += 200) {
        await sb(`/rest/v1/${table}?${col}=in.(${ids.slice(i, i + 200).join(',')})`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ cek: !!body.cek }),
        });
      }
      return res.status(200).json({ ok: true, count: ids.length });
    }

    if (op === 'cek' && (table === 'bahan' || table === 'upah')) {
      const id = table === 'bahan' ? uuid(body.id) : date(body.id);
      if (!id) return res.status(400).json({ error: 'ID tidak valid' });
      await sb(`/rest/v1/${table}?${table === 'bahan' ? 'id' : 'tanggal'}=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ cek: !!body.cek }),
      });
      return res.status(200).json({ ok: true });
    }

    const T = TABLES[table];
    if (!T) return res.status(400).json({ error: 'Tabel tidak dikenal' });

    if (op === 'insert' && table === 'bahan') {
      const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, 100).map((r) => { const c = T.clean(r); delete c.id; return c; });
      if (!rows.length) return res.status(400).json({ error: 'Tidak ada item' });
      await sbWrite('/rest/v1/bahan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(rows),
      });
      return res.status(200).json({ ok: true, count: rows.length });
    }

    if (op === 'upsert') {
      const row = T.clean(body.row || {});
      const r = await sbWrite(`/rest/v1/${table}?on_conflict=${T.pk}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(row),
      });
      const saved = await r.json();
      if (table === 'bahan') await removeFiles(body.files).catch((e) => console.error(e));
      return res.status(200).json({ ok: true, row: saved[0] });
    }

    if (op === 'delete') {
      const id = T.key(body.id);
      if (id == null) return res.status(400).json({ error: 'ID tidak valid' });
      await sb(`/rest/v1/${table}?${T.pk}=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (table === 'bahan') await removeFiles(body.files).catch((e) => console.error(e));
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Operasi tidak dikenal' });
  } catch (e) {
    if (e.status === 400) return res.status(400).json({ error: e.message });
    return fail(res, e);
  }
}
