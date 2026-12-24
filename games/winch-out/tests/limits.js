// What each truck can climb on its own, on dry ground and on snow: node tests/limits.js
var L=require('./load.js'),S=L.SIM;
function go(p,i,x,sec,slick){var st=[-12,-19,-26];st[i]=x;var s=new S.Sim({points:p,mud:[],trees:[],starts:st,finish:1e9,par:9,slick:slick});s.active=i;s.input.gas=1;for(var k=0;k<sec*60&&!s.over;k++)s.step();return s.over||s.trucks[i].body.x}
[1,.86].forEach(function(sl){
[[33],[35],[37],[39],[41],[43],[45]].forEach(function(d){var k=Math.tan(d*Math.PI/180);console.log('slick',sl,'slope',d[0],[0,1,2].map(i=>{var x=go([[-35,0],[20,0],[28,8*k],[90,8*k]],i,12,12,sl);return x>28.5?'up':x}).join(' '))});
[.6,.75,.9,1.1,1.3,1.6,1.9].forEach(h=>console.log('slick',sl,'ledge',h,[2.8,7].map(run=>[0,1,2].map(i=>{var x=go([[-35,0],[20,0],[20+h*.38,h-.08],[20.12+h*.38,h],[90,h]],i,20-S.TRUCKS[i].half-run,9,sl);return x>23?'UP':x=='rolled'?x:'no'}).join(' ')).join(' | ')))});
