const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {fork}=require('node:child_process');
const path=require('node:path');
const crypto=require('node:crypto');
const {createClient}=require('redis');
const {WebSocket}=require('ws');
const {RedisRoomStore,MemoryRoomStore,createRoomStore,serializeRoom,deserializeRoom}=require('../room-store.cjs');

const redisURL=process.env.TEST_REDIS_URL;
function fleet(){
  const entries=[];
  Object.entries({Carrier:5,Battleship:4,Cruiser:3,Submarine:3,Destroyer:2}).forEach(([name,length],r)=>{
    for(let c=1;c<=length;c++)entries.push(['ABCDEFGHIJ'[r]+c,name]);
  });
  return entries;
}
function sample(code='ABC123'){
  return {code,players:[{token:'private',connectionId:'one',leaseUntil:Date.now()+75000,board:new Map(fleet()),shots:new Set(['J10'])},null],phase:'waiting',round:1,rematch:new Set(),turn:0,winner:null,history:[],lastShot:null,pending:null,touched:Date.now()};
}
test('room serialization preserves fleets, shots, and pending acknowledgements',()=>{
  const room=sample();
  room.pending={id:1,acks:new Set([0])};room.rematch.add(1);
  const restored=deserializeRoom(serializeRoom(room));
  assert.equal(restored.players[0].board.size,17);
  assert.ok(restored.players[0].shots.has('J10'));
  assert.ok(restored.pending.acks.has(0));assert.ok(restored.rematch.has(1));
  assert.equal(deserializeRoom(null),null);
});
test('production requires Redis and local development can explicitly use memory',()=>{
  assert.throws(()=>createRoomStore({requireRedis:true,redisUrl:''}),/REDIS_URL/);
  assert.equal(createRoomStore({requireRedis:false,redisUrl:''}).kind,'memory');
});
test('constructing a server leaves Redis idle until its first active request',async()=>{
  const {createGameServer}=require('../server.cjs');
  const app=createGameServer({redisUrl:'redis://127.0.0.1:1'});
  try{
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(app.store.client.isOpen,false);
    assert.equal(app.store.subscriber.isOpen,false);
    assert.equal(app.store.connectionPromise,undefined);
  }finally{await app.close();}
});
test('memory store preserves atomic updates and expires abandoned rooms',async()=>{
  const store=new MemoryRoomStore({ttlSeconds:.03});
  assert.equal(await store.create(sample()),true);
  assert.equal(await store.create(sample()),false);
  const original=await store.get('ABC123');
  original.players[0].board.clear();
  assert.equal((await store.get('ABC123')).players[0].board.size,17);
  const revision=(await store.get('ABC123')).revision;
  await store.update('ABC123',()=>false);
  assert.equal((await store.get('ABC123')).revision,revision);
  await new Promise(resolve=>setTimeout(resolve,40));
  assert.equal(await store.get('ABC123'),null);
  await assert.rejects(store.update('ABC123',()=>{}),/not found/);
  await store.close();
});
async function redisEnvironment(t){
  const prefix='battleship-test-'+crypto.randomBytes(10).toString('hex');
  const admin=createClient({url:redisURL});
  admin.on('error',()=>{});await admin.connect();
  t.after(async()=>{
    for await(const keys of admin.scanIterator({MATCH:prefix+':room:*'}))if(keys.length)await admin.del(keys);
    admin.destroy();
  });
  const stores=[];
  t.after(async()=>{await Promise.all(stores.map(store=>store.close()));});
  async function store(options={}){
    const instance=new RedisRoomStore({url:redisURL,prefix,...options});
    stores.push(instance);await instance.ready;return instance;
  }
  return {prefix,admin,store};
}
const redisTest=(name,fn)=>test(name,{skip:!redisURL,timeout:20000},fn);
redisTest('independent Redis clients share rooms and notify the other instance',async t=>{
  const env=await redisEnvironment(t);
  const a=await env.store(),b=await env.store();
  let notified;
  const received=new Promise(resolve=>{notified=resolve;});
  const unsubscribe=b.subscribe(code=>{if(code==='ABC123')notified();});
  assert.equal(await a.create(sample()),true);
  await received;unsubscribe();
  const state=await b.get('ABC123');
  assert.equal(state.players[0].board.size,17);
  assert.equal(await b.create(sample()),false);
});
redisTest('simultaneous Redis transactions do not lose updates or corrupt room state',async t=>{
  const env=await redisEnvironment(t),a=await env.store(),b=await env.store();
  const room=sample();room.counter=0;await a.create(room);
  await Promise.all(Array.from({length:24},(_,i)=>(i%2?a:b).update('ABC123',state=>{state.counter++;})));
  assert.equal((await a.get('ABC123')).counter,24);
  assert.equal((await b.get('ABC123')).revision,25);
  const before=(await a.get('ABC123')).revision;
  await a.update('ABC123',()=>false);
  assert.equal((await b.get('ABC123')).revision,before);
});
redisTest('Redis room state survives closing clients and its TTL removes abandoned rooms',async t=>{
  const env=await redisEnvironment(t);
  const a=await env.store({ttlSeconds:1});await a.create(sample());
  await a.close();
  const b=await env.store({ttlSeconds:1});
  assert.equal((await b.get('ABC123')).players[0].board.size,17);
  await new Promise(resolve=>setTimeout(resolve,1100));
  assert.equal(await b.get('ABC123'),null);
  await assert.rejects(b.update('ABC123',()=>{}),/not found/);
});
async function worker(t,prefix,leaseDurationMs=75000){
  const child=fork(path.join(__dirname,'redis-worker.cjs'),[],{
    env:{...process.env,TEST_REDIS_PREFIX:prefix,TEST_LEASE_DURATION_MS:String(leaseDurationMs)},
    stdio:['ignore','ignore','pipe','ipc']
  });
  const ready=await Promise.race([
    once(child,'message'),
    once(child,'exit').then(([code])=>{throw Error('Redis worker exited before listening: '+code);})
  ]);
  let stopped=false;
  async function stop(){
    if(stopped)return;
    stopped=true;
    if(child.exitCode!==null||child.signalCode!==null)return;
    const exited=once(child,'exit');
    child.send('stop');
    await exited;
  }
  t.after(stop);
  return {
    url:'ws://127.0.0.1:'+ready[0].port+'/socket',stop,
    async crash(){stopped=true;const exited=once(child,'exit');child.kill('SIGKILL');await exited;}
  };
}
async function client(t,url){
  const ws=new WebSocket(url),messages=[],waiters=[];
  let round;
  ws.on('message',raw=>{
    const value=JSON.parse(raw);
    if(value.type==='state')round=value.round;
    const waiter=waiters.find(item=>item.match(value));
    if(waiter){waiters.splice(waiters.indexOf(waiter),1);clearTimeout(waiter.timer);waiter.resolve(value);}
    else messages.push(value);
  });
  await once(ws,'open');t.after(()=>ws.terminate());
  const api={
    ws,send(value){ws.send(JSON.stringify({...value,round:value.round??round}));},
    next(match){
      const i=messages.findIndex(match);
      if(i>=0)return Promise.resolve(messages.splice(i,1)[0]);
      return new Promise((resolve,reject)=>{
        const waiter={match,resolve};
        waiter.timer=setTimeout(()=>reject(Error('Timed out waiting for a cross-process room update')),4000);
        waiters.push(waiter);
      });
    },
    state(match=()=>true){return api.next(msg=>msg.type==='state'&&match(msg));},
    error(){return api.next(msg=>msg.type==='error');}
  };
  return api;
}
async function crossProcessRoom(t,leaseDurationA=75000){
  const env=await redisEnvironment(t);
  const serverA=await worker(t,env.prefix,leaseDurationA),serverB=await worker(t,env.prefix);
  const a=await client(t,serverA.url),b=await client(t,serverB.url);
  a.send({type:'create'});const created=await a.state();
  b.send({type:'join',room:created.room});
  await a.state(s=>s.phase==='setup');const joined=await b.state(s=>s.phase==='setup');
  a.send({type:'place',fleet:fleet()});
  await a.state(s=>s.ready[0]);await b.state(s=>s.ready[0]);
  b.send({type:'place',fleet:fleet()});
  await a.state(s=>s.phase==='battle');await b.state(s=>s.phase==='battle');
  return {...env,serverA,serverB,a,b,created,joined};
}
async function ack(a,b,id){
  a.send({type:'ack',id});b.send({type:'ack',id});
  await a.state(s=>s.pending===null);await b.state(s=>s.pending===null);
}
redisTest('a complete match and rematch work across two independent Node processes',async t=>{
  const {a,b,created}=await crossProcessRoom(t);
  // Raw snapshots never disclose unfired enemy positions.
  a.send({type:'fire',key:'J10'});
  const miss=await a.state(s=>s.lastShot?.id===1);await b.state(s=>s.lastShot?.id===1);
  assert.deepEqual(miss.enemy,[]);assert.equal(miss.lastShot.result,'miss');
  b.send({type:'fire',key:'A1'});assert.match((await b.error()).message,/Wait/);
  await ack(a,b,1);
  b.send({type:'fire',key:'H10'});await a.state(s=>s.lastShot?.id===2);await b.state(s=>s.lastShot?.id===2);await ack(a,b,2);
  a.send({type:'fire',key:'J10'});assert.match((await a.error()).message,/Already fired/);
  let id=2;
  const targets=fleet().map(([key])=>key);
  for(let i=0;i<targets.length;i++){
    const shotId=++id;a.send({type:'fire',key:targets[i]});
    const shot=await a.state(s=>s.lastShot?.id===shotId);await b.state(s=>s.lastShot?.id===shotId);
    if(i===targets.length-1){
      assert.equal(shot.winner,0);assert.equal(shot.shots.length,18);
      assert.equal(shot.enemy.length,17);
      await ack(a,b,id);break;
    }
    if(i===0)assert.deepEqual(shot.enemy,[['A1','Carrier']]);
    await ack(a,b,id);
    const replyId=++id;
    const key=(i<10?'J':'I')+(i%10+1);
    b.send({type:'fire',key});
    await a.state(s=>s.lastShot?.id===replyId);await b.state(s=>s.lastShot?.id===replyId);
    await ack(a,b,id);
  }
  a.send({type:'rematch'});await a.state(s=>s.rematch[0]);await b.state(s=>s.rematch[0]);
  b.send({type:'rematch'});
  const rematch=await a.state(s=>s.round===2);await b.state(s=>s.round===2);
  assert.equal(rematch.room,created.room);assert.equal(rematch.phase,'setup');
  assert.deepEqual(rematch.shots,[]);assert.deepEqual(rematch.own,[]);
});
redisTest('another process can resume the same private seat after its server restarts',async t=>{
  const {a,b,serverA,serverB,created}=await crossProcessRoom(t);
  a.send({type:'fire',key:'A1'});
  await a.state(s=>s.lastShot?.id===1);await b.state(s=>s.lastShot?.id===1);
  await ack(a,b,1);
  await serverA.stop();
  const paused=await b.state(s=>!s.connected[0]);
  assert.equal(paused.canFire,false);
  const resumed=await client(t,serverB.url);
  resumed.send({type:'resume',room:created.room,token:created.token});
  const state=await resumed.state(s=>s.connected[0]);
  assert.equal(state.seat,0);assert.equal(state.own.length,17);
  assert.deepEqual(state.shots,['A1']);assert.equal(state.history.length,1);
  assert.deepEqual(state.enemy,[['A1','Carrier']]);
});
redisTest('concurrent joins on separate processes allocate only one opponent seat',async t=>{
  const env=await redisEnvironment(t);
  const serverA=await worker(t,env.prefix),serverB=await worker(t,env.prefix);
  const host=await client(t,serverA.url);host.send({type:'create'});
  const state=await host.state();
  const a=await client(t,serverA.url),b=await client(t,serverB.url);
  a.send({type:'join',room:state.room});b.send({type:'join',room:state.room});
  const [ra,rb]=await Promise.all([a.next(()=>true),b.next(()=>true)]);
  assert.equal([ra,rb].filter(reply=>reply.type==='state').length,1);
  assert.equal([ra,rb].filter(reply=>reply.type==='error').length,1);
});

redisTest('simultaneous firing transactions commit one shot and preserve the turn',async t=>{
  const env=await redisEnvironment(t),a=await env.store(),b=await env.store();
  const state=sample();
  state.players[0].shots.clear();
  state.players[1]={...state.players[0],token:'other-private',connectionId:'two',board:new Map(fleet()),shots:new Set()};
  state.phase='battle';
  await a.create(state);
  const {applyAction}=require('../room-rules.cjs');
  const action=room=>applyAction(room,0,{type:'fire',key:'A1',round:1});
  const results=await Promise.allSettled([a.update('ABC123',action),b.update('ABC123',action)]);
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
  const room=await a.get('ABC123');
  assert.equal(room.history.length,1);assert.equal(room.players[0].shots.size,1);assert.equal(room.turn,1);
});

redisTest('expired connection leases allow recovery after an abrupt server crash',async t=>{
  const {a,b,serverA,serverB,created}=await crossProcessRoom(t,600);
  await serverA.crash();
  await new Promise(resolve=>setTimeout(resolve,650));
  const recovered=await client(t,serverB.url);
  recovered.send({type:'resume',room:created.room,token:created.token});
  const state=await recovered.state();
  assert.equal(state.seat,0);
  assert.equal(state.own.length,17);
  assert.equal(state.canFire,true);
  assert.deepEqual(state.enemy,[]);
});

redisTest('Redis reconnects after its command connection is interrupted without losing the room',async t=>{
  const env=await redisEnvironment(t),store=await env.store();
  await store.create(sample());
  const oldId=await store.client.clientId();
  await env.admin.sendCommand(['CLIENT','KILL','ID',String(oldId)]);
  const deadline=Date.now()+3000;
  let newId=oldId;
  while(newId===oldId&&Date.now()<deadline){
    await new Promise(resolve=>setTimeout(resolve,20));
    if(store.client.isReady){
      try{newId=await store.client.clientId();}catch{}
    }
  }
  assert.notEqual(newId,oldId);
  assert.equal((await store.get('ABC123')).players[0].board.size,17);
});

test('Redis startup fails clearly instead of silently switching to process memory',async()=>{
  const net=require('node:net');
  const listener=net.createServer();listener.listen(0,'127.0.0.1');await once(listener,'listening');
  const port=listener.address().port;await new Promise(resolve=>listener.close(resolve));
  const store=new RedisRoomStore({url:'redis://127.0.0.1:'+port,startupTimeoutMs:150});
  await assert.rejects(store.ready,/Cannot connect to shared room storage/);
  assert.equal(store.kind,'redis');
  await store.close();
});
