// Mission 1: a shot at the red button takes the laser wall down, and nobody gets round the fence. node tests/e2e/gate.cjs
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one.
const URL=process.env.URL||'http://localhost:5201/#debug';const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),p=await b.newPage({viewport:{width:320,height:200}});let bad=0;const ok=(n,v)=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n)};p.on('pageerror',e=>{bad++;console.log('ERR',e.stack.slice(0,300))});
await p.goto(URL);await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:50000});
await p.evaluate(async()=>{game.instant=true;game.input.free=true;await game.prepare(1);game.jumpTo(0,1);game.player.suit.damage=()=>0});await p.waitForFunction(()=>game.mode==='play',null,{timeout:40000});
const r=await p.evaluate(()=>{const g=game,m=g.mission,P=g.player,run=n=>{for(let i=0;i<n;i++)g.frame(1/30)},aim=()=>{P.place(1,-30,0);P.yaw=Math.atan2(-2.2,5.3);P.pitch=Math.atan2(1.75-P.eye.y,Math.hypot(2.2,5.3))},shoot=()=>{aim();g.weapon.fire(m.enemies,0)},up=()=>m.city.fence.active,o={};
 m.wear();m.onScan();run(5);shoot();run(40);o.early=up()&&m.stage==='rifle';o.told=/take the rifle/.test(document.getElementById('toast').textContent)&&m.neon.text==='LOCKED';m.uses.find(u=>/Take AR/.test(u.label)).use();run(20);
 P.place(0,-30,0);P.pitch=0;g.weapon.fire(m.enemies,0);o.miss=up()&&m.stage==='fence';
 o.sides=true;for(let x=-16;x<=16;x+=0.1){const q={x,y:0.1,z:-34};for(let i=0;i<120;i++){q.z-=0.05;m.city.level.solid.resolve(q,0.4,1.8,0.45)}if(q.z<-37)o.sides=false}
 shoot();o.hit=m.stage==='avenue';run(8);o.sinks=m.fence.scale.y<0.9&&m.fence.scale.y>0.1;run(40);o.down=!up()&&!m.fence.visible;o.saved=g.progress.current.checkpoint===1;g.retry();o.retry=!up();g.jumpTo(0,1);return o});
ok('no opening without the rifle',r.early);ok('and it says so',r.told);ok('a miss changes nothing',r.miss);ok('no way round the fence',r.sides);ok('the button reacts to a shot',r.hit);ok('the wall sinks',r.sinks);ok('the way is free',r.down);ok('checkpoint saved',r.saved);ok('still open after a restart',r.retry);
await p.waitForTimeout(300);ok('a new start closes it',await p.evaluate(()=>game.mission.city.fence.active&&game.mission.fence.scale.y===1));console.log(bad?`${bad} problems`:'all good');await b.close();process.exit(bad?1:0)})();
