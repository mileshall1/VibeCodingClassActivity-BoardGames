const test=require('node:test');
const assert=require('node:assert/strict');
const {game}=require('./harness.cjs');
test('sound toggle synchronizes page and battle controls and saves preference',t=>{
  const g=game(t);
  g.run('createBattleRenderer()');
  g.click('#mute-sound');
  for(const button of g.w.document.querySelectorAll('[data-sound-toggle]')){
    assert.equal(button.textContent,'Enable sound');
    assert.equal(button.getAttribute('aria-pressed'),'true');
  }
  assert.equal(g.w.localStorage.getItem('battleship-muted'),'true');
  g.w.document.querySelectorAll('[data-sound-toggle]')[1].click();
  assert.equal(g.run('soundMuted'),false);
  assert.equal(g.w.localStorage.getItem('battleship-muted'),'false');
});
test('audio synthesizes launch, splash, impact, and explosion and stays silent when muted',t=>{
  const g=game(t),calls=[];
  function node(){
    return {gain:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}},
      frequency:{setValueAtTime(value){calls.push(value);},exponentialRampToValueAtTime(){}},
      connect(){},disconnect(){calls.push('disconnect');},
      start(){calls.push('start');},stop(){if(this.onended)this.onended();}};
  }
  g.w.AudioContext=class{
    constructor(){this.currentTime=0;this.sampleRate=400;this.state='suspended';this.destination={};}
    createGain(){return node();}
    createBuffer(channels,length){return {getChannelData:()=>new Float32Array(length)};}
    createBufferSource(){return node();}
    createBiquadFilter(){return node();}
    createOscillator(){return node();}
    resume(){calls.push('resume');this.state='running';return Promise.resolve();}
  };
  for(const kind of ['launch','miss','hit','sunk'])g.run("playBattleSound('"+kind+"')");
  assert.equal(calls.filter(value=>value==='start').length,8);
  for(const frequency of [2400,800,1500,700])assert.ok(calls.includes(frequency));
  g.click('#mute-sound');
  const before=calls.length;
  g.run("playBattleSound('sunk')");
  assert.equal(calls.length,before);
  assert.equal(g.run('masterVolume.gain.value'),0);
});
test('animation settings persist and skip resolves damage without opening a cinematic',async t=>{
  const g=game(t);g.setup();
  g.w.document.querySelector('#animation-speed').value='skip';
  g.w.document.querySelector('#animation-speed').onchange();
  assert.equal(g.w.localStorage.getItem('battleship-speed'),'skip');
  assert.equal(g.run('currentAnimationSpeed()'),0);
  const key=g.run('coordinates.find(k=>!enemy.has(k))');
  assert.equal(await g.run("battleShot('"+key+"',enemy,playerShots,'enemy-')"),'miss');
  assert.equal(g.run('battleScreen.style.display'),'none');
  assert.equal(g.run('playerShots.size'),1);
  g.run("const destroyer=[...enemy].filter(([,name])=>name==='Destroyer').map(([k])=>k);playerShots.add(destroyer[0])");
  assert.equal(await g.run("battleShot(destroyer[1],enemy,playerShots,'enemy-')"),'sunk Destroyer');
  assert.equal(g.run('rescuedCrews.size'),1);
});
test('fast flight resolves the same shot with fewer animation frames',async t=>{
  const normal=game(t),fast=game(t);
  normal.setup();fast.setup();
  fast.w.document.querySelector('#animation-speed').value='fast';
  let normalFrames=0,fastFrames=0;
  const normalFrame=normal.frame,fastFrame=fast.frame;
  normal.frame=()=>{normalFrames++;normalFrame();};
  fast.frame=()=>{fastFrames++;fastFrame();};
  const normalKey=normal.run('coordinates.find(k=>!enemy.has(k))');
  const fastKey=fast.run('coordinates.find(k=>!enemy.has(k))');
  assert.equal(await normal.animate("battleShot('"+normalKey+"',enemy,playerShots,'enemy-')"),'miss');
  assert.equal(await fast.animate("battleShot('"+fastKey+"',enemy,playerShots,'enemy-')"),'miss');
  assert.ok(fastFrames<normalFrames/2);
});
test('smoke gets larger and denser as a ship loses more cells',t=>{
  const g=game(t);g.setup();
  g.run("const carrier=[...occupied].filter(([,name])=>name==='Carrier').map(([k])=>k);computerShots.add(carrier[0]);updateFire(1);const smallSmoke=effects.children.find(mesh=>mesh.material===smokeMaterial).geometry.parameters.radius;computerShots.add(carrier[1]);computerShots.add(carrier[2]);updateFire(1)");
  assert.ok(g.run('effects.children.find(mesh=>mesh.material===smokeMaterial).geometry.parameters.radius>smallSmoke'));
  assert.equal(g.run('effects.children.filter(mesh=>mesh.material===smokeMaterial).length'),6);
});
