const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {WebSocket}=require('ws');
const {createGameServer}=require('../server.cjs');
const {game}=require('./harness.cjs');
async function waitFor(predicate){
  const end=Date.now()+3000;
  while(!predicate()){
    if(Date.now()>end)throw Error('Timed out waiting for multiplayer UI');
    await new Promise(resolve=>setTimeout(resolve,5));
  }
}
async function browsers(t){
  const app=createGameServer();app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  t.after(()=>app.close());
  const url='http://127.0.0.1:'+app.server.address().port+'/battleship.html';
  const a=game(t,{url}),b=game(t,{url});
  for(const g of [a,b]){
    g.w.WebSocket=WebSocket;
    g.run("battleShot=async(key,board,shots,prefix,result)=>result;modeSelect.value='online';modeSelect.onchange()");
  }
  a.click('#create-room');
  await waitFor(()=>a.run('onlineSession!==null'));
  const code=a.run('onlineSession.room');
  b.w.document.querySelector('#room-code').value=code;b.click('#join-room');
  await waitFor(()=>a.run("onlineSession.phase==='setup'")&&b.run("onlineSession?.phase==='setup'"));
  return {a,b,app,code};
}
test('two browser clients privately place fleets, alternate shots, and reject repeats',async t=>{
  const {a,b}=await browsers(t);
  a.setup();b.setup();
  assert.equal(a.w.document.querySelector('#fleet-ready').disabled,false);
  a.click('#fleet-ready');
  await waitFor(()=>a.run('onlineSession.locked'));
  assert.equal(a.w.document.querySelector('#setup').hidden,true);
  assert.equal(b.run('enemy.size'),0);
  b.click('#fleet-ready');
  await waitFor(()=>a.run('onlineSession.canFire')&&b.run("onlineSession.phase==='battle'"));
  assert.equal(a.run('occupied.size'),17);assert.equal(a.run('enemy.size'),0);
  assert.equal(b.run('occupied.size'),17);assert.equal(b.run('enemy.size'),0);
  assert.equal(a.w.document.querySelectorAll('#target button').length,100);
  const hit=b.run('[...occupied.keys()][0]');
  await a.run("turn('"+hit+"')");
  await waitFor(()=>b.run('onlineSession.canFire'));
  assert.equal(a.run('playerShots.size'),1);assert.equal(a.run('enemy.size'),1);
  assert.equal(b.run('computerShots.size'),1);
  assert.ok(a.w.document.getElementById('enemy-'+hit).classList.contains('hit'));
  const ownName=b.run("occupied.get('"+hit+"')");
  assert.equal(b.w.document.getElementById(ownName).querySelector('progress').value,b.run("fleet['"+ownName+"']")-1);
  const reply=a.run("coordinates.find(key=>!occupied.has(key))");
  await b.run("turn('"+reply+"')");
  await waitFor(()=>a.run('onlineSession.canFire'));
  await a.run("turn('"+hit+"')");
  assert.match(a.w.document.querySelector('#message').textContent,/Already fired/);
  assert.equal(a.run('playerShots.size'),1);
  assert.equal(a.run('onlineSession.canFire'),true);
});
test('invalid room code can be corrected without refreshing the browser',async t=>{
  const {a,b,code}=await browsers(t);
  const stranger=game(t,{url:a.w.location.href});stranger.w.WebSocket=WebSocket;
  stranger.run("modeSelect.value='online';modeSelect.onchange()");
  stranger.w.document.querySelector('#room-code').value='BADBAD';stranger.click('#join-room');
  await waitFor(()=>stranger.w.document.querySelector('#room-status').textContent.includes('not found'));
  assert.equal(stranger.run('onlineSocket'),null);
  stranger.w.document.querySelector('#room-code').value=code;stranger.click('#join-room');
  await waitFor(()=>stranger.w.document.querySelector('#room-status').textContent.includes('full'));
});
test('locked fleet survives reconnection and restores the player board',async t=>{
  const {a,b}=await browsers(t);
  a.setup();a.click('#fleet-ready');await waitFor(()=>a.run('onlineSession.locked'));
  const saved=a.run("JSON.stringify({room:onlineSession.room,token:onlineSession.token})");
  a.run('onlineSocket.close()');await waitFor(()=>a.run('onlineSocket.readyState===3'));
  const replacement=game(t,{url:a.w.location.href});replacement.w.WebSocket=WebSocket;
  replacement.run("onlineMode=true;modeSelect.value='online';modeSelect.onchange();connectOnline({type:'resume',..."+saved+"})");
  await waitFor(()=>replacement.run('onlineSession?.locked'));
  assert.equal(replacement.run('occupied.size'),17);
  assert.equal(replacement.w.document.querySelectorAll('#grid .occupied').length,17);
  assert.equal(replacement.w.document.querySelector('#undo-place').disabled,true);
  b.setup();b.click('#fleet-ready');
  await waitFor(()=>replacement.run('onlineSession.canFire'));
  assert.equal(replacement.run('enemy.size'),0);
});
test('partially revealed enemy ships render without revealing their full hull',t=>{
  const g=game(t);g.setup();
  g.run("enemy.clear();enemy.set('A1','Carrier');playerShots.add('A1');createBattleRenderer();buildFleets();renderBattle(1)");
  assert.equal(g.run('fleetLayer.children.filter(model=>model.userData.isEnemy).length'),0);
  assert.ok(g.run('effects.children.length')>0);
});

test('a complete online game displays the winner, defeat, stats, and revealed final fleets',async t=>{
  const {a,b}=await browsers(t);
  a.setup();b.setup();a.click('#fleet-ready');b.click('#fleet-ready');
  await waitFor(()=>a.run('onlineSession.canFire'));
  const targets=JSON.parse(b.run('JSON.stringify([...occupied.keys()])'));
  const misses=JSON.parse(a.run('JSON.stringify(coordinates.filter(key=>!occupied.has(key)))'));
  for(let i=0;i<targets.length;i++){
    await a.run("turn('"+targets[i]+"')");
    if(i===targets.length-1)break;
    await waitFor(()=>b.run('onlineSession.canFire'));
    await b.run("turn('"+misses[i]+"')");
    await waitFor(()=>a.run('onlineSession.canFire'));
  }
  await waitFor(()=>a.w.document.querySelector('#end-title')&&b.w.document.querySelector('#end-title'));
  assert.equal(a.w.document.querySelector('#end-title').textContent,'Victory');
  assert.equal(b.w.document.querySelector('#end-title').textContent,'Defeat');
  assert.equal(a.run('enemy.size'),17);assert.equal(b.run('enemy.size'),17);
  assert.equal(a.run('playerShots.size'),17);
  assert.equal(a.w.document.querySelector('.battle-stats thead th:last-child').textContent,'Opponent');
  assert.equal(a.run('onlineSession.canFire'),false);
  const room=a.run('onlineSession.room');
  a.click('#request-rematch');
  await waitFor(()=>b.w.document.querySelector('.rematch-status').textContent.includes('opponent wants'));
  assert.equal(a.w.document.querySelector('#request-rematch').disabled,true);
  b.click('#request-rematch');
  await waitFor(()=>a.run('onlineSession.round===2')&&b.run('onlineSession.round===2'));
  for(const g of [a,b]){
    assert.equal(g.run('onlineSession.room'),room);
    assert.equal(g.run('occupied.size+enemy.size+playerShots.size+computerShots.size'),0);
    assert.equal(g.run('rescuedCrews.size'),0);
    assert.equal(g.run('finished'),false);
    assert.equal(g.w.document.querySelector('#setup').hidden,false);
    assert.equal(g.w.document.querySelector('.end-panel'),null);
    assert.equal(g.w.document.querySelectorAll('#bank button:disabled').length,0);
  }
  a.setup();b.setup();a.click('#fleet-ready');b.click('#fleet-ready');
  await waitFor(()=>a.run('onlineSession.canFire'));
  await a.run("turn('J10')");
  await waitFor(()=>b.run('onlineSession.canFire'));
  assert.equal(a.run('onlineSession.history.length'),1);
  assert.equal(a.run('animatedShots.size'),1);
});

test('online cinematic respects server result without applying a second shot',async t=>{
  const g=game(t);g.setup();
  g.run("onlineMode=true;enemy.clear();enemy.set('A1','Carrier');playerShots.add('A1');const shotsBefore=playerShots.size");
  const result=await g.animate("battleShot('A1',enemy,playerShots,'enemy-','hit Carrier')");
  assert.equal(result,'hit Carrier');
  assert.equal(g.run('playerShots.size'),g.run('shotsBefore'));
  assert.equal(g.w.document.querySelectorAll('#history li').length,0);
});

test('an incoming shot preserves Ship view throughout the attack animation',async t=>{
  const {a,b}=await browsers(t);
  a.setup();b.setup();a.click('#fleet-ready');b.click('#fleet-ready');
  await waitFor(()=>a.run('onlineSession.canFire')&&b.run("onlineSession.phase==='battle'"));
  b.run('shipViewButton.click()');
  assert.equal(b.run('viewingShips'),true);
  await a.run("turn('J10')");
  await waitFor(()=>b.run('onlineSession.canFire'));
  assert.equal(b.run('viewingShips'),true);
  assert.equal(b.run('computerShots.size'),1);
});

test('room invites copy a room-only URL and provide a manual fallback',async t=>{
  const {a,code}=await browsers(t);
  let copied;
  Object.defineProperty(a.w.navigator,'clipboard',{configurable:true,value:{writeText:async value=>{copied=value;}}});
  await a.run('copyInviteButton.onclick()');
  const url=new URL(copied);
  assert.equal(url.searchParams.get('room'),code);
  assert.deepEqual([...url.searchParams.keys()],['room']);
  assert.ok(!copied.includes(a.run('onlineSession.token')));
  Object.defineProperty(a.w.navigator,'clipboard',{value:{writeText:async()=>{throw Error('Permission denied');}}});
  await a.run('copyInviteButton.onclick()');
  assert.equal(a.w.document.querySelector('#invite-link').hidden,false);
  assert.equal(a.w.document.querySelector('#invite-link').value,copied);
});

test('an invitation preselects Online and fills the correct room code',t=>{
  const g=game(t,{url:'http://localhost:8000/battleship.html?room=abc123'});
  assert.equal(g.run('onlineMode'),true);
  assert.equal(g.w.document.querySelector('#room-code').value,'ABC123');
  assert.equal(g.w.document.querySelector('#online-lobby').hidden,false);
});

test('an interrupted deployment connection reconnects automatically to its private room',async t=>{
  const {a,b}=await browsers(t);
  a.setup();b.setup();a.click('#fleet-ready');b.click('#fleet-ready');
  await waitFor(()=>a.run('onlineSession.canFire'));
  const room=a.run('onlineSession.room');
  a.run('const previousConnection=onlineSocket;onlineSocket.close()');
  await waitFor(()=>a.run('onlineSocket!==previousConnection&&onlineSocket.readyState===1&&onlineSession.canFire'));
  assert.equal(a.run('onlineSession.room'),room);
  assert.equal(a.run('occupied.size'),17);
  assert.equal(a.run('enemy.size'),0);
});
