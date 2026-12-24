// Writes the TribeCode starter: a folder for TribeCode's templates/, with its {{name}} and {{gist}} places left open.
import fs from 'node:fs';
import path from 'node:path';
import { newGame } from './new.mjs';
export function starter(out) {
  newGame(out, { name: '{{name}}', gist: '{{gist}}', view: 'third' });
  const add = (f, t) => fs.appendFileSync(path.join(out, f), t);
  add('AGENTS.md', `
## In TribeCode
- The preview shows this folder as it is, for one person or two on one keyboard. For everyone in one world, run
  \`node flint/node/cli.mjs serve --port 5190\` on the host's computer and set the project's preview to port 5190. The preview link then
  brings everybody into the same room, phones too.
- Call \`my_lane\` and \`claim_file\` before you edit, \`handoff\` when a change belongs to someone else, \`request_review\` when it is done,
  and post a short gist in chat saying what you changed and what you saw.
- To publish a play link, run \`node flint/node/cli.mjs build\` and publish dist/index.html: one small file. It is for one person, or two
  on one keyboard.
- Players leave notes with the pin button. Read them with \`node flint/node/cli.mjs pins\`.
`);
  fs.writeFileSync(path.join(out, 'README.md'), '# {{name}}\n\n{{gist}}\n\nA game built with friends in TribeCode, on the Flint core. Start with `node flint/node/cli.mjs serve`, then open the link it prints.\nHow it all works is in AGENTS.md.\n');
  return out;
}
