// Phone: the walking stick and turning. node tests/e2e/move.cjs
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one.
const URL=process.env.URL||'http://localhost:5201/#debug';const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),c=await b.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true}),p=await c.newPage();let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n,x)};p.on('pageerror',e=>{bad++;console.log('ERR',e.stack.slice(0,300))});
await c.addInitScript(()=>localStorage.setItem('dark-frontier.settings',JSON.stringify({quality:'low'})));
await p.goto(URL);await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:50000});const ev=(f,a)=>p.evaluate(f,a);
// Driven step by step at 60 frames per second, so the speed of this computer does not matter.
await ev(()=>{game.instant=true;game.jumpTo(1,1);game.engine.renderer.setAnimationLoop(null);game.engine.renderer.render=()=>{};game.player.suit.damage=()=>0;game.mission.enemies.forEach(e=>{e.think=()=>{};e.pos.set(0,-50,0)});
 let t=1000;window.E=(sel,type,x,y,id=5)=>{const e=new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,bubbles:true});Object.defineProperty(e,'timeStamp',{value:t});document.querySelector('#touch '+sel).dispatchEvent(e)};
 window.run=n=>{for(let i=0;i<n;i++){game.frame(1/60);t+=1000/60}};window.wait=ms=>{t+=ms};
 window.home=()=>{run(40);game.player.place(0,-45,0);run(2)};0});
const M='.move';
let r=await ev(M=>{const o=[];for(const [x,y] of [[20,370],[25,250],[80,382],[150,300]]){home();E(M,'pointerdown',x,y);run(30);o.push(+Math.hypot(game.player.pos.x,game.player.pos.z+45).toFixed(2));E(M,'pointerup',x,y)}return o},M);ok('a resting thumb does not walk, at the rim either',Math.max(...r)<.02,r.join());
r=await ev(M=>{home();E(M,'pointerdown',100,300);E(M,'pointermove',107,240);run(60);const q=[game.player.pos.x,game.player.pos.z+45];E(M,'pointerup',107,240);return q},M);ok('forward is straight with a slightly slanted thumb',Math.abs(r[0]/r[1])<.03&&r[1]<-3,r.map(v=>v.toFixed(2)).join());
r=await ev(M=>{home();E(M,'pointerdown',100,300);E(M,'pointermove',145,255);run(20);const q=[game.player.vel.x,game.player.vel.z];E(M,'pointerup',145,255);return q},M);ok('diagonals still work',Math.abs(r[0]/-r[1]-1)<.1,r.map(v=>v.toFixed(2)).join());
r=await ev(M=>{home();E(M,'pointerdown',100,320);E(M,'pointermove',100,170);run(40);E(M,'pointermove',100,270);run(30);const v=game.player.vel.z;E(M,'pointerup',100,270);return v},M);ok('100 px back turn forward into backward',r>1.5,r.toFixed(2));
r=await ev(M=>{home();E(M,'pointerdown',100,300);const o=[];for(const d of [15,30,60]){E(M,'pointermove',100,300-d);run(45);o.push(-game.player.vel.z)}E(M,'pointerup',100,240);run(3);return o},M);ok('small push walks slowly',r[0]<1&&r[1]<2.8&&r[2]>4,r.map(v=>v.toFixed(2)).join());
// A finger at constant speed whose events come unevenly, as real screens send them.
r=await ev(()=>{home();const L='.look',Y=[];E(L,'pointerdown',400,150,8);let x=400,y=game.player.yaw;for(let i=0;i<70;i++){const gap=[1,2,1,0][i%4];for(let k=0;k<gap;k++){x+=3.2;wait(gap===2&&k===0?-7:0);E(L,'pointermove',x,150,8);wait(gap===2&&k===0?7:0)}run(1);Y.push(y-game.player.yaw);y=game.player.yaw}E(L,'pointerup',x,150,8);const s=Y.slice(20),a=s.reduce((q,v)=>q+v)/s.length;return[a*180/Math.PI/3.2,Math.sqrt(s.reduce((q,v)=>q+(v-a)**2,0)/s.length)/a]});ok('turning is even',r[1]<.3,`${r[0].toFixed(3)} deg per px, unevenness ${(r[1]*100).toFixed(0)}%`);
r=await ev(()=>{home();const L='.look',y=game.player.yaw;E(L,'pointerdown',400,150,8);for(let i=1;i<=12;i++){run(1);E(L,'pointermove',400+i*25,150,8)}E(L,'pointerup',700,150,8);run(40);return Math.abs(game.player.yaw-y)*180/Math.PI});ok('a quick swipe of 300 px turns by 50 to 85 degrees',r>50&&r<85,r.toFixed(0));
console.log(bad?`${bad} problems`:'all good');await b.close();process.exit(bad?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,400));process.exit(1)});
