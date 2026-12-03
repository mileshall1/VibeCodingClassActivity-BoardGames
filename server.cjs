const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {WebSocketServer,WebSocket}=require('ws');

const FLEET={Carrier:5,Battleship:4,Cruiser:3,Submarine:3,Destroyer:2};
function validateFleet(entries){
  if(!Array.isArray(entries)||entries.length!==17)throw Error('Place all five ships first.');
  const board=new Map();
  for(const entry of entries){
    if(!Array.isArray(entry)||entry.length!==2)throw Error('Invalid fleet.');
    const [key,name]=entry;
    if(typeof key!=='string'||!/^[A-J](10|[1-9])$/.test(key)||!Object.hasOwn(FLEET,name)||board.has(key))throw Error('Invalid fleet cell or overlap.');
    board.set(key,name);
  }
  for(const [name,length] of Object.entries(FLEET)){
    const cells=[...board].filter(([,n])=>n===name).map(([k])=>[k.charCodeAt(0)-65,+k.slice(1)]);
    if(cells.length!==length)throw Error('Incorrect ship length.');
    const rs=cells.map(([r])=>r),cs=cells.map(([,c])=>c);
    const horizontal=new Set(rs).size===1,vertical=new Set(cs).size===1;
    const axis=horizontal?cs:rs;
    if((!horizontal&&!vertical)||Math.max(...axis)-Math.min(...axis)!==length-1)throw Error('Ships must be straight and contiguous.');
  }
  return board;
}
function createGameServer(){
  const rooms=new Map();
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
  const sockets=new WebSocketServer({server,path:'/socket',maxPayload:8192});
  function send(ws,value){if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(value));}
  function connected(player){return player?.ws?.readyState===WebSocket.OPEN;}
  function snapshot(room,seat){
    const own=room.players[seat],opponent=room.players[1-seat];
    const enemyBoard=opponent?.board||new Map();
    const visibleEnemy=[...enemyBoard].filter(([key])=>room.winner!==null||own.shots.has(key));
    return {
      type:'state',room:room.code,seat,token:own.token,phase:room.phase,round:room.round,rematch:[room.rematch.has(0),room.rematch.has(1)],
      connected:room.players.map(connected),ready:room.players.map(p=>!!p?.board),
      own:[...(own.board||[])],enemy:visibleEnemy,
      shots:[...own.shots],incoming:[...(opponent?.shots||[])],
      turn:room.turn,winner:room.winner,history:room.history,lastShot:room.lastShot,
      pending:room.pending?.id||null,
      canFire:room.phase==='battle'&&room.turn===seat&&!room.pending&&room.players.every(connected)
    };
  }
  function broadcast(room){room.players.forEach((p,i)=>{if(p)send(p.ws,snapshot(room,i));});}
  function player(ws){return {ws,token:crypto.randomBytes(24).toString('hex'),board:null,shots:new Set()};}
  sockets.on('connection',ws=>{
    ws.alive=true;
    ws.on('pong',()=>ws.alive=true);
    ws.on('message',raw=>{
      try{
        const msg=JSON.parse(raw.toString());
        if(!msg||typeof msg!=='object')throw Error('Invalid message.');
        if(msg.type==='create'||msg.type==='join'||msg.type==='resume'){
          if(ws.room)throw Error('Already in a room.');
          let room,seat;
          if(msg.type==='create'){
            let code;
            do{code=crypto.randomBytes(3).toString('hex').toUpperCase();}while(rooms.has(code));
            room={code,players:[player(ws),null],phase:'waiting',round:1,rematch:new Set(),turn:0,winner:null,history:[],lastShot:null,pending:null,touched:Date.now()};
            rooms.set(code,room);seat=0;
          }else{
            room=rooms.get(String(msg.room||'').trim().toUpperCase());
            if(!room)throw Error('Room not found. Create a new room.');
            if(msg.type==='resume'){
              seat=room.players.findIndex(p=>p&&p.token===msg.token);
              if(seat<0)throw Error('Unable to resume this seat.');
              if(connected(room.players[seat]))throw Error('This seat is open in another browser.');
              room.players[seat].ws=ws;
            }else{
              if(room.players[1])throw Error('Room is full.');
              seat=1;room.players[1]=player(ws);room.phase='setup';
            }
          }
          ws.room=room;ws.seat=seat;room.touched=Date.now();
          broadcast(room);return;
        }
        const room=ws.room,seat=ws.seat;
        if(!room)throw Error('Create or join a room first.');
        const own=room.players[seat],opponent=room.players[1-seat];
        room.touched=Date.now();
        if(msg.round!==room.round)throw Error('This action belongs to a different round.');
        if(msg.type==='place'){
          if(room.phase!=='setup'||own.board)throw Error('Fleet is already locked or room is not ready.');
          own.board=validateFleet(msg.fleet);
          if(room.players.every(p=>p?.board)){room.phase='battle';room.turn=0;}
        }else if(msg.type==='fire'){
          if(room.phase!=='battle'||room.turn!==seat||room.pending||!room.players.every(connected))throw Error('Wait for your turn and both players to connect.');
          const key=msg.key;
          if(typeof key!=='string'||!/^[A-J](10|[1-9])$/.test(key))throw Error('Choose a valid coordinate.');
          if(own.shots.has(key))throw Error('Already fired there. Choose another square.');
          own.shots.add(key);
          const name=opponent.board.get(key);
          const sunk=name&&[...opponent.board].filter(([,n])=>n===name).every(([k])=>own.shots.has(k));
          const result=sunk?'sunk '+name:name?'hit '+name:'miss';
          const shot={id:room.history.length+1,seat,key,result};
          room.history.push(shot);room.lastShot=shot;
          const won=[...opponent.board.keys()].every(k=>own.shots.has(k));
          if(won){room.winner=seat;room.phase='finished';}
          room.turn=1-seat;
          room.pending={id:shot.id,acks:new Set()};
        }else if(msg.type==='ack'){
          if(room.pending?.id===msg.id){
            room.pending.acks.add(seat);
            if(room.pending.acks.size===2)room.pending=null;
          }
        }else if(msg.type==='rematch'){
          if(room.phase!=='finished')throw Error('Finish the current game before requesting a rematch.');
          room.rematch.add(seat);
        }else throw Error('Unknown action.');
        if(room.phase==='finished'&&room.rematch.size===2&&!room.pending){
          room.round++;
          room.phase='setup';room.winner=null;room.turn=0;
          room.history=[];room.lastShot=null;room.rematch.clear();
          for(const p of room.players){p.board=null;p.shots.clear();}
        }
        broadcast(room);
      }catch(error){send(ws,{type:'error',message:error.message});}
    });
    ws.on('close',()=>{
      if(ws.room){ws.room.touched=Date.now();broadcast(ws.room);}
    });
    ws.on('error',()=>{});
  });
  const maintenance=setInterval(()=>{
    for(const ws of sockets.clients){
      if(!ws.alive){ws.terminate();continue;}
      ws.alive=false;ws.ping();
    }
    for(const [code,room] of rooms){
      if(!room.players.some(connected)&&Date.now()-room.touched>10*60*1000)rooms.delete(code);
    }
  },30000);
  maintenance.unref();
  function close(){
    clearInterval(maintenance);
    for(const ws of sockets.clients)ws.terminate();
    sockets.close();
    return new Promise(resolve=>server.close(resolve));
  }
  return {server,rooms,close};
}
if(require.main===module){
  const app=createGameServer();
  const port=Number(process.env.PORT)||8000;
  app.server.listen(port,'0.0.0.0',()=>console.log('Battleship server listening on http://localhost:'+port));
}
module.exports={createGameServer,validateFleet};
