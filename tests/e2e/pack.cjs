// Plays one mission with only its own files; lists missing and unused pictures. node tests/e2e/pack.cjs <mission> [high|low]
// Needs `npm run build` and `npx vite preview --port 5201` first. URL=<address> tests another one, OUT=<folder> takes the pictures.
const URL=process.env.URL||'http://localhost:5201/#debug';
const {chromium}=require('playwright');const fs=require('fs');const n=+process.argv[2],q=process.argv[3]||'high';(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const c=await b.newContext({viewport:{width:320,height:200}});
await c.addInitScript(([n,q])=>{if(!localStorage.getItem('dark-frontier.progress'))localStorage.setItem('dark-frontier.progress',JSON.stringify({version:1,current:{mission:n,checkpoint:0},unlocked:3,completed:[],logs:[],bestTime:null,best:{}}));localStorage.setItem('dark-frontier.settings',JSON.stringify({quality:q}))},[n,q]);
const p=await c.newPage();let bytes=0,files=0;const warn=new Set();p.on('pageerror',e=>warn.add('ERR '+e.message));p.on('console',m=>{if(/Not in the pack|error/i.test(m.text()))warn.add(m.text().slice(0,160))});p.on('response',async r=>{if(/\/assets\//.test(r.url())&&!/\.(ts|js|css)/.test(r.url())){files++;try{bytes+=(await r.body()).length}catch{}}});
await p.goto(URL);await p.waitForFunction(()=>document.body.dataset.screen==='title',null,{timeout:60000});await p.waitForTimeout(500);const start=[files,Math.round(bytes/1024)];
await p.evaluate(fs.readFileSync(require('path').join(__dirname,'../playthrough.js'),'utf8'));
await p.evaluate(n=>{game.instant=true;game.input.free=true;game.newGame(n);const s=game.player.suit,d=s.damage.bind(s);s.damage=x=>d(x*.4)},n);
const t0=Date.now();let r;do{r=await p.evaluate(()=>{const r=autoplay(30);for(let i=0;i<1;i++)game.frame(.03);return r})}while(r.mode!=='results'&&Date.now()-t0<62000);
const out=await p.evaluate(n=>{const t=[...assets.touched].sort(),want=assets.packFiles(n).pictures;return{touched:t,unused:want.filter(x=>!assets.touched.has(x))}},n);
console.log(JSON.stringify({n,q,end:r.mode+' '+r.stage,start,later:[files-start[0],Math.round(bytes/1024)-start[1]],warn:[...warn],...out}));await b.close()})()
