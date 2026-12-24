// Beats every boss, reloads the page and checks that Continue starts after the fight; then the machines around the rods. node tests/e2e/saves.cjs [low|high]
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one, OUT=<folder> takes the pictures.
const URL=process.env.URL||'http://localhost:5201/#debug',S=(process.env.OUT||require('os').tmpdir())+'/',q=process.argv[2]||'low';
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),c=await b.newContext({viewport:{width:960,height:540}});
  await c.addInitScript(k=>localStorage.setItem('dark-frontier.settings',JSON.stringify({quality:k})),q);
  const p=await c.newPage();let bad=0;const check=(name,ok,more='')=>{if(!ok)bad++;console.log(ok?'ok  ':'FAIL',name,more)};
  p.on('pageerror',e=>{bad++;console.log('ERR',e.stack.slice(0,400))});
  const open=async()=>{await (p.url().startsWith('http')?p.reload():p.goto(URL));await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:50000});await p.evaluate(()=>{game.instant=true;game.input.free=true})};
  const play=()=>p.waitForFunction(()=>game.mode==='play',null,{timeout:50000});
  const state=()=>p.evaluate(()=>({n:game.mission.number,stage:game.mission.stage,save:JSON.parse(localStorage.getItem('dark-frontier.progress')).current}));
  await open();
  for(const n of [1,2,3,4,5]){
    await p.evaluate(async n=>{await game.prepare(n);const last=n===1?6:n===2?4:3;game.jumpTo(last,n)},n);await play();
    await p.evaluate(()=>{const m=game.mission;game.player.suit.damage=()=>0;for(let i=0;i<30;i++)game.frame(1/30);m.boss.health=0;m.boss.die(game.player.pos);for(let i=0;i<30;i++)game.frame(1/30)});
    const won=await state();check(`mission ${n}: saved after the boss`,won.stage==='finish'&&won.save.mission===n&&won.save.checkpoint===(n===1?7:n===2?5:4),JSON.stringify(won));
    await open();await p.evaluate(()=>game.continueGame());await play();await p.waitForTimeout(1500);
    const back=await state();check(`mission ${n}: Continue starts after the fight`,back.n===n&&back.stage==='finish'&&await p.evaluate(()=>!game.mission.boss&&!game.mission.enemies.length),JSON.stringify(back));
    await p.screenshot({path:`${S}after${n}-${q}.png`});
    // The way to the console must be free, and the mission must end there.
    await p.evaluate(fs.readFileSync(path.join(__dirname,'../playthrough.js'),'utf8'));const r=await p.evaluate(()=>window.autoplay(40));check(`mission ${n}: can be finished from there`,r.mode==='results',JSON.stringify({mode:r.mode,t:r.t,pos:r.pos}));
    check(`mission ${n}: counts as completed`,await p.evaluate(n=>game.progress.completed.includes(n)&&game.progress.current===null,n));
  }
  // Mission 4: a beaten machine stays down after a death and after a reload, a new start brings everything back.
  const alive=()=>p.evaluate(()=>game.mission.enemies.filter(e=>e.alive).length),kill=n=>p.evaluate(n=>{game.mission.enemies.filter(e=>e.alive).slice(0,n).forEach(e=>{e.health=0;e.die(game.player.pos)});game.frame(1/30)},n);
  const die=()=>p.evaluate(()=>{delete game.player.suit.damage;game.player.suit.reset();for(let i=0;i<9&&game.mode==='play';i++)game.hurt(500,null);const m=game.mode;game.retry();return m});
  await p.evaluate(async()=>{await game.prepare(4);game.jumpTo(2,4)});await play();const all=await alive();check('rods: all machines at the start',all===15,all);
  await kill(5);check('rods: the player died',await die()==='dead');await play();check('rods: five stay down after a death',await alive()===10,await alive());
  await p.evaluate(()=>game.mission.uses.find(u=>/nest/.test(u.scan)).use());const saved=(await state()).save;check('rods: saved with the rod',saved.extra.includes(0)&&saved.extra.length===6,JSON.stringify(saved));
  await open();await p.evaluate(()=>game.continueGame());await play();check('rods: workshop and corridor wait after a reload',await alive()===4,await alive());
  await kill(4);await open();await p.evaluate(()=>game.continueGame());await play();check('rods: without a save they are back',await alive()===4,await alive());
  await p.evaluate(()=>{game.newGame(4)});await p.evaluate(()=>{for(let i=0;i<3&&game.mode==='film';i++)game.skip()});await play();check('rods: a new game starts clean',await p.evaluate(()=>game.mission.found.size+game.mission.beaten.size===0));
  console.log(bad?`${bad} problems`:'all good');await b.close();process.exit(bad?1:0);
})();
