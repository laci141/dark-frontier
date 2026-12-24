// The spoken lines must stay clear of the middle, where people aim, and of the panels and buttons. node tests/e2e/lines.cjs <pc|phone> [mission ...]
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one, OUT=<folder> takes the pictures.
const URL=process.env.URL||'http://localhost:5201/#debug',S=(process.env.OUT||require('os').tmpdir())+'/',kind=process.argv[2]||'pc',phone=kind==='phone',missions=process.argv.slice(3).map(Number);
const SIZES=phone?[[844,390],[667,375],[740,360],[915,412],[1180,820]]:[[1100,620],[1920,1080],[1366,768],[1240,700],[960,540],[800,600],[720,720]];
// On phones they lie 2 px above the two panels.
// The longest line in the game, the longest log and an ordinary one.
const TEXTS=[['Dr. Hana Okoye','LONG'],['Ilya','You are doing well, Mara. Keep to the left wall, there is a guard on the bridge.']];
const {chromium}=require('playwright');(async()=>{
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),c=await b.newContext({viewport:{width:SIZES[0][0],height:SIZES[0][1]},hasTouch:phone,isMobile:phone});
  await c.addInitScript(()=>localStorage.setItem('dark-frontier.settings',JSON.stringify({quality:'low'})));
  const p=await c.newPage();let bad=0;p.on('pageerror',e=>{bad++;console.log('ERR',e.stack.slice(0,300))});
  await p.goto(URL);await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:50000});
  for(const n of missions.length?missions:[4]){
    await p.evaluate(async n=>{game.instant=true;game.input.free=true;await game.prepare(n);game.jumpTo(1,n);game.player.suit.damage=()=>0;game.mission.say=()=>{}},n);await p.waitForFunction(()=>game.mode==='play');await p.waitForTimeout(900);
    for(const [w,h] of n===(missions[0]||4)?SIZES:SIZES.slice(0,1)){
      await p.setViewportSize({width:w,height:h});
      for(const [who,text] of TEXTS){
        const r=await p.evaluate(([who,text])=>{
          const pr=document.getElementById('prompt');pr.hidden=false;pr.textContent='Take the control rod';document.getElementById('weapon-name').textContent='Longline Rail';game.hud.say(who,text==='LONG'?'It reads the light. It wants light that comes back with an answer. If you hear this, do not switch the emitter off in anger, and do not let anybody else do it for you.':text,60);
          const box=e=>{const r=e.getBoundingClientRect();return{id:e.id||e.dataset.id,x:r.left,y:r.top,r:r.right,b:r.bottom}},s=box(document.getElementById('subtitle'));
          const others=[...document.querySelectorAll('#suit,#weapon,#objective,#prompt,#stick,#touch button')].filter(e=>e.offsetParent!==null||e.getClientRects().length).map(box).filter(o=>o.r>o.x);
          const near=Math.min(...['suit','weapon'].map(i=>document.getElementById(i).getBoundingClientRect().top))-s.b;return{gap:Math.round(near*10)/10,top:Math.round(s.y),low:Math.round(s.b),wide:Math.round(s.r-s.x),clear:Math.round((s.y-innerHeight/2)/innerHeight*100),hits:others.filter(o=>o.x<s.r-1&&o.r>s.x+1&&o.y<s.b-1&&o.b>s.y+1).map(o=>o.id),out:s.b>innerHeight||s.x<0||s.r>innerWidth}},[who,text]);
        // A tenth of the height below the crosshair is always free; an ordinary line keeps further away.
        const ok=(!phone||r.gap>=1&&r.gap<=3)&&!r.hits.length&&!r.out&&r.clear>=(text==='LONG'?10:18);if(!ok)bad++;console.log(ok?'ok  ':'FAIL',`mission ${n}`,`${w}x${h}`,text==='LONG'?'long    ':'ordinary',JSON.stringify(r));
      }
      await p.waitForTimeout(700);await p.screenshot({path:`${S}line-${kind}-${n}-${w}.png`});
    }
    await p.setViewportSize({width:SIZES[0][0],height:SIZES[0][1]});
  }
  console.log(bad?`${bad} problems`:'all good');await b.close();process.exit(bad?1:0);
})();
