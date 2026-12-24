// Windows code signing stays wired into the release build (docs/WINDOWS-SIGNING.md).
// No network, no secrets: it reads .github/workflows/release.yml as text.
const fs = require('fs'), path = require('path'), assert = require('assert');
const yml = fs.readFileSync(path.join(__dirname, '../../.github/workflows/release.yml'), 'utf8');
const has = (s, why) => assert.ok(yml.includes(s), why + ' (missing: ' + s + ')');

for (const k of ['AZURE_SIGNING_ENDPOINT', 'AZURE_SIGNING_ACCOUNT', 'AZURE_SIGNING_PROFILE', 'AZURE_TENANT_ID', 'AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET'])
  has('secrets.' + k, 'every Azure value comes from GitHub Secrets');
has('id: winsign', 'the signing step reports whether signing is on');
has('building unsigned', 'with no secrets the build still runs, unsigned');
has('cargo install artifact-signing-cli', 'the signing tool is installed on the Windows runner');
has("signCommand = 'artifact-signing-cli", 'Tauri signs while bundling, before the updater signature');
has("steps.winsign.outputs.on == 'true'", 'signatures are checked only when signing is on');
has('Get-AuthenticodeSignature', 'the build checks the installer signature');
// the secrets must not reach the Mac or Linux builds
assert.ok(/AZURE_CLIENT_SECRET: \$\{\{ matrix\.platform == 'windows-latest' && secrets\.AZURE_CLIENT_SECRET/.test(yml), 'client secret only on Windows');
// the signing step must come before the Tauri build, and the check after it
const i = (s) => yml.indexOf(s);
assert.ok(i('id: winsign') < i('tauri-apps/tauri-action@v0') && i('tauri-apps/tauri-action@v0') < i('Get-AuthenticodeSignature'), 'order: sign setup, build, check');
assert.ok(fs.existsSync(path.join(__dirname, '../../docs/WINDOWS-SIGNING.md')), 'study plan exists');
console.log('release_signing_test: ok');
