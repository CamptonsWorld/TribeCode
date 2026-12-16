// GitHub in plain words (docs/GITHUB-PLAIN-WORDS.md, USER-JOURNEY item 7): TribeCode says "saved version" and "Send my
// changes"; github.com says "commit" and "push". This is the bridge: one small tag beside the plain word, with the full
// sentence as its hover note. Pressing it starts the lesson "GitHub in plain words" (templates/quickguides.json,
// github-words) on that step. Hidden in Beginner mode (data-mode-min), so a beginner's screen does not change.
//
//   window.TribeGhWords = { WORDS, tag(key) -> html, note(key) -> string, wire(root), lesson(key?) }
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = s => (window.TribeI18n && window.TribeI18n.t ? window.TribeI18n.t(s, s) || s : s);
  // key = the lesson step it belongs to. here = TribeCode's word, there = GitHub's.
  const WORDS = {
    repo: { here: 'Your project', there: 'repository', note: 'On GitHub your project is a repository, or repo for short.' },
    commit: { here: 'A saved version', there: 'commit', note: 'On GitHub a saved version is called a commit.' },
    push: { here: 'Sending your changes', there: 'push', note: 'On GitHub sending your saved versions up is called a push.' },
    pull: { here: 'Getting the latest', there: 'pull', note: 'On GitHub bringing other people’s versions down is called a pull.' },
    branch: { here: 'The main version', there: 'main branch', note: 'On GitHub the main version is the main branch. A branch is a side copy of the work.' },
    pr: { here: 'A change waiting for an OK', there: 'pull request', note: 'On GitHub a change waiting for an OK is a pull request, or PR. Saying yes is a merge.' },
  };
  const note = k => (WORDS[k] ? T(WORDS[k].note) : '');
  const tag = k => (WORDS[k] ? `<button type="button" class="ghw" data-ghw="${esc(k)}" data-mode-min="intermediate" title="${esc(note(k))}" aria-label="${esc(note(k))}">${esc(T('GitHub'))}: ${esc(T(WORDS[k].there))}</button>` : '');
  function lesson(k) {
    const L = window.TribeLessons; if (!L || !L.get || !L.get('github-words')) return false;
    L.start('github-words', WORDS[k] ? k : undefined); return true;
  }
  // one listener for every tag, wherever a screen drew it
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ghw]'); if (!b) return; e.preventDefault(); e.stopPropagation(); lesson(b.dataset.ghw); }, true);
  window.TribeGhWords = { WORDS, tag, note, lesson };
})();
