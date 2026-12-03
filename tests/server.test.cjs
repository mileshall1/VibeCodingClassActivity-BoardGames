const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {WebSocket}=require('ws');
const {createGameServer,validateFleet}=require('../server.cjs');
function fleet(){
  const entries=[];
  for(const [index,[name,length]] of Object.entries({Carrier:5,Battleship:4,Cruiser:3,Submarine:3,Destroyer:2}).entries()){
    for(let c=1;c<=length;c++)entries.push(['ABCDEFGHIJ'[index]+c,name]);
  }
  return entries;
}
async function start(t,options={}){
  const app=createGameServer(options);
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  t.after(()=>app.close());
  const address='http://127.0.0.1:'+app.server.address().port;
  async function client(){
    const ws=new WebSocket(address.replace('http:','ws:')+'/socket');
    const messages=[],waiters=[];
    let round;
    ws.on('message',raw=>{
      const message=JSON.parse(raw);
      if(message.type==='state')round=message.round;
      const waiter=waiters.find(item=>item.match(message));
      if(waiter){waiters.splice(waiters.indexOf(waiter),1);clearTimeout(waiter.timer);waiter.resolve(message);}
      else messages.push(message);
    });
    await once(ws,'open');
    return {
      ws,
      send:message=>ws.send(JSON.stringify({...message,...(['place','fire','ack','rematch','invalid'].includes(message.type)?{round:message.round??round}:{})})),
      next(match=()=>true){
        const index=messages.findIndex(match);
        if(index>=0)return Promise.resolve(messages.splice(index,1)[0]);
        return new Promise((resolve,reject)=>{
          const waiter={match,resolve};
          waiter.timer=setTimeout(()=>reject(Error('Timed out waiting for server message')),2500);
          waiters.push(waiter);
        });
      },
      state(match=()=>true){return this.next(m=>m.type==='state'&&match(m));},
      error(){return this.next(m=>m.type==='error');}
    };
  }
  return {app,address,client};
}
async function room(t){
  const server=await start(t),a=await server.client(),b=await server.client();
  a.send({type:'create'});const created=await a.state();
  b.send({type:'join',room:created.room});
  await a.state(s=>s.phase==='setup');await b.state();
  a.send({type:'place',fleet:fleet()});await a.state(s=>s.ready[0]);await b.state(s=>s.ready[0]);
  b.send({type:'place',fleet:fleet()});
  const first=await a.state(s=>s.phase==='battle'),second=await b.state(s=>s.phase==='battle');
  return {...server,a,b,created,first,second};
}
async function ack(a,b,id){
  a.send({type:'ack',id});b.send({type:'ack',id});
  await a.state(s=>!s.pending);await b.state(s=>!s.pending);
}
test('server accepts legal touching ships and rejects malformed fleets',()=>{
  assert.equal(validateFleet(fleet()).size,17);
  assert.throws(()=>validateFleet([]),/five/);
  const overlap=fleet();overlap[1]=overlap[0];assert.throws(()=>validateFleet(overlap),/overlap/);
  const outside=fleet();outside[0]=['A11','Carrier'];assert.throws(()=>validateFleet(outside),/Invalid/);
  const bent=fleet();bent[0]=['J10','Carrier'];assert.throws(()=>validateFleet(bent),/straight/);
  const unknown=fleet();unknown[0]=['A1','Canoe'];assert.throws(()=>validateFleet(unknown),/Invalid/);
});
test('server serves the game and online client without exposing dependency or test files',async t=>{
  const {address}=await start(t);
  assert.equal((await fetch(address+'/')).status,200);
  assert.match(await (await fetch(address+'/online.js')).text(),/connectOnline/);
  assert.equal((await fetch(address+'/node_modules/ws/package.json')).status,404);
});
test('rooms assign two seats and keep all enemy ships private',async t=>{
  const {first,second,a,b}=await room(t);
  assert.equal(first.seat,0);assert.equal(second.seat,1);
  assert.equal(first.own.length,17);assert.deepEqual(first.enemy,[]);
  assert.equal(second.own.length,17);assert.deepEqual(second.enemy,[]);
  assert.equal(first.canFire,true);assert.equal(second.canFire,false);
  b.send({type:'fire',key:'J10'});
  assert.match((await b.error()).message,/turn/);
  a.send({type:'fire',key:'Z99'});
  assert.match((await a.error()).message,/coordinate/);
});
test('miss and hit are authoritative and turns wait for both animation acknowledgements',async t=>{
  const {a,b}=await room(t);
  a.send({type:'fire',key:'J10'});
  const miss=await a.state(s=>s.lastShot?.id===1);await b.state(s=>s.lastShot?.id===1);
  assert.equal(miss.lastShot.result,'miss');assert.equal(miss.canFire,false);
  b.send({type:'fire',key:'A1'});assert.match((await b.error()).message,/Wait/);
  await ack(a,b,1);
  b.send({type:'fire',key:'E1'});
  const hit=await a.state(s=>s.lastShot?.id===2),enemyView=await b.state(s=>s.lastShot?.id===2);
  assert.equal(hit.lastShot.result,'hit Destroyer');
  assert.deepEqual(enemyView.enemy,[['E1','Destroyer']]);
  assert.equal(hit.own.length,17);
  await ack(a,b,2);
});
test('repeated shots are illegal and do not consume the turn',async t=>{
  const {a,b}=await room(t);
  for(const [client,key,id] of [[a,'J10',1],[b,'J10',2]]){
    client.send({type:'fire',key});
    await a.state(s=>s.lastShot?.id===id);await b.state(s=>s.lastShot?.id===id);
    await ack(a,b,id);
  }
  a.send({type:'fire',key:'J10'});assert.match((await a.error()).message,/Already fired/);
  a.send({type:'fire',key:'E1'});
  const next=await a.state(s=>s.lastShot?.id===3);
  assert.equal(next.history.length,3);assert.equal(next.lastShot.key,'E1');
});
test('sinking all five ships wins, reveals fleets only at the end, and prevents more shots',async t=>{
  const {a,b}=await room(t);
  const targets=fleet().map(([key])=>key);
  let id=0;
  for(let i=0;i<targets.length;i++){
    const shotId=++id;
    a.send({type:'fire',key:targets[i]});
    const shot=await a.state(s=>s.lastShot?.id===shotId);
    await b.state(s=>s.lastShot?.id===shotId);
    if(i===targets.length-1){
      assert.equal(shot.winner,0);assert.equal(shot.phase,'finished');
      assert.equal(shot.enemy.length,17);assert.equal(shot.shots.length,17);
      b.send({type:'fire',key:'A1'});assert.match((await b.error()).message,/Wait/);break;
    }
    await ack(a,b,id);
    const replyId=++id;
    const miss=(i<10?'J':'I')+(i%10+1);
    b.send({type:'fire',key:miss});
    await b.state(s=>s.lastShot?.id===replyId);
    await a.state(s=>s.lastShot?.id===replyId);
    await ack(a,b,id);
  }
});
test('disconnect pauses play and a private token resumes the same seat',async t=>{
  const {a,b,client,second,created}=await room(t);
  b.ws.close();await once(b.ws,'close');
  const paused=await a.state(s=>!s.connected[1]);
  assert.equal(paused.canFire,false);
  a.send({type:'fire',key:'A1'});assert.match((await a.error()).message,/connect/);
  const wrong=await client();wrong.send({type:'resume',room:created.room,token:'wrong'});
  assert.match((await wrong.error()).message,/resume/);
  const resumed=await client();resumed.send({type:'resume',room:created.room,token:second.token});
  const state=await resumed.state();
  assert.equal(state.seat,1);assert.equal(state.own.length,17);
  assert.equal((await a.state(s=>s.connected[1])).canFire,true);
  const full=await client();full.send({type:'join',room:created.room});
  assert.match((await full.error()).message,/full/);
});

test('server rejects malformed messages, invalid rooms, and locked fleet changes',async t=>{
  const {a,b,client,created}=await room(t);
  const extra=await client();
  extra.ws.send('{');assert.equal((await extra.error()).type,'error');
  extra.send({type:'fire',key:'A1'});assert.match((await extra.error()).message,/first/);
  extra.send({type:'join',room:'XXXXXX'});assert.match((await extra.error()).message,/not found/);
  extra.send({type:'resume',room:created.room,token:created.token});assert.match((await extra.error()).message,/another browser/);
  a.send({type:'create'});assert.match((await a.error()).message,/Already/);
  a.send({type:'place',fleet:fleet()});assert.match((await a.error()).message,/locked/);
  b.send({type:'invalid'});assert.match((await b.error()).message,/Unknown/);
});

test('rematch requires both votes, resets fleets in the same room, and rejects stale round actions',async t=>{
  const {app,a,b,created}=await room(t);
  a.send({type:'rematch'});assert.match((await a.error()).message,/Finish/);
  // Arrange a finished match; the win path is already exercised by the full-game test.
  await app.store.update(created.room,state=>{
    state.phase='finished';state.winner=0;state.lastShot=null;state.pending=null;
  });
  a.send({type:'rematch'});
  const firstVote=await a.state(s=>s.rematch[0]);await b.state(s=>s.rematch[0]);
  assert.equal(firstVote.phase,'finished');assert.deepEqual(firstVote.rematch,[true,false]);
  b.send({type:'rematch'});
  const rematch=await a.state(s=>s.round===2);await b.state(s=>s.round===2);
  assert.equal(rematch.room,created.room);assert.equal(rematch.phase,'setup');
  assert.deepEqual(rematch.own,[]);assert.deepEqual(rematch.enemy,[]);
  assert.deepEqual(rematch.shots,[]);assert.deepEqual(rematch.ready,[false,false]);
  a.send({type:'place',round:1,fleet:fleet()});
  assert.match((await a.error()).message,/different round/);
  a.send({type:'place',fleet:fleet()});await a.state(s=>s.ready[0]);await b.state(s=>s.ready[0]);
  b.send({type:'place',fleet:fleet()});
  assert.equal((await a.state(s=>s.phase==='battle')).canFire,true);
});

test('Vercel websocket routing accepts original and rewritten endpoint paths',async t=>{
  const {address}=await start(t,{socketPaths:['/socket','/api/socket']});
  for(const endpoint of ['/socket','/api/socket']){
    const ws=new WebSocket(address.replace('http:','ws:')+endpoint);
    await once(ws,'open');
    ws.send(JSON.stringify({type:'create'}));
    const [raw]=await once(ws,'message');
    assert.equal(JSON.parse(raw).phase,'waiting');
    ws.close();await once(ws,'close');
  }
});
