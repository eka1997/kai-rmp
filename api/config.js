// Public config for the browser: Supabase URL and the anon (read-only) key.
import { env } from './_lib.js';

export default function handler(req, res) {
  const { url, anon } = env();
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ url, anon });
}
