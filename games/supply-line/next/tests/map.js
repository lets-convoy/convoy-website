// The page only offers Frostpine Pass, so the tests that need another map ask for it here.
module.exports = async function (p, map) {
  await p.route('**/game.js', async function (r) { await r.fulfill({ contentType: 'text/javascript', body: require('fs').readFileSync(require('path').join(__dirname, '..', 'game.js'), 'utf8').replace("r.id === 'frost'", "r.id === '" + map + "'") }); });
};
