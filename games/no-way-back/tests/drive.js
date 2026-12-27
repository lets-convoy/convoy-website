// Checks every No Way Back stage that's ready to race, then races it with scripted players: node games/no-way-back/tests/drive.js
// STAGE=elephant runs one stage, and STAGE=mountains only the rivers, jumps and hills. WHY=1 says where trucks came to grief. What it checks is in race.js.
'use strict';
var RACE = require('./race.js'), only = process.env.STAGE, STAGES = window.HOT_STAGES;
if (!only || only === 'mountains') STAGES.filter(function (st) { return st.haul; }).forEach(RACE.mountains);
STAGES.forEach(function (st, n) { if (!only || st.id === only) RACE.stage(st, n); });
console.log(RACE.failed.length ? '\n' + RACE.failed.length + ' checks failed' : '\nAll good'); process.exitCode = RACE.failed.length ? 1 : 0;
