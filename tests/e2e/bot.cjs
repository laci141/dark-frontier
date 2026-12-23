// The automatic player goes through one mission. M=<mission> node tests/e2e/bot.cjs <checkpoint> <seconds> [god]
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one, OUT=<folder> takes the pictures.
const URL=process.env.URL||'http://localhost:5201/#debug';
const {chromium}=require('playwright');const fs=require('fs');(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:320,height:200}});p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)));
await p.goto(URL);await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:50000});await p.evaluate(async()=>{game.instant=true;for(const n of (window.__only||[1,2,3,4,5]))await game.prepare(n)});await p.evaluate(fs.readFileSync(require('path').join(__dirname,'../playthrough.js'),'utf8'));
const from=+(process.argv[2]||0),secs=+(process.argv[3]||400);await p.evaluate(f=>{const g=window.game;g.input.free=true;const[n,c]=f;if(c)g.jumpTo(c,n);else g.newGame(n)},[+(process.env.M||1),from]);
const t0=Date.now();let r;do{r=await p.evaluate(o=>window.autoplay(20,o),{god:process.argv[4]==='god'})}while(r.t<secs&&r.mode!=='results'&&Date.now()-t0<98000);
for(const l of r.log)console.log(`${from}|`,JSON.stringify(l));delete r.log;console.log(`${from}| END`,JSON.stringify(r),((Date.now()-t0)/1000).toFixed(0)+'s');await b.close()})()
