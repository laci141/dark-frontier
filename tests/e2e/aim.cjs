// Phone: the view only follows a machine while the thumb turns or fires, never against the thumb; slow thumbs aim finely. node tests/e2e/aim.cjs
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one.
const URL=process.env.URL||'http://localhost:5201/#debug';const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),c=await b.newContext({viewport:{width:740,height:360},hasTouch:true,isMobile:true}),p=await c.newPage();let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n,x)};p.on('pageerror',e=>{bad++;console.log('ERR',e.stack.slice(0,300))});
await c.addInitScript(()=>localStorage.setItem('dark-frontier.settings',JSON.stringify({quality:'low',autoFire:true})));
await p.goto(URL);await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:50000});
const ev=(f,a)=>p.evaluate(f,a);
// The page is driven step by step at 30 frames per second, so the speed of this computer does not matter.
await ev(()=>{game.instant=true;game.jumpTo(1,1);game.engine.renderer.setAnimationLoop(null);game.player.suit.damage=()=>0;const m=game.mission;m.enemies.forEach((e,i)=>{e.think=()=>{};if(i)e.pos.set(0,-50,0)});
 const P=game.player,e=m.enemies[0],f=P.forward();e.pos.set(P.pos.x+f.x*9,P.pos.y+1-e.middle,P.pos.z+f.z*9);game.solid.clear=()=>true;
 window.face=o=>{const d=e.center().sub(P.eye);P.yaw=Math.atan2(-d.x,-d.z)+o;P.pitch=Math.asin(d.y/d.length());game.input.addLook(0,0);game.input.release()};
 window.run=(n,x=0)=>{for(let i=0;i<n;i++){if(x)game.input.addLook(x,0);game.step?game.step(1/30):game.frame(1/30)}};
 window.off=()=>{const d=e.center().sub(P.eye);let a=P.yaw-Math.atan2(-d.x,-d.z);return Math.atan2(Math.sin(a),Math.cos(a))};0});
let r=await ev(()=>{face(.1);run(1);const a=off();run(30);return[a,off()]});ok('still without a thumb',Math.abs(r[0]-r[1])<.002,r.map(v=>v.toFixed(3)).join());
r=await ev(()=>{face(.1);run(1);const a=off();run(8,.004);return[a,off()]});ok('helps the thumb towards it',r[0]-r[1]>.028,r.map(v=>v.toFixed(3)).join());
r=await ev(()=>{face(.08);run(1);const a=off();run(15,-.02);return[a,off()]});ok('lets the thumb leave',r[1]-r[0]>.12,r.map(v=>v.toFixed(3)).join());
r=await ev(()=>{const w=game.weapon;w.cells.rifle=40;game.mission.enemies[0].mood='attack';for(let i=0;i<40;i++){face(0);run(1)}const a=w.cell;game.input.fire();run(3);return[a,w.cell]});ok('fires only when the button is pressed',r[0]===40&&r[1]<40,r.join());
const swipe=(gap)=>ev(async gap=>{const l=document.querySelector('#touch .look');face(1.5);run(20);const y=game.player.yaw;let t=0;const E=(n,x)=>{const e=new PointerEvent(n,{pointerId:7,clientX:x,clientY:150,bubbles:true});Object.defineProperty(e,'timeStamp',{value:1000+t});l.dispatchEvent(e)};E('pointerdown',400);for(let i=1;i<=20;i++){t+=gap;E('pointermove',400+i*3)}E('pointerup',460);run(30);return Math.abs(game.player.yaw-y)},gap);
const slow=await swipe(60),fast=await swipe(3);ok('slow thumb turns less',slow<fast*.6&&slow>.05,`${slow.toFixed(3)} ${fast.toFixed(3)}`);
console.log(bad?`${bad} problems`:'all good');await b.close();process.exit(bad?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,400));process.exit(1)});
