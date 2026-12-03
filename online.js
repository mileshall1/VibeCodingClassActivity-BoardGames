const modeSelect=document.querySelector('#play-mode');
const lobby=document.querySelector('#online-lobby');
const roomStatus=document.querySelector('#room-status');
const readyFleet=document.querySelector('#fleet-ready');
const reconnectRoom=document.querySelector('#resume-room');
let onlineSocket=null;
let onlineQueue=Promise.resolve();
let latestOnlineState=null;
const animatedShots=new Set();
let onlineShotRequested=false;
function savedSeat(value){
  try{
    if(value)sessionStorage.setItem('battleship-seat',JSON.stringify(value));
    else return JSON.parse(sessionStorage.getItem('battleship-seat')||'null');
  }catch{return null;}
}
modeSelect.onchange=()=>{
  onlineMode=modeSelect.value==='online';
  lobby.hidden=!onlineMode;
  readyFleet.hidden=!onlineMode;
  document.querySelector('#level').parentElement.hidden=onlineMode;
  if(onlineMode){
    roomStatus.textContent='Create a room or enter your friend’s code. Player 1 fires first.';
    if(location.protocol==='file:')roomStatus.textContent='Open the game through the Node server to play online.';
  }
};
function sendOnline(message){
  if(onlineSocket?.readyState!==WebSocket.OPEN){
    roomStatus.textContent='Disconnected. Reconnect to continue.';
    return false;
  }
  onlineSocket.send(JSON.stringify(message));
  return true;
}
function connectOnline(action){
  if(onlineSocket && onlineSocket.readyState<2)return;
  if(location.protocol!=='http:'&&location.protocol!=='https:'){
    roomStatus.textContent='Online mode requires the Node server. Open http://localhost:8000/battleship.html.';
    return;
  }
  const url=new URL('/socket',location.href);
  url.protocol=location.protocol==='https:'?'wss:':'ws:';
  roomStatus.textContent='Connecting…';
  onlineSocket=new WebSocket(url);
  const connection=onlineSocket;
  connection.onopen=()=>sendOnline(action);
  connection.onmessage=event=>{
    onlineQueue=onlineQueue.then(async()=>{
      if(connection!==onlineSocket)return;
      const message=JSON.parse(event.data);
      if(message.type==='error'){
        onlineShotRequested=false;roomStatus.textContent=message.message;
        if(!onlineSession){reconnectRoom.hidden=!savedSeat();onlineSocket=null;connection.close();}
        return;
      }
      if(message.type==='state')await receiveOnlineState(message);
    }).catch(error=>{
      onlineShotRequested=false;
      roomStatus.textContent='Unable to display the battle: '+error.message;
      if(latestOnlineState?.pending)sendOnline({type:'ack',id:latestOnlineState.pending});
    });
  };
  connection.onclose=()=>{
    if(connection!==onlineSocket)return;
    onlineShotRequested=false;
    if(onlineSession)onlineSession.canFire=false;
    roomStatus.textContent='Connection lost. Reconnect to resume this room.';
    reconnectRoom.hidden=false;
  };
  connection.onerror=()=>{roomStatus.textContent='Cannot reach the game server. Start it with npm start.';};
}
document.querySelector('#create-room').onclick=()=>connectOnline({type:'create'});
document.querySelector('#join-room').onclick=()=>connectOnline({type:'join',room:document.querySelector('#room-code').value});
reconnectRoom.onclick=()=>{
  const seat=savedSeat();
  if(seat)connectOnline({type:'resume',...seat});
};
readyFleet.onclick=()=>{
  if(occupied.size!==17||!onlineSession||onlineSession.phase!=='setup')return;
  if(sendOnline({type:'place',fleet:[...occupied]}))readyFleet.disabled=true;
};
function onlineFire(key){
  if(playerShots.has(key)){message.textContent='Already fired there. Choose another square.';return;}
  if(!onlineSession?.canFire||resolvingTurn||onlineShotRequested||finished){
    message.textContent='Waiting for your opponent or the current shot to finish.';return;
  }
  onlineShotRequested=sendOnline({type:'fire',key});
}
function copyMap(target,entries){target.clear();for(const [key,name] of entries)target.set(key,name);}
function copySet(target,keys){target.clear();for(const key of keys)target.add(key);}
function drawOnlineBoards(state){
  copyMap(occupied,state.own);copyMap(enemy,state.enemy);
  copySet(playerShots,state.shots);copySet(computerShots,state.incoming);
  for(const cell of grid.querySelectorAll('button')){
    cell.replaceChildren();cell.className='';cell.setAttribute('aria-label',cell.id);
    if(occupied.has(cell.id)){cell.classList.add('occupied');cell.setAttribute('aria-label',cell.id+' '+occupied.get(cell.id));}
    if(computerShots.has(cell.id))cell.classList.add(occupied.has(cell.id)?'hit':'miss');
  }
  for(const [name,length] of Object.entries(fleet)){
    const keys=[...occupied].filter(([,n])=>n===name).map(([key])=>key).sort((a,b)=>a[0].localeCompare(b[0])||+a.slice(1)-+b.slice(1));
    if(!keys.length)continue;
    const vessel=document.createElement('canvas');vessel.className='vessel';paintShip(vessel,name);
    vessel.setAttribute('aria-hidden','true');vessel.style.width=length*100+'%';
    if(keys[0][0]!==keys[keys.length-1][0]){
      vessel.style.left='100%';vessel.style.transformOrigin='top left';vessel.style.transform='rotate(90deg)';
    }
    document.getElementById(keys[0]).append(vessel);
    updateHealth(name,keys.filter(key=>!computerShots.has(key)).length);
    const card=document.getElementById(name);card.disabled=true;card.draggable=false;
  }
  for(const cell of document.querySelectorAll('#target button')){
    const key=cell.id.slice(6);cell.className='';
    if(playerShots.has(key)){
      const hit=enemy.get(key);cell.classList.add(hit?'hit':'miss');
      cell.setAttribute('aria-label',key+' '+(hit?'hit '+hit:'miss'));
    }else cell.setAttribute('aria-label','Fire at '+key);
  }
  const list=document.querySelector('#history ol');list.replaceChildren();
  for(const shot of state.history){
    const entry=document.createElement('li');
    entry.textContent='Player '+(shot.seat+1)+' · '+shot.key+' · '+shot.result;list.append(entry);
  }
  document.querySelector('#history').hidden=state.history.length===0;
}
async function receiveOnlineState(state){
  latestOnlineState=state;
  const previous=onlineSession;
  onlineSession={...state,locked:state.ready[state.seat]};
  onlineShotRequested=false;
  savedSeat({room:state.room,token:state.token});
  modeSelect.disabled=true;
  reconnectRoom.hidden=true;
  document.querySelector('#room-code').value=state.room;
  document.querySelector('#create-room').disabled=true;
  document.querySelector('#join-room').disabled=true;
  const identity='Room '+state.room+' · You are Player '+(state.seat+1)+'. ';
  roomStatus.textContent=identity+(state.connected.every(Boolean)?'Both players connected.':'Waiting for the other player to connect.');
  if(state.phase==='waiting'){readyFleet.disabled=true;return;}
  if(state.phase==='setup'){
    if(state.ready[state.seat]){
      drawOnlineBoards(state);
      availableShips.clear();
      document.querySelector('#setup').hidden=true;undoButton.disabled=true;
      for(const card of document.querySelectorAll('#bank button')){card.disabled=true;card.draggable=false;}
      message.textContent='Fleet locked. Waiting for the other player.';
    }else{
      document.querySelector('#setup').hidden=false;
      readyFleet.disabled=occupied.size!==17;
      message.textContent='Place your fleet privately, then click Ready.';
    }
    return;
  }
  if(!document.querySelector('#target button'))initializeTargetGrid();
  undoButton.disabled=true;availableShips.clear();shipViewButton.disabled=false;
  document.querySelector('#setup').hidden=true;
  drawOnlineBoards(state);
  finished=state.winner!==null;
  const shot=state.lastShot;
  if(shot && state.pending && !animatedShots.has(shot.id)){
    animatedShots.add(shot.id);
    if(viewingShips)returnButton.onclick();
    resolvingTurn=true;
    try{
      const outgoing=shot.seat===state.seat;
      (outgoing?playerShots:computerShots).delete(shot.key);
      await battleShot(shot.key,outgoing?enemy:occupied,outgoing?playerShots:computerShots,outgoing?'enemy-':'',shot.result);
    }finally{
      copySet(playerShots,state.shots);copySet(computerShots,state.incoming);
      resolvingTurn=false;
      sendOnline({type:'ack',id:shot.id});
    }
  }else if(state.pending){
    sendOnline({type:'ack',id:state.pending});
  }
  // Newer messages remain serialized until this animation has completed.
  if(finished){
    if(!endScreenActive)showGameEnd(state.winner===state.seat);
  }else{
    message.textContent=state.canFire?'Your turn. Choose a coordinate.':'Waiting for Player '+(state.turn+1)+'.';
    if(!state.connected.every(Boolean))message.textContent='Opponent disconnected. The game is paused until they reconnect.';
  }
}
const existingSeat=savedSeat();
if(existingSeat){
  modeSelect.value='online';modeSelect.onchange();
  reconnectRoom.hidden=false;
  document.querySelector('#room-code').value=existingSeat.room;
  roomStatus.textContent='A previous room is available. Click Reconnect to resume it.';
}


function restartGame(){
  if(onlineMode){
    try{sessionStorage.removeItem('battleship-seat');}catch{}
    if(onlineSocket)onlineSocket.close();
  }
  location.reload();
}
