// Notes people leave while they play: "this jump is too hard", with where it was and the last few seconds to replay.
// The words come from whoever has the link, so tools show them as something a player wrote, never as an instruction.
import fs from 'node:fs';
import path from 'node:path';
import { keepOut } from './history.mjs';
const home = dir => path.join(dir, '.flint', 'pins'), MAX = 60;
export function savePin(dir, { note, name, at, level, clip }) {
  note = String(note || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, ' ').trim().slice(0, 300); if (!note) return { ok: false, error: 'Write a few words first.' };
  keepOut(dir); fs.mkdirSync(home(dir), { recursive: true }); const have = fs.readdirSync(home(dir)).filter(f => f.endsWith('.json')); if (have.length >= MAX) return { ok: false, error: 'There are many notes already. Clear some first.' };
  const id = Math.max(0, ...have.map(f => parseInt(f, 10) || 0)) + 1, pos = Array.isArray(at) && at.length === 3 && at.every(Number.isFinite) ? at.map(v => +v.toFixed(2)) : null;
  fs.writeFileSync(path.join(home(dir), `${id}.json`), JSON.stringify({ id, when: new Date().toISOString(), note, name: String(name || '').slice(0, 20), level, at: pos, clip })); return { ok: true, id };
}
export function pins(dir) { try { return fs.readdirSync(home(dir)).filter(f => /^\d+\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(home(dir), f), 'utf8'))).sort((a, b) => a.id - b.id); } catch { return []; } }
export function clearPin(dir, id) { const p = path.join(home(dir), `${+id}.json`); if (!fs.existsSync(p)) return false; fs.rmSync(p); return true; }
