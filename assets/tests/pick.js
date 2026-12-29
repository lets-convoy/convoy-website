// Picks the tests a change needs, instead of running them all: node assets/tests/pick.js
//   pick.js             lists what to run for this branch and anything not yet committed, compared with main
//   pick.js --run       runs them, browser tests one at a time, leaving out those that passed before with the same files
//   pick.js --release   before going live: everything the change could reach, slow tests included
//   --base=ref          compare with something other than origin/main
//   --files=a,b         say which files changed, instead of asking git
//   --together=1        with --run, how many browser tests are open at once: three unless said. A failure is run again by itself
//   --again             with --run, also run what passed before, to time a whole run
// A test that opens a 3D game needs a graphics card. On a machine without one it isn't run, only named.
// Checks of the picker itself: node assets/tests/pick-check.js
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), root = path.join(__dirname, '../..');

const THREE_D = ['no-way-back', 'rockfall'];
const read = f => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch (e) { return ''; } };
const has = f => fs.existsSync(path.join(root, f));
const games = () => fs.readdirSync(path.join(root, 'games')).flatMap(g => has('games/' + g + '/long/index.html') ? [g, g + '/long'] : [g]).filter(g => has('games/' + g + '/index.html'));

// ---------- What changed ----------
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
// For each changed file: the lines added or taken away, with where each is now
function changes(base) {
  const from = git('merge-base', base, 'HEAD').trim(), out = new Map();
  let file = null, at = 0;
  for (const l of git('diff', '-U0', '--no-renames', '--no-color', from).split('\n')) {
    let m;
    if ((m = /^diff --git a\/(.*) b\//.exec(l))) { file = m[1]; out.set(file, []); }
    else if ((m = /^@@ -\S+ \+(\d+)/.exec(l))) at = +m[1];
    else if (file && /^\+(?!\+\+ )/.test(l)) out.get(file).push({ at: at++, text: l.slice(1), added: true });
    else if (file && /^-(?!-- )/.test(l)) out.get(file).push({ at, text: l.slice(1) });
  }
  git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean).forEach(f => out.set(f, read(f).split('\n').map((text, i) => ({ at: i + 1, text, added: true }))));
  return out;
}
// Words, blank lines, comments and new ?v= numbers change nothing a test could see
function matters(file, lines) {
  if (/\.(md|txt)$/.test(file) || /^(docs|\.github)\//.test(file) || file === 'CNAME') return false;
  if (!lines.length) return true; // A picture, sound or other file without lines
  const code = added => lines.filter(l => !!l.added === added).map(l => l.text.replace(/\?v=\d+/g, '').trim()).filter(t => t && !(/\.(js|go)$/.test(file) && t.startsWith('//'))).join('\n');
  return code(true) !== code(false);
}

// ---------- What a change is about ----------
// A big game.js is split into parts by `// ---------- Title ----------` lines, so a change to one part needn't run everything
const SECTIONS = [[/online|together/i, ['online']], [/input|controller/i, ['pad', 'screens']], [/end screen/i, ['screens', 'scores']], [/./, ['screens']]];
function parts(file, lines) {
  const heads = read(file).split('\n').map((t, i) => ({ at: i + 1, m: /^\s*\/\/ -{5,} (.+?) -{5,}/.exec(t) })).filter(h => h.m);
  if (heads.length < 3) return null;
  return lines.flatMap(l => { const h = heads.filter(h => h.at <= l.at).pop(); return h ? SECTIONS.find(s => s[0].test(h.m[1]))[1] : ['screens']; });
}
const WORDS = [[/\b(guest|host|together|lobby|peer)\b/i, 'online'], [/\bstats\(|CONVOY_STATS/, 'stats'], [/CONVOY_MUSIC/, 'music'], [/getGamepads|CONVOY_PAD/, 'pad']];

// The topics a changed file in a game touches
function about(rest, file, lines) {
  let t;
  if (/(^|\/)(sim|stages|trails|campaign|daily|rules|bots?|land|regions|map|near|pieces|puzzles|packs|days)\.js$|^levels\//.test(rest) && !/^look\//.test(rest)) t = ['rules', 'screens'];
  else if (/^look\//.test(rest)) t = ['land', 'screens'];
  else if (/^(joined|trip)\.js$/.test(rest)) t = ['rules', 'screens', 'trip'];
  else if (/^draw\.js$/.test(rest)) t = ['screens'];
  else if (/^crew\.js$/.test(rest)) t = ['online', 'rules'];
  else if (/replay/.test(rest)) t = ['replay'];
  else if (/sound|music/.test(rest)) t = ['sound'];
  else if (/^(share)\.js$/.test(rest)) t = ['scores', 'screens'];
  else if (/\.(html|css)$/.test(rest)) t = ['screens'];
  else if (rest === 'game.js' && parts(file, lines)) return [...new Set(parts(file, lines))]; // Its parts say what it is, better than any word in it
  else if (/^(game|party)\.js$/.test(rest)) t = ['screens', 'pad'];
  else if (/\.(png|jpe?g|svg|mp3)$/.test(rest)) t = [];
  else t = ['screens', 'rules'];
  if (/\.js$/.test(rest)) for (const [re, topic] of WORDS) if (lines.some(l => re.test(l.text))) t = t.concat(topic);
  return [...new Set(t)];
}
// Shared files: what each is about. Anything not named here counts as screens and online
const SHARED = [[/^3d\/(road|drive)\.js$/, ['rules', 'land', 'screens']], [/^3d\//, ['land', 'screens']], [/^(together|drivers|server|peerjs\.min)\.(js|css)$/, ['online']], [/^(end|scores)\.(js|css)$/, ['scores', 'screens']],
  [/^stats\.js$/, ['stats']], [/^music(\.js|\.css|\/)/, ['music']], [/^sounds\.js$/, ['sound']], [/^pad\.js$/, ['pad']], [/^travel\./, ['travel']], [/^offline\.js$/, ['offline']], [/^(talk|party)\./, ['talk']]];

// ---------- The tests there are ----------
const HELPERS = /(^|\/)(all|run|pick|pick-check|gpu|fast|pretend|load|picture|speed|moved|race|.*-lib)\.js$|trail-crew\/(long\/)?tests\/bot\.js$|(supply-line|winch-out)\/tests\/bot?s?\.js$|trail-boss\/tools\/study\.js$|trail-boss\/tools\/make\.js$/;
// Does the file, or anything beside it that it loads, open a browser?
function browser(file, seen) {
  seen = seen || new Set(); if (seen.has(file)) return false; seen.add(file);
  const s = read(file);
  return /require\('playwright'\)|\.\/pretend\.js/.test(s) || [...s.matchAll(/require\('(\.\/[\w-]+(?:\.js)?)'\)/g)].some(m => browser(path.posix.join(path.posix.dirname(file), m[1].replace(/(\.js)?$/, '.js')), seen));
}
const BY_NAME = [[/^(online|dropped|joining|crewplay)/, ['online'], 60], [/^today-online/, ['online'], 50], [/^pad/, ['pad'], 15], [/^sound/, ['sound'], 90], [/^scores/, ['scores'], 65], [/^replay-watch|^watching/, ['replay'], 100],
  [/^stats/, ['stats'], 20], [/^music/, ['music'], 20], [/^visit/, ['online', 'screens'], 60], [/^trip/, ['trip'], 60], [/^play/, ['screens'], 30]];
function own(game) {
  const dir = 'games/' + game + '/', tests = [];
  if (game === 'no-way-back') return noWayBack();
  for (const folder of ['tests/', 'tools/']) if (has(dir + folder)) for (const f of fs.readdirSync(path.join(root, dir + folder))) {
    const file = dir + folder + f, name = f.replace(/\.js$/, '');
    if (!f.endsWith('.js') || HELPERS.test(file)) continue;
    const web = browser(file), known = BY_NAME.find(b => b[0].test(name));
    tests.push({ game, name, file, web, topics: !web ? ['rules'] : known ? known[1] : ['screens'], size: !web ? 10 : known ? known[2] : 30 });
  }
  return tests;
}
// No Way Back keeps its own list, with sizes and settings, in tests/all.js. Read it from there, so there is only one
let theirs;
function noWayBack() {
  const run = require.resolve('./run.js'); let list = theirs;
  if (!list) {
    require.cache[run] = { id: run, filename: run, loaded: true, exports: (g, l) => { list = theirs = l; } };
    require(path.join(root, 'games/no-way-back/tests/all.js')); delete require.cache[run];
  }
  return list.filter(t => !/^assets\//.test(t.run[0])).map(t => {
    const file = t.run[0], f = path.posix.basename(file, '.js'), web = !(t.env && t.env.PART === 'limits') && browser(file), known = BY_NAME.find(b => b[0].test(f));
    let topics = !web ? (/^(models|elk|canyon|edges)$/.test(f) ? ['land'] : /^(replay)$/.test(f) ? ['rules', 'replay'] : ['rules']) : known ? known[1] : f === 'feel' ? ['screens', 'land'] : ['screens'];
    if (f === 'joined') topics = ['rules', 'trip'];
    return { game: 'no-way-back', name: t.name, file, args: t.run.slice(1), env: t.env, uses: web ? null : t.uses, web, topics, size: t.size, alone: t.alone, late: /^play (?!phone)|^online-(slides|avalanches|traps)|^today-online/.test(t.name) };
  });
}
const shared = (name, topics, args, size, on, more) => Object.assign({ name, file: 'assets/tests/' + name.split(' ')[0] + '.js', args: args || [], web: true, topics, size, on: on || [] }, more);

// ---------- Picking ----------
function pick(changed, release) {
  const all = games(), pages = {}; all.forEach(g => { pages[g] = read('games/' + g + '/index.html'); });
  const topics = new Map(), front = new Set(), sharedTopics = new Set(), tests = new Map(), notes = [], reach = new Map();
  const touch = (g, list) => { if (!topics.has(g)) topics.set(g, new Set()); list.forEach(t => topics.get(g).add(t)); };
  const add = t => tests.set((t.game || '') + ' ' + t.name, t);
  for (const [file, lines] of changed) {
    if (!matters(file, lines)) continue;
    let m;
    if (/(^|\/)(tests|tools)\//.test(file)) {
      // A changed test runs itself. A changed helper runs what loads it
      const dir = path.posix.dirname(file), g = (/^games\/(.+)\/(tests|tools)$/.exec(dir) || [])[1], stem = path.posix.basename(file, '.js');
      if (/pick(-check)?\.js$/.test(file)) add({ name: 'pick-check', file: 'assets/tests/pick-check.js', args: [], web: false, size: 2 });
      else if (g && has(file)) own(g).filter(t => (release || !t.late) && (t.file === file || new RegExp("require\\([^)]*/" + stem + "(\\.js)?'\\)").test(read(t.file)))).forEach(add);
      else if (!g && has(file) && !HELPERS.test(file)) sharedTopics.add('test:' + stem);
      else notes.push(file + ' is shared by several tests. Run one that uses it.');
    } else if ((m = /^games\/([^/]+(?:\/long)?)\/(.+)$/.exec(file)) && pages[m[1]] !== undefined) {
      touch(m[1], about(m[2], file, lines));
      if (lines.some(l => /_GAME\b|localStorage/.test(l.text)) && !m[1].startsWith('trail-crew')) add(own('trail-crew/long').find(t => t.name === 'visits'));
    } else if ((m = /^assets\/(.+)$/.exec(file))) {
      const named = SHARED.find(s => s[0].test(m[1])), t = named ? named[1] : ['screens', 'online'];
      const users = all.filter(g => pages[g].includes('assets/' + m[1]));
      t.forEach(x => sharedTopics.add(x));
      // Before going live, every game that loads it. Until then one that uses it stands for the rest, a flat one if there is one
      const loaded = users.length ? users : /^music\//.test(m[1]) ? [] : all.filter(g => /^3d\//.test(m[1]) && THREE_D.includes(g));
      const one = ['camp-kitchen', 'switchback'].find(g => loaded.includes(g)) || loaded[0];
      (release ? loaded : one ? [one] : []).forEach(g => { touch(g, t); });
      t.forEach(x => { if (!reach.has(x)) reach.set(x, new Set()); (release ? loaded : one ? [one] : []).forEach(g => reach.get(x).add(g)); });
      if (read('index.html').includes('assets/' + m[1])) front.add(file);
    } else if (/^(index\.html|portal\.js|games\.js|style\.css|party\.html|sw\.js|scores\.html|controller\.html|privacy\.html)$/.test(file)) {
      if (file === 'sw.js') sharedTopics.add('offline'); else if (file === 'party.html') sharedTopics.add('talk'); else if (file === 'controller.html') sharedTopics.add('test:controller');
      else if (file === 'scores.html') sharedTopics.add('scores'); else if (file !== 'privacy.html') front.add(file);
    } else notes.push('Nothing is known about ' + file + '. Choose its tests by hand.');
  }

  // No Way Back says which files each test reads. A rules test that doesn't read a changed one can't have changed its answer
  const read_by = t => !t.uses || [...changed.keys()].some(f => t.uses.some(u => f === u || f.startsWith(u + '/')));
  // Each touched game's own tests
  for (const [g, t] of topics) {
    for (const test of own(g)) {
      // Before going live, every browser test of a touched game. Rules tests can only fail if the rules or land changed
      const hit = test.topics.some(x => t.has(x));
      if ((release ? test.web || hit : hit && !test.late) && read_by(test)) add(test);
    }
  }
  // The tests in assets/tests
  const online = g => read('games.js').split(/\n/).some(l => l.includes('games/' + g + '/') && /online:/.test(l)) || has('games/' + g + '/tests/online.js');
  const touched = [...topics.keys()], named = x => (reach.get(x) ? [...reach.get(x)] : []).concat(touched.filter(g => topics.get(g).has(x)));
  const uniq = l => [...new Set(l)];
  const grouped = uniq(named('online').concat(touched.filter(g => topics.get(g).has('screens') && /together\.js/.test(pages[g])))).filter(online).filter(g => !g.startsWith('trail-crew'));
  if (grouped.length) {
    add(shared('group', ['online'], [], 15 + 8 * grouped.length, grouped, { env: { ONLY: grouped.join(',') } }));
    // On the live site a group plays inside the shell, so before release it goes through there too
    if (release) add(shared('group in the shell', ['online'], [], 15 + 8 * grouped.length, grouped, { file: 'assets/tests/group.js', env: { ONLY: grouped.join(','), SHELL_IN: '1' } }));
    grouped.filter(g => has('games/' + g + '/tests/online-lib.js')).forEach(g => add(shared('lobby ' + g, ['online'], [g], 30, [g])));
  }
  if (front.has('index.html') || front.has('portal.js') || front.has('games.js') || front.has('style.css')) { add(shared('group', ['online'], [], 15 + 8 * (grouped.length || 1), grouped.length ? grouped : ['camp-kitchen'], { env: { ONLY: (grouped.length ? grouped : ['camp-kitchen']).join(',') } })); add(shared('travel', ['travel'], [], 30, THREE_D)); }
  for (const [topic, name, size] of [['music', 'music', 20], ['stats', 'stats-games', 20]]) named(topic).forEach(g => add(shared(name + ' ' + g, [topic], [g], size, [g])));
  if (sharedTopics.has('stats')) add(shared('stats', ['stats'], [], 30));
  if (sharedTopics.has('music')) add(shared('radio front', ['music'], ['front'], 60));
  if (sharedTopics.has('travel')) add(shared('travel', ['travel'], [], 30, THREE_D));
  if (sharedTopics.has('offline')) add(shared('offline', ['offline'], [], 90, all));
  if (sharedTopics.has('pad')) add(shared('controller', ['pad'], [], 20));
  if (sharedTopics.has('talk') || [...changed.keys()].some(f => /^assets\/(together|server)\.js$/.test(f))) notes.push('Voice and chat: node assets/tests/call.js, with our own play server running, which takes Go 1.26 to build (see its first lines).');
  if (sharedTopics.has('scores')) notes.push('High scores: node assets/tests/scores.js, with a play server running, which takes Go 1.26 to build (see its first lines).');
  [...sharedTopics].filter(x => x.startsWith('test:')).forEach(x => { const n = x.slice(5); if (n === 'call' || n === 'scores') notes.push('node assets/tests/' + n + '.js needs a play server, which takes Go 1.26 to build.'); else if (n === 'radio' && !release) add(shared('radio front', [], ['front'], 60));
    else if (!tests.has(' ' + n)) add(shared(n, [], [], 60, /^(offline|music|stats-games|radio)$/.test(n) ? all : n === 'group' ? all : [])); });
  // Lobby and group cover what they open. A 3D game there means a graphics card
  const list = [...tests.values()].filter(Boolean);
  list.forEach(t => { t.gpu = t.web && (t.game ? THREE_D.includes(t.game) : (t.on || []).some(g => THREE_D.includes(g))); });
  return { list: list.sort((a, b) => a.web - b.web || a.size - b.size), notes: uniq(notes) };
}

const label = t => t.game ? t.game + ': ' + t.name : t.name + (t.env && t.env.ONLY ? ' (' + t.env.ONLY + ')' : '');

async function main() {
  const args = process.argv.slice(2), flag = n => (args.find(a => a.startsWith('--' + n + '=')) || '').slice(n.length + 3);
  const release = args.includes('--release'), base = flag('base') || 'origin/main';
  // Named files have no diff to read, so any part of them may have changed
  const changed = flag('files') ? new Map(flag('files').split(',').map(f => [f, read(f).split('\n').map((text, i) => ({ at: i + 1, text, added: true }))])) : changes(base);
  const { list, notes } = pick(changed, release), card = require('./gpu.js').card(), can = list.filter(t => card || !t.gpu), cannot = list.filter(t => !card && t.gpu);
  const time = l => { const s = l.reduce((a, t) => a + t.size, 0); return s < 90 ? s + ' s' : Math.round(s / 60) + ' min'; };
  console.log(changed.size + ' changed files, compared with ' + (flag('files') ? 'nothing' : base) + (release ? ', everything they reach' : ', the short list') + '\n');
  if (!list.length) console.log('No tests needed.');
  if (can.length) { console.log('To run, roughly ' + time(can) + ' if run one after another:'); can.forEach(t => console.log('  ' + label(t).padEnd(48) + String(t.size).padStart(4) + ' s' + (t.gpu ? '  3D' : ''))); }
  if (cannot.length) { console.log('\nNOT run here, because this machine has no graphics card (roughly ' + time(cannot) + '):'); cannot.forEach(t => console.log('  ' + label(t))); console.log('Run the same command on a computer that has one.'); }
  notes.forEach(n => console.log('\n' + n));
  if (!args.includes('--run')) { if (can.length) console.log('\nAdd --run to run them.'); return; }
  // Hand them to run.js, which skips what passed before with the same files. Three browser tests run at once unless --together says otherwise
  const together = Math.max(1, +flag('together') || 3);
  const loads = g => [...read('games/' + g + '/index.html').matchAll(/(?:src|href)="(\.\.\/[^"?]+)/g)].map(m => path.posix.join('games/' + g, m[1])).filter(f => !f.endsWith('/'));
  const uses = t => t.game ? ['games/' + t.game].concat(loads(t.game)) : ['assets', 'index.html', 'portal.js', 'games.js', 'style.css', 'party.html', 'sw.js'].concat((t.on || []).map(g => 'games/' + g));
  const run = can.map(t => ({ name: label(t), run: [t.file].concat(t.args || []), env: t.env, uses: uses(t), size: t.size, web: t.web, alone: t.alone }));
  if (cannot.length) process.on('exit', () => { console.log('\nStill to run on a machine with a graphics card: ' + cannot.map(label).join(', ')); if (!process.exitCode) process.exitCode = 2; });
  if (!run.length) return;
  process.argv.splice(2, Infinity, ...(args.includes('--again') ? ['--all'] : [])); await require('./run.js')('picked', run, { web: together });
}
module.exports = { pick, matters };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
