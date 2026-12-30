// Runs a game's tests side by side, and leaves out those that passed before with the same files. A game lists its tests in its own tests/all.js, as No Way Back does.
//   all.js              what has changed
//   all.js --all        everything. Do this before a release
//   all.js online play  only tests whose names start like that
// JOBS=3 sets how many run at once. A test that runs longer than LIMIT minutes (15) is stopped, so a stuck one can't stall the rest. Each test's output is in the folder it names at the end, and failures are printed.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { spawn, execFileSync } = require('child_process'), root = path.join(__dirname, '../..');
// Each test draws with the graphics card, where there is one
const card = path.join(__dirname, 'gpu.js');
const args = process.argv.slice(2), every = args.includes('--all'), only = args.filter(a => a[0] !== '-');

function files(at) { const f = path.resolve(root, at); if (!fs.existsSync(f)) return []; return fs.statSync(f).isDirectory() ? fs.readdirSync(f).sort().flatMap(n => n === 'node_modules' || n[0] === '.' ? [] : files(at + '/' + n)) : [at]; }
const known = {}; function print(f) { return known[f] = known[f] || crypto.createHash('sha1').update(fs.readFileSync(path.resolve(root, f))).digest('hex'); }

// Tests close their own browsers. In case one is stopped halfway, note every program it starts, and close any still there when it's over. Only ever its own: by number, and only if the command is still the same
// Windows has no ps that can say this, so there the list is empty
function table() { if (process.platform === 'win32') return []; return execFileSync('ps', ['-axo', 'pid=,ppid=,command='], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').map(l => l.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map(m => ({ pid: +m[1], from: +m[2], what: m[3] })); }
const running = new Map();
function look() { let all; try { all = table(); } catch (e) { return; } running.forEach((mine, pid) => { const family = new Set([pid].concat([...mine.keys()])); for (let n = -1; n !== family.size;) { n = family.size; all.forEach(p => { if (family.has(p.from)) family.add(p.pid); }); } all.forEach(p => { if (p.pid !== pid && family.has(p.pid) && !mine.has(p.pid)) mine.set(p.pid, p.what); }); }); }
function sweep(pid) { const mine = running.get(pid); running.delete(pid); if (!mine || !mine.size) return 0; let left; try { left = table().filter(p => mine.get(p.pid) === p.what); } catch (e) { return 0; } left.forEach(p => { try { process.kill(p.pid, 'SIGKILL'); } catch (e) {} }); return left.length; }

// how.web: at most this many of the tests marked `web`, which open a browser, at the same time
// tests: [{ name, run: [file, ...arguments], env, uses: [files and folders it depends on], alone: true for one that needs the computer to itself, needs: how many places it takes, for a page that has to keep up, size: rough seconds }]
module.exports = async function (game, tests, how) {
  const browsers = how && how.web || Infinity, LIMIT = (+process.env.LIMIT || 15) * 60000;
  const JOBS = +process.env.JOBS || Math.max(2, Math.floor(os.cpus().length / 2)), store = path.join(os.tmpdir(), 'convoy-tests-' + game + '.json'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'convoy-' + game + '-')), began = Date.now();
  let passed = {}; try { passed = JSON.parse(fs.readFileSync(store, 'utf8')); } catch (e) {}
  // A test's mark is every file it uses, so any change to one runs it again
  const mark = t => crypto.createHash('sha1').update([process.version, JSON.stringify([t.run, t.env || 0])].concat([...new Set(t.uses.concat(t.run[0], 'assets/tests/run.js', 'assets/tests/gpu.js').flatMap(files))].filter(f => !/\.(md|txt)$/.test(f)).map(f => f + print(f))).join('\n')).digest('hex');
  let list = tests.filter(t => !only.length || only.some(o => t.name.startsWith(o))); if (!list.length) { console.log('No test is called that. There are: ' + tests.map(t => t.name).join(', ')); process.exit(1); }
  list.forEach(t => { t.mark = mark(t); }); const all = list.length; if (!every) list = list.filter(t => !passed[t.mark]); if (all > list.length) console.log(all - list.length + ' of ' + all + ' passed before with the same files. --all runs them too');
  const watch = setInterval(look, 3000); ['SIGINT', 'SIGTERM', 'SIGHUP'].forEach(s => process.on(s, () => { look(); [...running.keys()].forEach(pid => { try { process.kill(pid, 'SIGKILL'); } catch (e) {} sweep(pid); }); process.exit(130); }));
  // A free port from the computer itself, because another session may be testing at the same time
  const port = () => new Promise(done => { const s = require('net').createServer().listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => done(n)); }); });
  const slow = [], failed = [];
  async function go(t, again) {
    const peer = await port();
    return new Promise(done => {
      const file = path.join(out, t.name.replace(/\W+/g, '-') + (again ? '-again' : '') + '.txt'), to = fs.openSync(file, 'w'), at = Date.now(), pictures = path.join(out, t.name.replace(/\W+/g, '-')); fs.mkdirSync(pictures, { recursive: true });
      const child = spawn(process.execPath, ['--require', card].concat(t.run.map(a => a === 'PICTURES' ? pictures : a)), { cwd: root, stdio: ['ignore', to, to], env: Object.assign({}, process.env, { PEER: String(peer) }, t.env) });
      try { os.setPriority(child.pid, 10); } catch (e) {} // Give way to whatever else the computer is doing
      // Stopping it takes its browsers too. Windows can end a whole family at once. And if it still won't go, stop waiting for it
      let late, stuck, over = false; const stop = () => { fs.writeSync(to, '\nFAIL stopped after ' + LIMIT / 60000 + ' minutes\n'); look(); if (process.platform === 'win32') try { execFileSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' }); } catch (e) {} child.kill('SIGKILL'); stuck = setTimeout(() => ended(1), 10000); };
      running.set(child.pid, new Map()); late = setTimeout(stop, LIMIT);
      const ended = async code => { if (over) return; over = true; clearTimeout(late); clearTimeout(stuck); fs.closeSync(to); if ([...running.get(child.pid).keys()].length) await new Promise(r => setTimeout(r, 1000)); const left = sweep(child.pid); if (left) { console.log('      ' + t.name + ' left ' + left + ' programs running. They are closed now'); } const s = Math.round((Date.now() - at) / 1000); t.took = s; done({ code, s, file }); };
      child.on('close', ended);
    });
  }
  function keep(t) { let now = {}; try { now = JSON.parse(fs.readFileSync(store, 'utf8')); } catch (e) {} now[t.mark] = Date.now(); const keys = Object.keys(now).sort((a, b) => now[b] - now[a]).slice(0, 2000); fs.writeFileSync(store, JSON.stringify(Object.fromEntries(keys.map(k => [k, now[k]])))); }
  const last = f => fs.readFileSync(f, 'utf8').trim().split('\n').pop().slice(0, 110);
  async function one(t) { const r = await go(t); if (r.code === 0) { keep(t); console.log('ok    ' + t.name.padEnd(22) + String(r.s).padStart(4) + ' s  ' + last(r.file)); } else { console.log('...   ' + t.name.padEnd(22) + String(r.s).padStart(4) + ' s  failed, will try again alone'); slow.push(t); } }
  // Another session's tests may be running too, so split the computer between them
  const others = () => { try { return table().filter(p => p.pid !== process.pid && /^\S*node\S* \S*tests\/all\.js( |$)/.test(p.what)).length; } catch (e) { return 0; } }, share = () => Math.max(1, Math.floor(JOBS / (1 + others())));
  // Timed tests want a quiet computer. Wait for one, but no longer than three minutes each
  const quiet = async () => { for (let n = 0; n < 36 && os.loadavg()[0] > os.cpus().length * 1.2; n++) await new Promise(r => setTimeout(r, 5000)); };
  // The longest first, so none is left running by itself at the end
  const line = list.filter(t => !t.alone).sort((a, b) => (b.size || 10) - (a.size || 10)); let busy = 0, open = 0;
  await new Promise(done => { (function more() {
    if (!line.length && !busy) return done(); const room = share();
    for (let i = 0; i < line.length; i++) { const t = line[i], need = Math.min(room, t.needs || 1); if (t.web && open >= browsers) continue; if (busy + need <= room) { line.splice(i--, 1); busy += need; open += t.web ? 1 : 0; one(t).then(() => { busy -= need; open -= t.web ? 1 : 0; more(); }); } else break; }
  })(); });
  for (const t of list.filter(t => t.alone)) { await quiet(); await one(t); }
  // A crowded computer can fail a timed test, so a failure gets one more go by itself. It's still named, because a test that often needs this is worth a look
  for (const t of slow) { await quiet(); const r = await go(t, true); if (r.code === 0) { keep(t); console.log('ok    ' + t.name.padEnd(22) + String(r.s).padStart(4) + ' s  only passed the second time, alone'); } else { failed.push(t); console.log('FAIL  ' + t.name + '\n' + fs.readFileSync(r.file, 'utf8').trim().split('\n').filter((l, i, a) => /FAIL|PROBLEM|rror/.test(l) || i > a.length - 6).slice(0, 25).map(l => '      ' + l.slice(0, 400)).join('\n')); } }
  clearInterval(watch); console.log('\n' + (failed.length ? failed.length + ' of ' + list.length + ' failed: ' + failed.map(t => t.name).join(', ') : 'All ' + list.length + ' passed') + ' in ' + Math.round((Date.now() - began) / 1000) + ' s, ' + list.reduce((a, t) => a + (t.took || 0), 0) + ' s of tests. Output and pictures: ' + out);
  process.exitCode = failed.length ? 1 : 0;
};
