// Restart, Continue and the pause menu of mission 1: right numbers at once, a question before progress is lost, nobody attacks before the first step. node tests/e2e/restart.cjs
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one.
const URL=process.env.URL||'http://localhost:5201/#debug';const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),p=await b.newPage({viewport:{width:960,height:540}});let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n,x)};p.on('pageerror',e=>{bad++;console.log('ERR',e.message)});
await p.addInitScript(()=>{localStorage.setItem('dark-frontier.settings',JSON.stringify({quality:'low'}));Element.prototype.requestPointerLock=()=>Promise.reject(new Error('no'))});
await p.goto(URL);await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:50000});
const hud=()=>p.evaluate(()=>({cell:document.getElementById('cell').textContent,real:String(game.weapon.cell),camera:game.engine.camera.position.distanceTo(game.player.eye)<.3,overlay:!document.getElementById('capture').hidden})),focus=()=>p.evaluate(()=>document.activeElement.textContent),mode=()=>p.evaluate(()=>game.mode),sees=t=>p.evaluate(t=>document.getElementById('panel-body').textContent.includes(t),t);
await p.evaluate(()=>{game.input.free=true;game.jumpTo(1,1);game.weapon.cells.rifle=34;0});await p.waitForTimeout(700);
// The menu opens under a resting mouse.
await p.mouse.move(480,300);await p.waitForTimeout(300);await p.keyboard.press('KeyP');await p.waitForTimeout(500);ok('pause starts on Resume',await focus()==='Resume',await focus());
await p.mouse.move(470,330,{steps:3});await p.waitForTimeout(100);ok('a mouse that moves still takes the highlight',await focus()!=='Resume',await focus());
await p.click('text=Restart from checkpoint');await p.waitForTimeout(300);ok('restart asks first and names the checkpoint',await mode()==='paused'&&await sees('The avenue'));
if(await mode()==='paused'){await p.keyboard.press('Escape');await p.waitForTimeout(200);ok('Esc goes back to the pause menu',await sees('Resume'));await p.click('text=Quit to title');await p.waitForTimeout(200);ok('quit asks first',await mode()==='paused')}
// Back to the title and on again: the panels are right while the game waits for a click.
await p.evaluate(()=>{game.toTitle();document.getElementById('cell').textContent;game.weapon.cells.rifle=34;game.input.asleep=false;game.input.free=false;0});await p.waitForTimeout(300);
await p.evaluate(()=>{game.continueGame();0});await p.waitForTimeout(700);const h=await hud();ok('panels show the restored cell before the first click',h.overlay&&h.cell===h.real&&h.cell==='40',JSON.stringify(h));ok('and the view is that of the player',h.camera);
// Standing still at a checkpoint is safe; walking on is not.
const r=await p.evaluate(()=>{const g=game,draw=g.engine.renderer.render,out=[];g.input.free=true;g.input.asleep=false;g.engine.renderer.setAnimationLoop(null);g.engine.renderer.render=()=>{};
 const most=(n,f)=>{let k=0;for(let i=0;i<n;i++){f?.();g.frame(1/30);k=Math.max(k,g.mission.threat())}return k};
 for(const c of [1,2,3,4]){g.jumpTo(c,1);out.push([c,+most(450).toFixed(2)])}
 g.jumpTo(1,1);g.player.suit.damage=()=>0;const walk=most(450,()=>g.input.held.add('forward'));g.input.release();g.jumpTo(1,1);g.weapon.fire(g.mission.enemies,0);const shot=g.arena.grace===null;g.engine.renderer.render=draw;return{out,walk,shot}});
ok('nobody notices a player who has not moved',r.out.every(([,k])=>k===0),JSON.stringify(r.out));ok('after the first steps they do',r.walk>=2,r.walk);ok('a shot ends it as well',r.shot);
// The mark keeps clear of messages and of the prompt.
const m=await p.evaluate(()=>{const g=game;g.instant=true;g.progress.current=null;g.jumpTo(0,1);g.engine.renderer.render=()=>{};const box=e=>e.getBoundingClientRect(),over=(a,c)=>a.left<c.right-2&&a.right>c.left+2&&a.top<c.bottom-2&&a.bottom>c.top+2;let n=0,bad=0;
 g.hud.toast('Checkpoint saved');g.hud.toast('Exploration suit online');for(const e of document.getElementById('toast').children)e.style.animation='none';
 for(const [x,z] of [[-3.4,-17.5],[-4,-18.4],[0,-20],[-6.8,-17.8]])for(let k=0;k<60;k++)for(const t of [-.6,-.3,0,.3,.6]){g.player.place(x,z,k/60*6.283);g.player.pitch=t;g.frame(1/60);const e=document.querySelector('#markers .goal');if(!e||e.style.display==='none')continue;n++;const q=box(e),pr=document.getElementById('prompt');if(!pr.hidden&&over(q,box(pr))||[...document.getElementById('toast').children].some(c=>over(q,box(c))))bad++}return{n,bad}});
ok('the mark keeps clear of messages and the prompt',m.n>500&&!m.bad,JSON.stringify(m));
console.log(bad?`${bad} problems`:'all good');await b.close();process.exit(bad?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,300));process.exit(1)});
