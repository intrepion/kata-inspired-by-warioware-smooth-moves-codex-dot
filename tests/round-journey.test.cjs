const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');
test('plays seven distinct rounds and clears the two-stage finale through real input handlers',()=>{
 let now=1000, nextFrame;
 const nodes=new Map(), windowHandlers=new Map();
 function el(id){
  if(!nodes.has(id)) nodes.set(id,{textContent:'',style:{},handlers:new Map(),
   addEventListener(k,f){this.handlers.set(k,f)},setPointerCapture(){},setAttribute(){},
   classList:{add(){},remove(){}},getBoundingClientRect(){return {left:0,top:0,width:800,height:500}},
   getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{})})}});
  return nodes.get(id);
 }
 const code=fs.readFileSync('game.js','utf8');
 const c=vm.createContext({document:{querySelector:el},window:{
   addEventListener(k,f){windowHandlers.set(k,f)},removeEventListener(){},
 },performance:{now:()=>now},requestAnimationFrame(f){nextFrame=f},Math:Object.assign(Object.create(Math),{random:()=>.5}),__coverage__:globalThis.__coverage__});
 vm.runInContext(code,c);
 const click=id=>el(id).handlers.get('click')();
 const frame=ms=>{now+=ms;nextFrame(now)};
 const key=(type,k,repeat=false)=>windowHandlers.get(type)({key:k,repeat,preventDefault(){}});
 const pointer=(type,clientX)=>el('#game').handlers.get(type)({pointerId:1,clientX,clientY:250});
 function round(n, title, play){
   assert.equal(el('#round').textContent,String(n).padStart(2,'0'));
   assert.equal(el('#controlTitle').textContent,title);
   frame(1450);frame(1);
   assert.equal(el('#phaseLabel').textContent,'HURRY!');
   play(); assert.equal(el('#announcement').textContent,'Nice!');
   frame(900);
 }
 click('#start');
 round(1,'THE POKE',()=>{key('keydown',' ');key('keydown',' ',true);key('keydown','Enter');assert.notEqual(el('#announcement').textContent,'Nice!');pointer('pointerdown',200);pointer('pointerup',200)});
 round(2,'THE PRESS',()=>key('keydown',' '));
 round(3,'THE SWEEP',()=>{pointer('pointerdown',100);for(const x of [170,240,310])pointer('pointermove',x);pointer('pointercancel',310)});
 round(4,'THE TILT',()=>{key('keydown','ArrowLeft');key('keyup','ArrowLeft');frame(5300)});
 round(5,'THE SHAKE',()=>{for(let i=0;i<6;i++){const k=i%2?'ArrowLeft':'ArrowRight';key('keydown',k);key('keyup',k)}});
 round(6,'THE SLIDE',()=>{pointer('pointerdown',120);pointer('pointermove',650);pointer('pointerup',650)});
 round(7,'THE POINTER',()=>pointer('pointerdown',400));
 round(8,'THE GRAND FINALE',()=>{for(let i=0;i<5;i++)click('#action');assert.notEqual(el('#announcement').textContent,'Nice!');click('#action')});
 assert.equal(el('#round').textContent,'09');
 assert.equal(el('#lives').textContent,'♥ ♥ ♥ ♥ ');
});
