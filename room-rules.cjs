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

function connected(player,now=Date.now()){
  return !!player?.connectionId && player.leaseUntil>now;
}
function roomSnapshot(room,seat){
  const own=room.players[seat],opponent=room.players[1-seat];
  const enemyBoard=opponent?.board||new Map();
  return {
    type:'state',room:room.code,seat,token:own.token,phase:room.phase,
    revision:room.revision,round:room.round,rematch:[room.rematch.has(0),room.rematch.has(1)],
    connected:room.players.map(player=>connected(player)),ready:room.players.map(player=>!!player?.board),
    own:[...(own.board||[])],
    enemy:[...enemyBoard].filter(([key])=>room.winner!==null||own.shots.has(key)),
    shots:[...own.shots],incoming:[...(opponent?.shots||[])],
    turn:room.turn,winner:room.winner,history:room.history,lastShot:room.lastShot,
    pending:room.pending?.id||null,
    canFire:room.phase==='battle'&&room.turn===seat&&!room.pending&&room.players.every(player=>connected(player))
  };
}
function applyAction(room,seat,msg){
  const own=room.players[seat],opponent=room.players[1-seat];
  if(msg.round!==room.round)throw Error('This action belongs to a different round.');
  if(msg.type==='place'){
    if(room.phase!=='setup'||own.board)throw Error('Fleet is already locked or room is not ready.');
    own.board=validateFleet(msg.fleet);
    if(room.players.every(player=>player?.board)){room.phase='battle';room.turn=0;}
  }else if(msg.type==='fire'){
    if(room.phase!=='battle'||room.turn!==seat||room.pending||!room.players.every(player=>connected(player)))throw Error('Wait for your turn and both players to connect.');
    const key=msg.key;
    if(typeof key!=='string'||!/^[A-J](10|[1-9])$/.test(key))throw Error('Choose a valid coordinate.');
    if(own.shots.has(key))throw Error('Already fired there. Choose another square.');
    own.shots.add(key);
    const name=opponent.board.get(key);
    const sunk=name&&[...opponent.board].filter(([,n])=>n===name).every(([k])=>own.shots.has(k));
    const result=sunk?'sunk '+name:name?'hit '+name:'miss';
    const shot={id:room.history.length+1,seat,key,result};
    room.history.push(shot);room.lastShot=shot;
    if([...opponent.board.keys()].every(key=>own.shots.has(key))){room.winner=seat;room.phase='finished';}
    room.turn=1-seat;
    room.pending={id:shot.id,acks:new Set()};
  }else if(msg.type==='ack'){
    if(room.pending?.id!==msg.id||room.pending.acks.has(seat))return false;
    room.pending.acks.add(seat);
    if(room.pending.acks.size===2)room.pending=null;
  }else if(msg.type==='rematch'){
    if(room.phase!=='finished')throw Error('Finish the current game before requesting a rematch.');
    if(room.rematch.has(seat))return false;
    room.rematch.add(seat);
  }else throw Error('Unknown action.');
  if(room.phase==='finished'&&room.rematch.size===2&&!room.pending){
    room.round++;room.phase='setup';room.winner=null;room.turn=0;
    room.history=[];room.lastShot=null;room.rematch.clear();
    for(const player of room.players){player.board=null;player.shots.clear();}
  }
  room.touched=Date.now();
  return true;
}
module.exports={FLEET,validateFleet,connected,roomSnapshot,applyAction};
