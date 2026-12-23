// GitHub links in chat (server/ghcards.js): which links become a card, what each state is called, and that a refusal
// from GitHub gives no card instead of an error. Usage: node app/test/ghcards_test.js
'use strict';
const assert = require('node:assert');
const ghCards = require('../../server/ghcards');
const { parseLink, shape } = ghCards;

(async () => {
  assert.deepStrictEqual(parseLink('https://github.com/a/b'), { type: 'repo', repo: 'a/b' });
  assert.deepStrictEqual(parseLink('https://github.com/a/b.git'), { type: 'repo', repo: 'a/b' });
  assert.deepStrictEqual(parseLink('https://www.github.com/a/b/pull/12/files#diff-1'), { type: 'pull', repo: 'a/b', number: 12 });
  assert.deepStrictEqual(parseLink('https://github.com/a/b/issues/7?x=1'), { type: 'issue', repo: 'a/b', number: 7 });
  for (const no of ['https://github.com/a', 'https://github.com/features/actions', 'https://github.com/a/b/blob/main/x.js', 'https://github.com/a/b/issues', 'https://github.com/a/b/pull/x',
    'https://github.com.evil.test/a/b', 'https://evil.test/github.com/a/b', 'https://github.com:8443/a/b', 'https://github.com/a/..%2f..', 'javascript:alert(1)', '', null]) assert.strictEqual(parseLink(no), null, String(no));

  const pull = { type: 'pull', repo: 'a/b', number: 1 }, issue = { type: 'issue', repo: 'a/b', number: 1 };
  assert.strictEqual(shape(pull, { title: 't', state: 'open' }).state, 'open');
  assert.strictEqual(shape(pull, { title: 't', state: 'open', draft: true }).state, 'draft');
  assert.strictEqual(shape(pull, { title: 't', state: 'closed' }).state, 'closed');
  assert.strictEqual(shape(pull, { title: 't', state: 'closed', merged_at: '2026-01-01' }).state, 'merged');
  const asIssue = shape(issue, { title: 't', state: 'closed', pull_request: { merged_at: '2026-01-01' } });
  assert.deepStrictEqual([asIssue.type, asIssue.state], ['pull', 'merged'], 'a pull request opened at /issues/');
  assert.strictEqual(shape(pull, { message: 'Not Found' }), null);
  assert.strictEqual(shape(pull, null), null);
  assert.strictEqual(shape(pull, { title: 'x'.repeat(500) }).title.length, 140);

  let calls = 0, answer = () => ({ body: Buffer.from(JSON.stringify({ title: 'Hi', state: 'open' })) });
  const c = ghCards({ safeGet: async () => { calls++; return answer(); } });
  assert.strictEqual((await c.card('https://github.com/a/b/pull/1')).title, 'Hi');
  await c.card('https://github.com/A/B/pull/1/files'); assert.strictEqual(calls, 1, 'the same pull request is asked for once');
  answer = () => ({ body: Buffer.from('{"title": cut') });
  assert.strictEqual(await c.card('https://github.com/a/b/pull/2'), null, 'a broken answer is no card');
  answer = () => { throw new Error('the site answered 404'); };
  assert.strictEqual(await c.card('https://github.com/a/private'), null, 'a private repository is no card');
  answer = () => { throw new Error('the site answered 403'); };
  assert.strictEqual(await c.card('https://github.com/a/b/pull/3'), null);
  const before = calls;
  assert.strictEqual(await c.card('https://github.com/a/b/pull/4'), null); assert.strictEqual(calls, before, 'GitHub is left alone after "too many"');
  assert.strictEqual((await c.card('https://github.com/a/b/pull/1')).title, 'Hi', 'what is already known still shows');
  console.log('ghcards_test: OK');
})().catch(e => { console.error(e); process.exit(1); });
