#!/usr/bin/env node
// flint game <command>. Also runs by itself: node flint/node/cli.mjs <command> [folder] [options]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HELP = `Flint game core

  new <folder> [--view third|side|top] [--name "..."]   start a game that already plays
  serve [folder] [--port 5190] [--host 0.0.0.0]         play it with friends; changes show up as you make them
  check [folder] [--play] [--save] [--json]             check it; --play lets the tester play it to the end
  look [folder] [--level L] [--at x,z] [--out f.png]    draw a picture without a screen
  build [folder] [--out f.html]                         one HTML file to share
  history [folder] [--id N]     undo [folder] [--id N]  what changed, and a way back
  pins [folder] [--clear N]                             notes players left
  mcp [folder]                                          tools for an AI agent, over stdio
  tribecode-starter <folder>                            a starter folder for TribeCode's templates
  guide                                                 the whole engine on one page
`;
export async function main(argv) {
  const [cmd, ...rest] = argv, o = {}, pos = []; for (let i = 0; i < rest.length; i++) { const a = rest[i]; if (a.startsWith('--')) { const k = a.slice(2); o[k] = rest[i + 1] !== undefined && !rest[i + 1].startsWith('--') && !['play', 'save', 'json', 'no-engine'].includes(k) ? rest[++i] : true; } else pos.push(a); }
  const dir = () => { const d = path.resolve(pos[0] || '.'); if (!fs.existsSync(path.join(d, 'game.json'))) throw new Error(`${d} is not a game folder: it has no game.json.`); return d; };
  const show = p => `${p.level === 'error' ? 'ERROR' : 'look'}  ${p.where}: ${p.msg}${p.fix ? `  (${p.fix})` : ''}`;
  switch (cmd) {
    case 'new': { if (!pos[0]) throw new Error('Say where: new my-game'); const { newGame } = await import('./new.mjs'), r = newGame(path.resolve(pos[0]), { view: o.view, name: typeof o.name === 'string' ? o.name : undefined, engine: !o['no-engine'] }); console.log(`Made "${r.name}" in ${r.dir}\nNext: ${o['no-engine'] ? 'flint game serve' : 'node flint/node/cli.mjs serve'}`); return 0; }
    case 'serve': { const { serve } = await import('./serve.mjs'); let s; try { s = await serve({ dir: dir(), port: +(o.port || 5190), host: o.host, log: console.log }); } catch (e) { if (e.problems) { console.error(e.problems.map(show).join('\n')); return 1; } if (e.code === 'EADDRINUSE') throw new Error(`Port ${o.port || 5190} is in use. Pick another with --port.`); throw e; } console.log(`Play:   ${s.url}\nBuild:  ${s.buildUrl}   (this link can change the game; share only the first)`); return new Promise(ok => process.on('SIGINT', () => s.close().then(() => ok(0)))); }
    case 'check': { const { check, tell } = await import('./check.mjs'), d = dir(), r = await check(d, { play: !!(o.play || o.save) }); if (o.save && r.play?.won) { fs.mkdirSync(path.join(d, 'replays'), { recursive: true }); fs.writeFileSync(path.join(d, 'replays', 'tester.json'), JSON.stringify(r.replay)); } delete r.replay; console.log(o.json ? JSON.stringify(r) : tell(r)); return r.ok ? 0 : 1; }
    case 'look': { const { tools } = await import('./mcp.mjs'), r = await tools(dir()).call('game_look', { level: o.level, at: typeof o.at === 'string' ? o.at.split(',').map(Number) : undefined, yaw: o.yaw && +o.yaw, pitch: o.pitch && +o.pitch, zoom: o.zoom && +o.zoom, run: o.run, second: o.second && +o.second }); if (r.isError) throw new Error(r.content[0].text); const f = path.resolve(typeof o.out === 'string' ? o.out : 'look.png'); fs.writeFileSync(f, Buffer.from(r.content[0].data, 'base64')); console.log(f); return 0; }
    case 'build': { const { build } = await import('./build.mjs'), r = await build(dir(), { out: typeof o.out === 'string' ? path.resolve(o.out) : undefined }); if (!r.ok) { console.error(r.problems.map(show).join('\n')); return 1; } console.log(`${r.file} (${Math.round(r.bytes / 1024)} KB)`); return 0; }
    case 'history': case 'undo': case 'pins': { const { tools } = await import('./mcp.mjs'), T = tools(dir()), r = await (cmd === 'pins' ? T.call('game_pins', { clear: o.clear && +o.clear }) : T.call('game_history', cmd === 'undo' ? { undo: +(o.id || 0) } : { id: o.id && +o.id })); console.log(r.content[0].text); return r.isError ? 1 : 0; }
    case 'mcp': { (await import('./mcp.mjs')).stdio(path.resolve(pos[0] || '.')); return new Promise(() => {}); }
    case 'tribecode-starter': { if (!pos[0]) throw new Error('Say where: tribecode-starter ../tribecode/templates/starter-flint'); console.log((await import('./tribecode.mjs')).starter(path.resolve(pos[0]))); return 0; }
    case 'guide': console.log((await import('./guide.mjs')).guide()); return 0;
    default: console.log(HELP); return cmd && cmd !== 'help' && cmd !== '--help' ? 1 : 0;
  }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then(c => { process.exitCode = c; if (process.argv[2] !== 'mcp') process.exit(c); }, e => { console.error(e.message); process.exit(1); });
