// TribeCode Cloud keeps many tribes on one machine (server/farm.js, docs/CLOUD-TRIBES.md "Kept apart"). On your own
// computer a tribe may run a project's scripts, open a folder by its path, or show what a program on localhost serves. On a
// machine it shares with other tribes those would reach past the tribe, so every feature that can do one asks here first.
// server/farm.js sets TRIBE_FARM=1 for the tribes it starts; a tribe on a computer of its own is never "shared".
'use strict';
const shared = () => process.env.TRIBE_FARM === '1';

// What a person reads when they ask for one of those things in a cloud tribe.
const SCRIPTS = 'TribeCode Cloud doesn’t run a project’s own scripts, because many tribes share its machine. Run them on your computer, or on GitHub.';
const PORT = 'A cloud tribe can’t show a program that runs on a computer. The preview shows this project’s files here.';
const PACKS = 'Packs run programs, so they only work in a tribe on your own computer.';

// The part of the environment every git call of a cloud tribe gets (server/farm.js), whatever the project's own settings
// say: no hooks, no helper programs, a folder that only looks like git's own is never taken for it, and https only.
const GIT = [['core.hooksPath', '/dev/null'], ['core.fsmonitor', 'false'], ['safe.bareRepository', 'explicit']];
const gitEnv = () => ({ GIT_ALLOW_PROTOCOL: 'https', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: String(GIT.length),
  ...Object.fromEntries(GIT.flatMap(([k, v], i) => [[`GIT_CONFIG_KEY_${i}`, k], [`GIT_CONFIG_VALUE_${i}`, v]])) });

module.exports = { shared, SCRIPTS, PORT, PACKS, gitEnv };
