const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');

function launch({missing=null,noCanvas=false,audio,orientation,random=.5}={}){
  let now=1000, callback, timer=0;
  const nodes=new Map(), listeners=new Map(), timers=new Map(), text=[];
  const ctx=new Proxy({fillText(s){text.push(s)}},{get:(o,k)=>o[k]??(()=>{})});
  function el(id){
    if(id===missing)return null;
    if(!nodes.has(id))nodes.set(id,{
      textContent:'',style:{},handlers:new Map(),classList:new Set(),
      setAttribute(){},setPointerCapture(){},getContext:()=>noCanvas?null:ctx,
      addEventListener(k,f){this.handlers.set(k,f)},querySelector:el,
      getBoundingClientRect:()=>({left:0,top:0,width:800,height:500}),
    });
    const n=nodes.get(id);
    n.classList.remove??=n.classList.delete.bind(n.classList);
    return n;
  }
  const win={isSecureContext:true,DeviceMotionEvent:{},DeviceOrientationEvent:{},orientation,
    webkitAudioContext:audio,
    addEventListener(k,f){listeners.set(k,f)},removeEventListener(k,f){if(listeners.get(k)===f)listeners.delete(k)}};
  const sandbox=vm.createContext({
    document:{querySelector:el},window:win,performance:{now:()=>now},
    requestAnimationFrame(f){callback=f},
    setTimeout(fn){timers.set(++timer,fn);return timer},clearTimeout(id){timers.delete(id)},
    Math:Object.assign(Object.create(Math),{random:()=>random}),
  });
  vm.runInContext(fs.readFileSync('game.js','utf8'),sandbox);
  return {
    el, text, timers, listeners,
    read:expr=>vm.runInContext(expr,sandbox),
    click:id=>el(id).handlers.get('click')(),
    event:(id,type,clientX)=>el(id).handlers.get(type)({pointerId:1,clientX,clientY:240}),
    key:(key,type='keydown')=>{let prevented=false;listeners.get(type)({key,preventDefault(){prevented=true}});return prevented;},
    frame(ms){now+=ms;callback(now)},
    begin(){this.frame(1450);this.frame(1);},
  };
}

test('startup gives specific errors for missing controls and unavailable canvas',()=>{
  assert.throws(()=>launch({missing:'#game'}),/Missing microgame element: #game/);
  assert.throws(()=>launch({noCanvas:true}),/2D canvas unavailable/);
});

test('misses spend one life each; the game-over button resets the run',()=>{
  const a=launch({random:.4});
  a.frame(16);
  a.click('#action');
  a.event('#game','pointerdown',100);
  a.event('#game','pointermove',108);
  a.event('#game','pointercancel',108);
  assert.equal(a.key('d'),false);
  a.key('d','keyup');
  a.click('#start');
  for(let i=0;i<4;i++){
    a.begin();
    if(a.read('game.id')==='balance'){
      // Hold a single direction long enough to go off the beam.
      a.event('#right','pointerdown');
      for(let f=0;f<30;f++)a.frame(50);
      a.event('#right','pointerleave');
      assert.equal(a.read('held.right'),false);
    }
    a.frame(5400);
    assert.equal(a.el('#announcement').textContent,'Miss!');
    assert.equal(a.read('lives'),3-i);
    a.frame(16);assert.equal(a.el('#phaseLabel').textContent,'OOPS!');
    a.frame(900);
  }
  assert.equal(a.read('state'),'over');
  assert.match(a.el('.card').innerHTML,/cleared 0 tiny tasks and reached round 4/);
  assert.equal(a.el('#overlay').classList.has('hidden'),false);
  a.frame(16);
  a.click('#restart');
  assert.equal(a.el('#round').textContent,'01');
  assert.equal(a.el('#lives').textContent,'♥ ♥ ♥ ♥ ');
});

test('audio toggle resumes a suspended context and honours mute and absent Web Audio',()=>{
  const tones=[];
  class Audio {
    currentTime=5;
    state='suspended';
    resume(){this.state='running';tones.push('resume')}
    createOscillator(){return {frequency:{},connect(g){return g},start(){tones.push(this.frequency.value)},stop(){}}}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
  }
  const a=launch({audio:Audio});
  a.click('#sound');assert.match(a.el('#sound').textContent,/OFF/);
  a.click('#sound');assert.match(a.el('#sound').textContent,/ON/);
  a.click('#start');a.begin();
  assert.deepEqual(tones,['resume',330,660]);
  a.click('#sound');assert.match(a.el('#sound').textContent,/OFF/);
  a.click('#action');assert.deepEqual(tones,['resume',330,660]);
  const silent=launch();silent.click('#start');silent.begin();
  assert.equal(silent.read('state'),'play');
});

test('pointer dead zones, directional release, and partial swipe marks respect round rules',()=>{
  const a=launch();a.click('#start');
  const win=()=>{assert.equal(a.el('#announcement').textContent,'Nice!');a.frame(901);a.begin()};
  a.begin();a.key('ArrowLeft');a.key('ArrowLeft','keyup');assert.equal(a.read('game.progress'),0);for(let i=0;i<3;i++)a.click('#action');a.frame(0);assert.equal(a.read('state'),'result');win();
  a.click('#action');win();
  a.event('#game','pointerdown',100);
  a.event('#game','pointermove',115);assert.equal(a.read('game.progress'),0);
  a.event('#game','pointermove',140);a.frame(16);
  assert.equal(a.read('game.progress'),1);assert.ok(a.text.includes('✓'));
  a.event('#game','pointermove',180);a.event('#game','pointermove',220);win();
  a.event('#game','pointerdown',220);
  const vel=a.read('game.vel');
  a.event('#game','pointermove',225);assert.equal(a.read('game.vel'),vel);
  a.event('#game','pointermove',200);assert.ok(a.read('game.vel')<vel);
  a.event('#game','pointercancel',200);
  a.event('#left','pointerdown');a.frame(16);a.event('#left','pointerup');
  assert.equal(a.read('held.left'),false);
  a.frame(5300);win();
  a.event('#game','pointerdown',260);
  a.event('#game','pointermove',280);a.event('#game','pointermove',300);
  assert.equal(a.read('game.progress'),1,'moving the same direction does not count twice');
  for(const x of [260,300,260,300,260])a.event('#game','pointermove',x);win();
  a.event('#game','pointerdown',120);a.event('#game','pointermove',400);a.event('#game','pointerup',400);
  assert.equal(a.read('game.x'),400);
  a.event('#right','pointerdown');assert.equal(a.read('game.x'),465);
  a.event('#right','pointercancel');
  a.key('ArrowRight');a.key('ArrowRight');a.key('ArrowRight','keyup');
  assert.equal(a.read('game.x'),595);
  a.key('ArrowRight');a.key('ArrowRight','keyup');win();
});

test('sensor callbacks ignore invalid data and cannot resurrect a disabled subscription',async()=>{
  const a=launch({orientation:'invalid'});
  a.click('#motionToggle');
  await Promise.resolve();await Promise.resolve();
  const shake=a.listeners.get('devicemotion'),tilt=a.listeners.get('deviceorientation');
  assert.equal(typeof shake,'function');assert.equal(typeof tilt,'function');
  const pending=[...a.timers.values()];
  shake({accelerationIncludingGravity:null,acceleration:{x:NaN,y:0,z:0}});
  tilt({beta:null,gamma:0});
  assert.equal(a.read('motionState'),'waiting');
  assert.equal(a.read('tiltState'),'waiting');
  const sample=x=>shake({accelerationIncludingGravity:null,acceleration:{x,y:0,z:0}});
  for(let i=0;i<10;i++)sample(0);
  sample(12); // real movement on the menu is not a microgame action
  assert.equal(a.read('state'),'menu');
  assert.equal(a.read('motionState'),'ready');
  tilt({beta:0,gamma:4});tilt({beta:0,gamma:17});
  assert.ok(a.read('tiltValue')>0,'invalid legacy screen angle falls back to portrait');
  for(const timer of pending)timer();
  assert.equal(a.read('tiltState'),'ready','a previously queued callback cannot expire a ready sensor');
  a.click('#motionToggle');
  assert.equal(a.read('tiltValue'),0);
  for(const timer of pending)timer();
  sample(20);tilt({beta:0,gamma:17});
  assert.equal(a.read('motionState'),'off');
  assert.equal(a.read('tiltState'),'off');
  assert.equal(a.listeners.has('devicemotion'),false);
  assert.equal(a.listeners.has('deviceorientation'),false);
  a.click('#motionToggle');
  await Promise.resolve();await Promise.resolve();
  assert.equal(a.timers.size,2);
  a.click('#motionToggle');
  assert.equal(a.timers.size,0,'switching off clears both pending timeouts');
  const portrait=launch();portrait.click('#motionToggle');await Promise.resolve();await Promise.resolve();
  const sampleTilt=portrait.listeners.get('deviceorientation');
  sampleTilt({beta:0,gamma:0});sampleTilt({beta:0,gamma:25});
  assert.equal(portrait.read('tiltValue'),1);
});
