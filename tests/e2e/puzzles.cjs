// Missions 2 and 3: no lock-out before the Overseer, mirrors explained once, late bow pick-up keeps the goal. node tests/e2e/puzzles.cjs
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one.
const URL=process.env.URL||'http://localhost:5201/#debug';const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),p=await b.newPage({viewport:{width:320,height:200}});let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n,x)};p.on('pageerror',e=>{bad++;console.log('ERR',e.stack.slice(0,300))});
await p.addInitScript(()=>localStorage.setItem('dark-frontier.settings',JSON.stringify({quality:'low'})));await p.goto(URL);await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:50000});
await p.evaluate(async()=>{game.instant=true;game.input.free=true;game.engine.renderer.setAnimationLoop(null);game.engine.renderer.render=s=>s.updateMatrixWorld();await game.prepare(2);await game.prepare(3);
 window.run=n=>{for(let i=0;i<n;i++)game.frame(1/30)};window.fresh=(c,n)=>{game.progress.current=null;game.jumpTo(c,n);game.player.suit.damage=()=>0;for(const e of game.mission.enemies)e.think=()=>{};run(5);return game.mission}});
for(const [name,x,z] of [['generator hall',-19,-72],['data centre',19,-62],['cold laboratory',19,-84],['observation laboratory',0,-98],['yard',0,-40],['atrium',8,-80]]){
 const r=await p.evaluate(([x,z])=>{const m=fresh(3,2);m.uses.find(u=>u.scan==='Main terminal').use();game.player.place(x,z,0);run(8*30);const q=game.player.pos;return{stage:m.stage,x:Math.round(q.x),z:Math.round(q.z)}},[x,z]);
 const kept=name==='atrium';ok(`Overseer arrives while in the ${name}`,r.stage==='overseer'&&(kept?r.x===x&&r.z===z:Math.abs(r.x)<15&&r.z<-44&&r.z>-94),JSON.stringify(r))}
const m=await p.evaluate(()=>{const m=fresh(1,3),hint=()=>document.getElementById('obj-hint').textContent;game.player.place(-60,-72,0);run(30);const at=hint(),u=m.uses.find(u=>u.label==='Turn the mirror');for(let i=0;i<5;i++)u.use();const q=m.talk.filter(t=>/Turn my mirrors/.test(t.line.text)).length;game.player.place(0,-60,0);run(5);return{at,q,away:hint()}});
ok('the goal panel explains the mirrors',/three mirrors/.test(m.at)&&/^Left:/.test(m.away),JSON.stringify(m));
ok('the mirror line is not repeated at every turn',m.q<=1,String(m.q));
const w=await p.evaluate(()=>{const m=fresh(0,3);game.player.place(0,-46,0);run(10);const a=m.goal.toArray().join();m.uses.find(u=>/bow/i.test(u.label)).use();run(3);return{stage:m.stage,a,b:m.goal.toArray().join()}});
ok('a late bow pick-up keeps the relay goal',w.stage==='relays'&&w.a===w.b,JSON.stringify(w));
console.log(bad?`${bad} problems`:'all good');await b.close();process.exit(bad?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,400));process.exit(1)});
