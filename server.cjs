const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {WebSocketServer,WebSocket}=require('ws');
const {createRoomStore}=require('./room-store.cjs');
const {validateFleet,connected,roomSnapshot,applyAction}=require('./room-rules.cjs');

function createGameServer(options={}){
  const store=options.store||createRoomStore(options);
  const leaseDuration=options.leaseDurationMs||75000;
  const clients=new Set();
  let closing=false,closePromise=null;
  const allowed=new Map([
    ['/','battleship.html'],['/battleship.html','battleship.html'],
    ['/game.js','game.js'],['/battle-scene.js','battle-scene.js'],['/online.js','online.js'],
    ['/experience.js','experience.js'],['/three.min.js','three.min.js'],['/army-thin.woff2','army-thin.woff2']
  ]);
  const server=http.createServer((req,res)=>{
    const file=allowed.get(new URL(req.url,'http://localhost').pathname);
    if(!file){res.writeHead(404);res.end('Not found');return;}
    const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2'};
    res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'});
    fs.createReadStream(path.join(__dirname,file)).pipe(res);
  });
  const sockets=new WebSocketServer({server,maxPayload:8192});
  const socketPaths=options.socketPaths||['/socket'];
  sockets.shouldHandle=req=>socketPaths.includes(new URL(req.url,'http://localhost').pathname);
  function send(ws,value){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(value));}
  function sendError(ws,error){
    const safe=/^(Room not found|Room is full|Room is busy|Already|Unable to resume|This seat|This action|Fleet|Place|Invalid|Incorrect|Ships|Wait|Choose|Finish|Unknown|Connection|Create)/;
    if(!safe.test(error.message))console.error('Room operation failed:', error.name, /Cannot connect to shared/.test(error.message)?'storage startup':/NOPERM/.test(error.message)?'Redis command permission':/ERR/.test(error.message)?'Redis command error':'internal');
    const message=safe.test(error.message)?error.message:'Game service is temporarily unavailable. Please reconnect shortly.';
    send(ws,{type:'error',message});
  }
  async function broadcastRoom(code){
    if(closing)return;
    const room=await store.get(code);
    for(const ws of clients){
      if(ws.roomCode!==code)continue;
      if(!room){
        send(ws,{type:'error',message:'Room not found. Create a new room.'});
        continue;
      }
      if(room.players[ws.seat]?.connectionId!==ws.id){
        send(ws,{type:'error',message:'This seat was reconnected in another browser.'});
        ws.close(4001);continue;
      }
      if(room.revision<=ws.sentRevision)continue;
      ws.sentRevision=room.revision;
      send(ws,roomSnapshot(room,ws.seat));
    }
  }
  function storageError(error){for(const ws of clients)if(ws.roomCode)sendError(ws,error);}
  const unsubscribe=store.subscribe(code=>{
    const codes=code?[code]:[...new Set([...clients].map(ws=>ws.roomCode).filter(Boolean))];
    for(const room of codes)broadcastRoom(room).catch(storageError);
  });
  function player(ws){
    return {
      token:crypto.randomBytes(24).toString('hex'),board:null,shots:new Set(),
      connectionId:ws.id,leaseUntil:Date.now()+leaseDuration
    };
  }
  async function disconnect(ws){
    if(!ws.roomCode)return;
    try{
      await store.update(ws.roomCode,room=>{
        const own=room.players[ws.seat];
        if(own?.connectionId!==ws.id)return false;
        own.connectionId=null;own.leaseUntil=0;room.touched=Date.now();
      });
    }catch{/* Expired rooms or a storage outage recover through leases. */}
  }
  async function handleMessage(ws,raw){
    await store.ready;
    let msg;
    try{msg=JSON.parse(raw.toString());}catch{throw Error('Invalid message.');}
    if(!msg||typeof msg!=='object')throw Error('Invalid message.');
    if(msg.type==='create'||msg.type==='join'||msg.type==='resume'){
      if(ws.roomCode)throw Error('Already in a room.');
      let code,seat;
      if(msg.type==='create'){
        const own=player(ws);
        let created=false;
        do{
          code=crypto.randomBytes(3).toString('hex').toUpperCase();
          created=await store.create({
            code,players:[own,null],phase:'waiting',round:1,rematch:new Set(),
            turn:0,winner:null,history:[],lastShot:null,pending:null,touched:Date.now()
          });
        }while(!created);
        seat=0;
      }else{
        code=String(msg.room||'').trim().toUpperCase();
        if(!/^[A-F0-9]{6}$/.test(code))throw Error('Room not found. Create a new room.');
        const joiningPlayer=player(ws);
        await store.update(code,room=>{
          if(msg.type==='resume'){
            seat=room.players.findIndex(player=>player&&player.token===msg.token);
            if(seat<0)throw Error('Unable to resume this seat.');
            if(connected(room.players[seat]))throw Error('This seat is open in another browser.');
            room.players[seat].connectionId=ws.id;
            room.players[seat].leaseUntil=Date.now()+leaseDuration;
          }else{
            if(room.players[1])throw Error('Room is full.');
            seat=1;room.players[1]=joiningPlayer;room.phase='setup';
          }
          room.touched=Date.now();
        });
      }
      ws.roomCode=code;ws.seat=seat;ws.sentRevision=0;
      if(ws.readyState!==WebSocket.OPEN){await disconnect(ws);return;}
      await broadcastRoom(code);return;
    }
    if(!ws.roomCode)throw Error('Create or join a room first.');
    await store.update(ws.roomCode,room=>{
      if(room.players[ws.seat]?.connectionId!==ws.id)throw Error('Connection replaced. Reconnect to continue.');
      return applyAction(room,ws.seat,msg);
    });
    await broadcastRoom(ws.roomCode);
  }
  sockets.on('connection',ws=>{
    ws.id=crypto.randomBytes(16).toString('hex');
    ws.alive=true;ws.queue=Promise.resolve();ws.sentRevision=0;
    clients.add(ws);
    ws.on('pong',()=>{
      ws.alive=true;
      if(!ws.roomCode||closing)return;
      store.update(ws.roomCode,room=>{
        const own=room.players[ws.seat];
        if(own?.connectionId!==ws.id)return false;
        own.leaseUntil=Date.now()+leaseDuration;
      }).catch(error=>sendError(ws,error));
    });
    ws.on('message',raw=>{
      ws.queue=ws.queue.then(()=>handleMessage(ws,raw)).catch(error=>sendError(ws,error));
    });
    ws.on('close',()=>{
      clients.delete(ws);
      ws.queue=ws.queue.then(()=>disconnect(ws));
    });
    ws.on('error',()=>{});
  });
  const heartbeat=setInterval(()=>{
    for(const ws of clients){
      if(!ws.alive){ws.terminate();continue;}
      ws.alive=false;ws.ping();
    }
  },20000);
  // A periodic resync also covers missed Pub/Sub messages during reconnects.
  const resync=setInterval(()=>{
    for(const code of new Set([...clients].map(ws=>ws.roomCode).filter(Boolean))){
      broadcastRoom(code).catch(storageError);
    }
  },5000);
  heartbeat.unref();resync.unref();
  function close(){
    if(closePromise)return closePromise;
    closePromise=(async()=>{
      closing=true;clearInterval(heartbeat);clearInterval(resync);unsubscribe();
      const connections=[...clients];
      await Promise.all(connections.map(async ws=>{await ws.queue;await disconnect(ws);ws.terminate();}));
      sockets.close();
      await new Promise(resolve=>server.close(resolve));
      await store.close();
    })();
    return closePromise;
  }
  return {server,store,get ready(){return store.ready;},close};
}
if(require.main===module){
  (async()=>{
    const app=createGameServer();
    await app.ready;
    const port=Number(process.env.PORT)||8000;
    app.server.listen(port,'0.0.0.0',()=>console.log('Battleship server listening on http://localhost:'+port+' ('+app.store.kind+' rooms)'));
  })().catch(error=>{console.error(error.message);process.exitCode=1;});
}
module.exports={createGameServer,validateFleet};
