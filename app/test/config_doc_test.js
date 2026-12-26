// The settings page (docs/CONFIGURATION.md) and the code say the same thing: every environment variable the server reads
// is on the page, every variable and option on the page is still read somewhere, and its links open. Test-only names are
// covered by the page's last section (TRIBE_TEST_*, timers ending in _MS, pretend services), so they need no line each.
// No server, no network. Usage: node app/test/config_doc_test.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const js = dir => fs.readdirSync(path.join(ROOT, dir)).filter(f => /\.(js|mjs)$/.test(f)).map(f => `${dir}/${f}`);
const page = read('docs/CONFIGURATION.md');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// ---- what the server and its helpers read ----
const RUNS = [...js('server'), ...js('app/ui/both'), ...js('bin'), 'scripts/claude-helper.js', 'scripts/moved-server.js', 'scripts/mcp-stdio.js'];
const SYSTEM = /^(HOME|PATH|USERPROFILE|LOCALAPPDATA|APPDATA|XDG_\w+|NODE_ENV|PROGRAMFILES)$/;
const TESTS = /^TRIBE_TEST(_|$)|_MS$|_(API|BASE|URL|WEB|CDN|GIT)$|^CLAUDE_HELPER_ARTIFACT$/;
const KEEP = /^(TRIBE_PUBLIC_URL|TRIBECODE_URL|RENDER_EXTERNAL_URL|FARM_\w+|TRIBE_CHECK_TIMEOUT_MS|TRIBE_HOSTED_AI_BASE)$/;   // these end like a test name but are real
const found = new Map();
for (const f of RUNS) for (const m of read(f).matchAll(/(?:process\.env|\benv)\.([A-Z][A-Z0-9_]{2,})\b|\benv\('([A-Z][A-Z0-9_]{2,})'\)/g)) {
  const v = m[1] || m[2]; if (!SYSTEM.test(v) && (KEEP.test(v) || !TESTS.test(v)) && !found.has(v)) found.set(v, f);
}
ok(found.size > 60, 'the scan finds the settings: ' + found.size);
const missing = [...found].filter(([v]) => !new RegExp(`\\b${v}\\b`).test(page)).map(([v, f]) => `${v} (${f})`);
ok(missing.length === 0, 'the server reads settings that docs/CONFIGURATION.md does not list. Add a line for each: ' + missing.join(', '));

// ---- what the page names ----
const code = [...RUNS, ...js('scripts'), ...js('scripts/dev'), ...js('relay/src'), 'relay/wrangler.toml', 'Dockerfile', 'render.yaml'].map(read).join('\n');
const named = [...new Set([...page.matchAll(/`((?:TRIBE|TRIBECODE|FARM|STRIPE|CLAUDE)_[A-Z0-9_]*[A-Z0-9])(?:=[^`]*)?`/g)].map(m => m[1]))];
const gone = named.filter(v => !new RegExp(`\\b${v}\\b`).test(code) && !/^TRIBE_OAUTH_(DISCORD|GITHUB|GOOGLE|APPLE)_ID$/.test(v));   // oauth.js builds those names from the provider list
ok(gone.length === 0, 'docs/CONFIGURATION.md names settings the code no longer reads: ' + gone.join(', '));
ok(/TRIBE_OAUTH_\$\{p\.toUpperCase\(\)\}_ID/.test(code), 'the sign-in providers are read by name');
const srv = read('server/index.js') + read('server/site.js'), helper = read('scripts/claude-helper.js'), table = (from, to) => page.slice(page.indexOf(from), page.indexOf(to));
const opts = t => [...new Set([...t.matchAll(/^\| `--([a-z-]+)/gm)].map(m => m[1]))];
const start = opts(table('## Start it', '## On a server'));
ok(start.length >= 10 && start.every(o => srv.includes(`args.${o}`) || srv.includes(`args['${o}']`)), 'every start option is one the server knows: ' + start.filter(o => !srv.includes(`args.${o}`) && !srv.includes(`args['${o}']`)).join(', '));
const claude = opts(table('## An always-on Claude', '## Running TribeCode Cloud'));
ok(claude.length >= 5 && claude.every(o => helper.includes(`'--${o}'`)), 'every option of the always-on Claude is real');
const { FEATURES } = require(path.join(ROOT, 'server/sessionfeatures.js'));
ok(FEATURES.every(f => page.includes('`' + f.id + '`')), 'every per-tribe switch is on the page: ' + FEATURES.filter(f => !page.includes('`' + f.id + '`')).map(f => f.id).join(', '));
const links = [...page.matchAll(/\]\(([^)#]+\.md)(?:#[^)]*)?\)/g)].map(m => m[1]);
ok(links.length > 8 && links.every(l => fs.existsSync(path.join(ROOT, 'docs', l))), 'every link opens a file: ' + links.filter(l => !fs.existsSync(path.join(ROOT, 'docs', l))).join(', '));
console.log(`config_doc_test: ${n} checks passed (${found.size} settings in the code, ${named.length} named on the page)`);
