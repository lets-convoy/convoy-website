// Loads the rules without a page.
var fs = require('fs'), path = require('path'), vm = require('vm');
global.window = global.window || {};
['sim.js', 'trails.js'].forEach(function (f) { var p = path.join(__dirname, '..', f); if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, 'utf8'), p); });
module.exports = { SIM: window.WINCH_SIM, TRAILS: window.WINCH_TRAILS };
