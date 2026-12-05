const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {stripTypeScriptTypes}=require('node:module');
const {chromium}=require('playwright');
const {spawnSync}=require('node:child_process');
const {tmpdir}=require('node:os');
const {createInstrumenter}=require('../../tools/coverage/node_modules/istanbul-lib-instrument');
const {createCoverageMap}=require('../../tools/coverage/node_modules/istanbul-lib-coverage');
const root=path.resolve(__dirname,'../..');
const source=fs.readFileSync(path.join(root,'game.ts'),'utf8');
const code=stripTypeScriptTypes(createInstrumenter({esModules:false,parserPlugins:['typescript'],compact:false,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false}).instrumentSync(source,'game.ts'));
async function main(){
const assets={'/':['text/html','index.html'],'/style.css':['text/css','style.css'],'/game.js':['text/javascript',null]};
const server=http.createServer((req,res)=>{const a=assets[new URL(req.url,'http://127.0.0.1').pathname];if(!a){res.writeHead(204).end();return;}res.writeHead(200,{'content-type':a[0]}).end(a[1]?fs.readFileSync(path.join(root,a[1])):code);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
 const page=await browser.newPage(), url='http://127.0.0.1:'+server.address().port;
 await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
 await page.addInitScript(()=>{
   Object.defineProperty(window,'DeviceMotionEvent',{configurable:true,value:{requestPermission:()=>new Promise(resolve=>{window.completeShake=resolve;})}});
   Object.defineProperty(window,'DeviceOrientationEvent',{configurable:true,value:{requestPermission:()=>Promise.reject(new Error('permission broker fault'))}});
   Math.random=()=>0.75;
 });
 await page.clock.install();
 await page.clock.pauseAt(new Date(Date.now()+1000));
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);
 const toggle=page.locator('#motionToggle'), status=page.locator('#motionStatus');
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 await toggle.click();
 await page.waitForFunction(()=>document.querySelector('#motionStatus').textContent.includes('Tilt: error'));
 assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 await toggle.click(); await page.evaluate(()=>window.completeShake('granted'));
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 assert.match(await status.innerText(),/off/);
 await toggle.click(); await page.evaluate(()=>window.completeShake('denied'));
 await page.waitForFunction(()=>document.querySelector('#motionStatus').textContent.includes('permission denied'));
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 await page.locator('#sound').click();
 await page.locator('#start').click();
 await page.clock.runFor(1600);
 assert.equal(await page.locator('#controlTitle').innerText(),'THE POKE');
 for(const key of ['Space','Enter','Space'])await page.keyboard.press(key);
 await page.clock.runFor(30);
 assert.equal(await page.locator('#phaseLabel').innerText(),'NICE!');
 assert.deepEqual(errors,[]);
 const raw=await page.evaluate(()=>globalThis.__coverage__);
 assert.deepEqual(Object.keys(raw),['game.ts']);
 const directory=fs.mkdtempSync(path.join(tmpdir(),'smooth-moves-combined-'));
 try {
   const unit=spawnSync(process.execPath,['--require','./tools/coverage/run.cjs','--test',
     'tests/game.test.cjs','tests/motion.test.cjs','tests/startup.test.cjs','tests/round-journey.test.cjs'],
     {cwd:root,env:{...process.env,SMOOTH_MOVES_COVERAGE_DIR:directory},stdio:'inherit'});
   if(unit.error)throw unit.error;
   assert.equal(unit.status,0);
   const map=createCoverageMap({});
   for(const file of fs.readdirSync(directory))map.merge(JSON.parse(fs.readFileSync(path.join(directory,file),'utf8')));
   assert.deepEqual(map.files(),['game.ts']);
   const browserCounters=JSON.parse(JSON.stringify(raw['game.ts']));
   const unitCounters=map.fileCoverageFor('game.ts').data;
   for(const key of ['statementMap','fnMap','branchMap'])assert.deepEqual(browserCounters[key],unitCounters[key]);
   map.merge({'game.ts':browserCounters});
   const {lines,branches}=map.getCoverageSummary();
   console.log(JSON.stringify({lines,branches}));
 } finally {fs.rmSync(directory,{recursive:true,force:true});}
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1});
