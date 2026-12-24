// Test builds only (never on main): lets drive.py on the same computer work this page. It asks for a line of code, runs it, sends the answer.
(async () => {
  const B = 'http://127.0.0.1:4997', wait = ms => new Promise(r => setTimeout(r, ms));
  const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) });
  addEventListener('error', e => post('/log', 'error: ' + e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno).catch(() => {}));
  addEventListener('unhandledrejection', e => post('/log', 'rejection: ' + ((e.reason && e.reason.message) || e.reason)).catch(() => {}));
  for (;;) {
    let cmd = null; try { cmd = await (await fetch(B + '/next?' + Math.random())).json(); } catch { await wait(300); continue; }
    if (!cmd || !cmd.id) continue;
    const url = URL.createObjectURL(new Blob([`export default async () => { ${cmd.code}\n }`], { type: 'text/javascript' })); let out;
    try { out = { id: cmd.id, value: await (await import(url)).default() }; } catch (e) { out = { id: cmd.id, error: String((e && e.message) || e) }; }
    URL.revokeObjectURL(url); await post('/done', out).catch(() => {});
  }
})();
