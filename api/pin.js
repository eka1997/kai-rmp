// Checks the PIN sent in the x-pin header.
import { checkPin, requirePost } from './_lib.js';

export default function handler(req, res) {
  if (!requirePost(req, res)) return;
  if (!checkPin(req, res)) return;
  res.status(200).json({ ok: true });
}
