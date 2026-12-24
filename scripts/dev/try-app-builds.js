#!/usr/bin/env node
// Builds and opens, on GitHub, the apps that TribeCode makes for people (Publish > Android app, Computer app, iPhone app).
//   node scripts/dev/try-app-builds.js write <empty folder> [android,desktop,ios]
//     sample apps made of the very files people get (app/ui/pubcore.js), with an everyday name and a difficult one, and
//     build steps that install each app, open it and put a picture of it in the log. A job is red when the app closed itself.
//     Push the folder as the branch try/app-builds, look at the jobs, then delete the branch.
//   node scripts/dev/try-app-builds.js pictures <a job's log> <folder>
//     the pictures out of that log (GET /repos/…/actions/jobs/<id>/logs)
// The builds have no secrets, may only read, and release nothing. When to do this: docs/PUBLISH.md.
const fs = require('node:fs'), path = require('node:path');
const core = require('../../app/ui/pubcore.js');

const BRANCH = 'try/app-builds', PAGE = 'https://tribecode.org/app/', ROOT = path.join(__dirname, '../..');
const NAMES = { plain: "Kim's Star Hopper & Co", japanese: '星の冒険' };
const icon = fs.readFileSync(path.join(ROOT, 'assets/brand/icon-512.png'));

const sample = key => ({ url: PAGE, title: NAMES[key], pkg: core.pkgId('Example', key === 'plain' ? 'star-hopper' : core.slug(NAMES[key])), color: '#F26B1D', version: 3, icons: { 512: icon.toString('base64') } });
const put = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };
// every change to a build file has to hit something, so this script can't quietly try less than people get
function change(text, pairs) {
  for (const [what, by] of pairs) {
    const next = typeof what === 'string' ? text.split(what).join(by) : text.replace(what, by);
    if (next === text) throw new Error(`The build file changed, please look at this script again. Not found: ${what}`);
    text = next;
  }
  return text;
}
const shell = lines => lines.map(l => '          ' + l + '\n').join('');
const picture = (file, name) => `echo "PICTURE ${name}"; base64 < ${file} | tr -d '\\n' | fold -w 4000; echo; echo "PICTURE END"`;

// a person's build file as a test: it starts on the test branch, may only read, and takes no secret of this project
function asTest(yml, name) {
  const start = `on:\n  push:\n    branches: ['${BRANCH}']\npermissions:\n  contents: read\n`;
  yml = yml.replace(/\npermissions:\n  contents: write/, '').replace(/\$\{\{ secrets\.(\w+) \}\}/g, '${{ env.TEST_$1 }}');
  return change(yml, [[/on:\n  workflow_dispatch:\n(  push:\n    branches: \[main\]\n    paths: .*\n)?/, start], [/^name: .*/m, x => `${x} (${name})`]]);
}

// ---------- Android: built as people get it, then opened on a phone that GitHub pretends to be ----------
function android(out, key) {
  const m = sample(key), files = core.wrapperFiles('android', m);
  let yml = '';
  for (const f of files) if (f.path.startsWith('.github/')) yml = f.text; else put(path.join(out, key, f.path), f.b64 ? Buffer.from(f.b64, 'base64') : f.text);
  yml = change(asTest(yml, key), [
    ['group: android-app', `group: android-app-${key}`], ['working-directory: android', `working-directory: ${key}/android`],
    [/if \[ "\$KIND" = "release" \]; then gradle --no-daemon bundleRelease; fi/, 'gradle --no-daemon bundleRelease'],
    [/gh release create .*/, 'ls -la $FILES app/build/outputs/bundle/release/'],
  ]) + `      - uses: actions/upload-artifact@v7
        with: { name: apk-${key}, path: ${key}/android/app.apk, retention-days: 3 }
  open:
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v7
      - uses: actions/download-artifact@v8
        with: { name: apk-${key} }
      - run: |
${shell([
    `echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules`,
    'sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm',
    '(sudo apt-get update && sudo apt-get install -y imagemagick) >/dev/null 2>&1',
  ])}      - uses: reactivecircus/android-emulator-runner@v2
        with: { api-level: ${core.ANDROID.sdk}, target: google_apis, arch: x86_64, profile: pixel_6, script: 'bash ./open-android.sh ${m.pkg} android-${key}' }
`;
  put(path.join(out, `.github/workflows/android-${key}.yml`), yml);
  put(path.join(out, 'open-android.sh'), `# open-android.sh <package> <name of the picture>
adb wait-for-device
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb install -r app.apk; adb logcat -c
adb shell am start -W -n "$1/com.google.androidbrowserhelper.trusted.LauncherActivity"; sleep 45
adb shell dumpsys activity activities | grep topResumedActivity | head -1
adb exec-out screencap -p > shot.png; convert shot.png -resize 420x -quality 70 shot.jpg
${picture('shot.jpg', '$2')}
if adb logcat -d | grep -A 60 "FATAL EXCEPTION" | grep AndroidRuntime | grep . ; then echo "::error::The app closed itself."; exit 1; fi
`);
}

// ---------- the computer app: the installer is run, then the app ----------
function desktop(out, key) {
  const m = sample(key), app = core.desktopInfo(m).file, bundle = `${key}/desktop/src-tauri/target/release/bundle`;
  let yml = '';
  for (const f of core.wrapperFiles('desktop', m)) if (f.path.startsWith('.github/')) yml = f.text; else put(path.join(out, key, f.path), f.b64 ? Buffer.from(f.b64, 'base64') : f.text);
  yml = change(asTest(yml, key), [
    ['group: desktop-app', `group: desktop-app-${key}`], ['working-directory: desktop', `working-directory: ${key}/desktop`], ["'./desktop/src-tauri ->", `'./${key}/desktop/src-tauri ->`],
    [`require('./desktop/`, `require('./${key}/desktop/`], [/gh release create .*/, 'echo "no release in this test"'], [/gh release upload .*/, 'ls -la "${FILES[@]}"'],
  ]) + `      - name: Install and open it on Linux
        if: startsWith(matrix.os, 'ubuntu')
        run: |
${shell([
    `cd "${bundle}"; dpkg -I deb/*.deb | sed -n 1,20p; sudo apt-get install -y ./deb/*.deb xvfb imagemagick rpm 2>&1 | tail -3; rpm -qp --info rpm/*.rpm | head -4`,
    `cat "$(grep -rl "${app}" /usr/share/applications | head -1)"`,
    `xvfb-run -a -s "-screen 0 1280x860x24" bash -c '"${app}" & sleep 75; import -window root /tmp/shot.png; pgrep -f "${app}" > /tmp/alive'; convert /tmp/shot.png -resize 900x -quality 70 /tmp/shot.jpg`,
    picture('/tmp/shot.jpg', `linux-${key}`), '[ -s /tmp/alive ] || { echo "::error::The app closed itself."; exit 1; }',
  ])}      - name: Open it on a Mac
        if: startsWith(matrix.os, 'macos')
        run: |
${shell([
    `cd "${bundle}/macos"; ls; plutil -p *.app/Contents/Info.plist | grep -E "CFBundleName|CFBundleExecutable|CFBundleIdentifier"; open *.app; sleep 30`,
    'screencapture -x /tmp/shot.png; sips -Z 1000 -s format jpeg -s formatOptions 60 /tmp/shot.png --out /tmp/shot.jpg >/dev/null',
    picture('/tmp/shot.jpg', `mac-${key}`), `pgrep -f "${app}" || { echo "::error::The app closed itself."; exit 1; }`,
  ])}      - name: Install and open it on Windows
        if: startsWith(matrix.os, 'windows')
        shell: pwsh
        run: |
${shell([
    `$setup = Get-ChildItem "${bundle}/nsis/*.exe" | Select-Object -First 1; $setup.Name; Start-Process $setup.FullName -ArgumentList '/S' -Wait`,
    `$exe = Get-ChildItem $env:LOCALAPPDATA -Recurse -Filter '${app}.exe' -ErrorAction SilentlyContinue | Select-Object -First 1; $exe.FullName`,
    'Get-ChildItem "$env:APPDATA/Microsoft/Windows/Start Menu/Programs" -Recurse -Filter *.lnk | Select-Object -ExpandProperty Name',
    'Start-Process $exe.FullName; Start-Sleep 30; Add-Type -AssemblyName System.Windows.Forms, System.Drawing',
    '$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $p = New-Object System.Drawing.Bitmap $b.Width, $b.Height; [System.Drawing.Graphics]::FromImage($p).CopyFromScreen(0, 0, 0, 0, $p.Size)',
    '$p.Save("$env:RUNNER_TEMP/shot.jpg", [System.Drawing.Imaging.ImageFormat]::Jpeg); $t = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:RUNNER_TEMP/shot.jpg"))',
    `"PICTURE windows-${key}"; for ($i = 0; $i -lt $t.Length; $i += 4000) { $t.Substring($i, [Math]::Min(4000, $t.Length - $i)) }; "PICTURE END"`,
    `$run = Get-Process -Name '${app}' -ErrorAction SilentlyContinue; if (!$run) { "::error::The app closed itself."; exit 1 }; $run.MainWindowTitle`,
  ])}`;
  put(path.join(out, `.github/workflows/desktop-${key}.yml`), yml);
}

// ---------- iPhone: opened in Apple's simulator, and signed with a stand-in for Apple's certificate (nothing is sent anywhere) ----------
function ios(out) {
  const m = sample('plain'), TEAM = 'TEAM123456', SIGN = `Apple Distribution: Test (${TEAM})`;
  put(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,viewport-fit=cover"><title>Star Hopper</title><h1 style="padding:4em 1em">Hello from the page</h1>');
  put(path.join(out, 'icons/icon-512.png'), icon);
  let yml = change(asTest(core.wrapperFiles('ios', m)[0].text, 'plain'), [[/ {6}- name: Check the secrets are set\n {8}run: \|\n( {10}.*\n)+/, ''], [/ {6}IOS_CERT_P12_BASE64: .*\n/, `      IOS_TEAM_ID: ${TEAM}\n`]]);
  const at = yml.indexOf('      - name: Signing\n'), end = yml.indexOf('      - name: Build and upload to TestFlight\n');
  const signing = yml.slice(at, end), manual = (yml.slice(end).match(/sed -i '' .*/) || [])[0];
  if (at < 0 || end < at || !manual) throw new Error('The iPhone build file changed, please look at this script again.');
  yml = yml.slice(0, at) + `      - name: Open it in the simulator
        run: |
${shell([
    'xcodebuild -version; cd ios-build/ios/App; sips -g pixelWidth -g hasAlpha App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',
    'xcodebuild -project App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -derivedDataPath "$RUNNER_TEMP/dd" CODE_SIGNING_ALLOWED=NO build 2>&1 | tail -4',
    `D=$(xcrun simctl list devices available | grep -E "iPhone [0-9]+" | tail -1 | sed -E 's/.*\\(([0-9A-F-]{36})\\).*/\\1/'); xcrun simctl boot "$D"; xcrun simctl bootstatus "$D" | tail -1`,
    'xcrun simctl install "$D" "$RUNNER_TEMP/dd/Build/Products/Debug-iphonesimulator/App.app"; xcrun simctl launch "$D" "$BUNDLE_ID"; sleep 15; xcrun simctl io "$D" screenshot /tmp/shot.png',
    'sips -Z 900 -s format jpeg -s formatOptions 60 /tmp/shot.png --out /tmp/shot.jpg >/dev/null', picture('/tmp/shot.jpg', 'iphone-app'),
    'xcrun simctl terminate "$D" "$BUNDLE_ID" || { echo "::error::The app closed itself."; exit 1; }',
    'sleep 3; xcrun simctl io "$D" screenshot /tmp/shot.png; sips -Z 900 -s format jpeg -s formatOptions 60 /tmp/shot.png --out /tmp/shot.jpg >/dev/null', picture('/tmp/shot.jpg', 'iphone-home'),
  ])}      - name: A stand-in for the Apple certificate and profile
        run: |
${shell([
    `cd "$RUNNER_TEMP"; printf '[req]\\ndistinguished_name=d\\nx509_extensions=v\\nprompt=no\\n[d]\\nCN=${SIGN}\\nOU=${TEAM}\\n[v]\\nkeyUsage=critical,digitalSignature\\nextendedKeyUsage=critical,codeSigning\\nbasicConstraints=critical,CA:false\\n' > c.cnf`,
    '/usr/bin/openssl req -x509 -newkey rsa:2048 -keyout k.pem -out c.pem -days 30 -nodes -config c.cnf 2>/dev/null',
    '/usr/bin/openssl pkcs12 -export -inkey k.pem -in c.pem -out t.p12 -passout pass:pw',
    `printf '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>Name</key><string>Star Hopper Store</string><key>UUID</key><string>11111111-2222-3333-4444-555555555555</string></dict></plist>' > prof.plist`,
    '/usr/bin/openssl smime -sign -nodetach -outform der -signer c.pem -inkey k.pem -in prof.plist -out t.mobileprovision',
    `{ echo "IOS_CERT_P12_BASE64=$(base64 < t.p12 | tr -d '\\n')"; echo "TEST_IOS_CERT_PASSWORD=pw"; echo "TEST_IOS_PROFILE_BASE64=$(base64 < t.mobileprovision | tr -d '\\n')"; } >> "$GITHUB_ENV"`,
  ])}${signing}      - name: Does that signature work, and does Xcode take the settings
        run: |
${shell([
    `KC="$RUNNER_TEMP/app.keychain-db"; security find-identity -p codesigning "$KC"; cp /bin/echo "$RUNNER_TEMP/hello"; perl -e 'alarm 60; exec @ARGV' codesign -f -s "${SIGN}" --keychain "$KC" "$RUNNER_TEMP/hello"`,
    `codesign -dvv "$RUNNER_TEMP/hello" 2>&1 | grep -E "Authority|TeamIdentifier"; cd ios-build/ios/App`, manual,
    `xcodebuild -project App.xcodeproj -target App -configuration Release -showBuildSettings 2>/dev/null | grep -E " (PROVISIONING_PROFILE_SPECIFIER|CODE_SIGN_STYLE|CODE_SIGN_IDENTITY|DEVELOPMENT_TEAM) =" | tee /tmp/set; grep -q "STYLE = Manual" /tmp/set && grep -q "TEAM = ${TEAM}" /tmp/set && grep -q "11111111-2222" /tmp/set`,
  ])}`;
  put(path.join(out, '.github/workflows/iphone.yml'), yml);
}

function write(out, kinds) {
  fs.mkdirSync(out, { recursive: true }); if (fs.readdirSync(out).some(f => f !== '.git')) throw new Error(`${out} is not empty.`);
  for (const key of Object.keys(NAMES)) { if (kinds.includes('android')) android(out, key); if (kinds.includes('desktop')) desktop(out, key); }
  if (kinds.includes('ios')) ios(out);
  return fs.readdirSync(path.join(out, '.github/workflows'));
}
function pictures(log, out) {
  const text = fs.readFileSync(log, 'utf8').replace(/^\uFEFF?\d{4}-[-\dT:.]+Z ?/gm, ''), names = [];
  fs.mkdirSync(out, { recursive: true });
  for (const [, name, data] of text.matchAll(/^PICTURE ([\w-]+)\r?\n([A-Za-z0-9+/=\s]+?)\r?\nPICTURE END/gm)) { fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(data.replace(/\s/g, ''), 'base64')); names.push(name + '.jpg'); }
  return names;
}

if (require.main === module) {
  const [what, a, b] = process.argv.slice(2);
  if (what === 'write' && a) console.log(`${write(path.resolve(a), (b || 'android,desktop,ios').split(',')).join('\n')}\nNow push ${a} as the branch ${BRANCH}. Delete the branch when you have looked.`);
  else if (what === 'pictures' && a && b) console.log(pictures(a, path.resolve(b)).join('\n') || 'No picture in that log.');
  else { console.log('node scripts/dev/try-app-builds.js write <empty folder> [android,desktop,ios]\nnode scripts/dev/try-app-builds.js pictures <a job\'s log> <folder>'); process.exit(1); }
}
module.exports = { write, pictures };
