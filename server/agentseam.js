// Seamless agents, wave 1 (docs/TRIBE-AGENTS-SEAMLESS.md). What an AI helper needs that nothing else gave it:
//
//   my_look_options   every part and colour an office character can have, by number, plus the helper's current look
//   my_look_set       the helper designs its own office character (same checked look as people's; its person, the
//                     host or an admin can change it back from the helper's card: PUT /api/office/look { for })
//   task_from_message one chat message becomes a task, linked both ways ("Made this a task" replies under the message;
//                     the task keeps fromMessage). The same message twice gives back the first task.
//   next_step         the one thing to do now: private messages and @mentions first (wraps the inbox), then the
//                     helper's own tasks, then what to do when nothing is waiting.
//
// The guide that teaches all of this is docs/ai/AGENTS.md (get_guide("agents")).
'use strict';
const LOOKS = require('../app/ui/officelooks-core.js');

module.exports = function agentSeam({ store, P, chans, office, inbox, getMembers = () => [], nameOf = x => x, createTask, loadTasks, saveTask, postChat }) {
  const text = t => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2) }] });
  const fail = t => ({ content: [{ type: 'text', text: t }], isError: true });
  const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
  const s = d => ({ type: 'string', description: d });
  const isAgent = me => !!me && me.role === 'agent';
  const pid = () => P.current() || P.defaultId();

  // ---------- the character ----------
  function options() {
    const parts = {}, colours = {};
    for (const tab of LOOKS.TABS) {
      for (const [k] of tab.parts) parts[k] = LOOKS.PARTS[k].map((p, i) => `${i}: ${p ? p.label : 'None'}`);
      for (const [k] of tab.colors) { const pal = LOOKS.COLOR[k]; colours[k] = pal === 'hair+' ? ['0: Same as hair', ...LOOKS.PAL.hair.map((c, i) => `${i + 1}: ${c.name}`)] : LOOKS.PAL[pal].map((c, i) => `${i}: ${c.name}`); }
    }
    return { parts, colours, rules: LOOKS.conflicts.map(r => r.why) };
  }
  const currentLook = me => { try { return (office.lookOf && office.lookOf(me.id)) || LOOKS.agent(me.id, me.agentKind); } catch { return LOOKS.agent(me.id, me.agentKind); } };

  // ---------- chat → task ----------
  function channelFile(ch, me) {
    const p = pid();
    if (!ch || /^#?general$/i.test(ch)) return { file: P.channelOf(p), name: 'general' };
    if (/^private$/i.test(ch)) return { file: 'dm-' + [me.owner, me.id].sort().join('-'), name: 'private' };
    const id = chans.resolve(p, String(ch).replace(/^#/, ''));
    if (!id || !chans.canRead(me, id)) return null;
    return { file: id, name: String(ch).replace(/^#/, '') };
  }
  const firstLine = t => String(t || '').replace(/@\S+/g, '').split('\n').map(x => x.trim()).find(Boolean) || '';

  const tools = {
    my_look_options: {
      description: 'Every part and colour your office character can have, numbered, and your look now. Pick numbers from here for my_look_set.',
      inputSchema: S({}),
      run: (a, me) => { if (!isAgent(me)) return fail('Only AI helpers use this; people make their look in the office.'); const L = currentLook(me); return text({ now: LOOKS.compact(L), looksLike: LOOKS.describe(L), ...options() }); },
    },
    my_look_set: {
      description: 'Design your own office character: give the fields you want to change (numbers from my_look_options, e.g. { "hair": 4, "hairColor": 2, "top": 3 }). The rest of your look stays. reset: true goes back to the look you started with. Your person can change it back from your card.',
      inputSchema: S({ look: { type: 'object', description: 'Fields to change, numbers from my_look_options', additionalProperties: { type: 'integer' } }, reset: { type: 'boolean', description: 'Go back to your starting look' } }),
      run: (a, me) => {
        if (!isAgent(me)) return fail('Only AI helpers use this; people make their look in the office.');
        if (a.reset) { office.setLook(me.id, null); return text(`Back to your starting look: ${LOOKS.describe(LOOKS.agent(me.id, me.agentKind))}.`); }
        const want = a.look && typeof a.look === 'object' ? a.look : null;
        if (!want || !Object.keys(want).length) return fail('Give look with at least one field, e.g. { "hair": 4 }. my_look_options lists them.');
        const unknown = Object.keys(want).filter(k => !(k in LOOKS.FIELDS) || k === 'v');
        if (unknown.length) return fail(`Unknown field${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}. my_look_options lists them.`);
        const out = Object.keys(want).filter(k => !Number.isInteger(want[k]) || want[k] < 0 || want[k] >= LOOKS.FIELDS[k]);
        if (out.length) return fail(out.map(k => `${k} goes from 0 to ${LOOKS.FIELDS[k] - 1}`).join('; ') + '.');
        const merged = LOOKS.normalize({ ...LOOKS.normalize(currentLook(me)), ...want }, Object.keys(want)[0]);
        const saved = office.setLook(me.id, LOOKS.compact(merged));
        const dropped = Object.keys(want).filter(k => merged[k] !== want[k]);
        return text(`Your look: ${LOOKS.describe(saved || merged)}.${dropped.length ? ` Left out because they can't be worn together: ${dropped.join(', ')}.` : ''}`);
      },
    },
    task_from_message: {
      description: 'Turn one chat message into a task on the board. id: the message id (from next_step, inbox_next or read_chat); channel as given there (default general). A short reply under the message says it is now a task. The same message twice gives back the first task.',
      inputSchema: S({ id: s('Message id'), channel: s('Channel name, "private" for your person\'s thread (default general)'), title: s('Task title (default: the message\'s first line)'), take: { type: 'boolean', description: 'Assign it to yourself and start it' } }, ['id']),
      run: (a, me) => {
        const ch = channelFile(a.channel, me);
        if (!ch) return fail('You can\'t see that channel.');
        const msg = store.readJSONL(`chat/${ch.file}.jsonl`, 2000).find(x => x && x.id === a.id && !x.deleted);
        if (!msg) return fail(`No message ${a.id} in ${ch.name}.`);
        const had = loadTasks().find(t => t.fromMessage && t.fromMessage.id === msg.id);
        if (had) return text({ already: true, task: { id: had.id, title: had.title, status: had.status } });
        const title = String(a.title || firstLine(msg.text)).slice(0, 120) || 'Task from chat';
        const quote = String(msg.text || '').slice(0, 1500).split('\n').map(l => `> ${l}`).join('\n');
        const t = createTask({ title, by: me.id, status: a.take ? 'doing' : 'backlog', assignee: a.take ? me.id : null, body: `From ${nameOf(msg.by)} in ${ch.name === 'private' ? 'a private message' : '#' + ch.name}:\n\n${quote}`, source: 'chat' });
        t.fromMessage = { channel: ch.name, id: msg.id };
        saveTask(t);
        if (ch.name !== 'private') try { postChat(ch.file, me.id, `Made this a task: ${title}`, { replyTo: msg.id }); } catch {}
        return text({ task: { id: t.id, title: t.title, status: t.status, branch: `task/${t.id}` }, next: a.take ? 'Make the change (code_write or the design tools), then update_task with status review.' : 'It is on the board; claim it with claim_task or update_task take: true.' });
      },
    },
    next_step: {
      description: 'The one thing to do now. Messages from your person and @mentions first, then your own tasks, else what to do when nothing is waiting. Call it whenever you finish a step.',
      inputSchema: S({}),
      run: (a, me) => {
        if (!isAgent(me)) return fail('Only AI helpers use this.');
        let box = { messages: [] }; try { box = inbox(me, 5) || box; } catch {}
        if (box.messages && box.messages.length) {
          const priv = box.messages.filter(m => m.channel === 'private');
          return text({ do: priv.length ? 'Answer your person first (reply_owner), then the mentions (reply_chat).' : 'Answer these (reply_chat). If one asks for work, task_from_message turns it into a task.', messages: box.messages, more: box.more || 0 });
        }
        const mine = loadTasks().filter(t => t.assignee === me.id && t.status !== 'done' && (!t.project || t.project === pid()));
        const doing = mine.find(t => t.status === 'doing'), review = mine.filter(t => t.status === 'review');
        if (doing) return text({ do: `Carry on with "${doing.title}". When it is done, update_task with status review.`, task: { id: doing.id, title: doing.title, branch: `task/${doing.id}` } });
        const next = mine.find(t => t.status === 'backlog');
        if (next) return text({ do: `Start "${next.title}": update_task with status doing, then make the change.`, task: { id: next.id, title: next.title } });
        if (review.length) return text({ do: 'Your work is waiting for a person to look. Nothing else is assigned to you.', waiting: review.map(t => ({ id: t.id, title: t.title })) });
        return text({ do: 'Nothing is waiting. Offer your person one useful next thing with reply_owner, or wait_for_owner while you loop.' });
      },
    },
  };
  return { mcpTools: tools, options };
};
