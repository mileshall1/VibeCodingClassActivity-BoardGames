const fleet = {Carrier:5, Battleship:4, Cruiser:3, Submarine:3, Destroyer:2};
const rows = 'ABCDEFGHIJ';
const occupied = new Map();
const availableShips=new Set(Object.keys(fleet));
let selected=null;
const placementHistory=[];
let onlineMode=false;
let onlineSession=null;
const undoButton=document.querySelector('#undo-place');
undoButton.onclick=()=>{
  if(playerShots.size || computerShots.size || resolvingTurn || onlineSession?.locked) return;
  const name=placementHistory.pop();
  if(!name) return;
  clearPreview();
  for(const [key,shipName] of occupied){
    if(shipName!==name) continue;
    occupied.delete(key);
    const cell=document.getElementById(key);
    cell.replaceChildren();
    cell.className='';
    cell.setAttribute('aria-label',key);
  }
  availableShips.add(name);
  const card=document.getElementById(name);
  card.disabled=false;card.draggable=true;card.classList.remove('deployed');
  updateHealth(name,fleet[name]);
  enemy.clear();
  document.querySelector('#fleet-ready').disabled=true;
  document.querySelector('#target').replaceChildren();
  document.querySelector('#setup').hidden=false;
  document.querySelector('#opponent').hidden=true;
  shipViewButton.disabled=true;
  selectShip(name);
  undoButton.disabled=placementHistory.length===0;
  message.textContent=name+' returned to the fleet bank.';
};
const grid = document.querySelector('#grid');
const message = document.querySelector('#message');


// Paint top-down deck plans in one coordinate system, then rotate for vertical placement.
function paintShip(canvas,name){
  const length=fleet[name]*48;
  canvas.width=length*3;
  canvas.height=144;
  const ctx=canvas.getContext('2d');
  ctx.scale(3,3);
  function hull(points){
    ctx.beginPath();
    points.forEach(([x,y],i)=>i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fillStyle='#788e9e';
    ctx.fill();
    ctx.strokeStyle='#d9e6ee';
    ctx.stroke();
  }
  function deck(x,y,w,h,color){
    ctx.fillStyle=color;
    ctx.fillRect(x,y,w,h);
  }
  if(name==='Carrier'){
    hull([[5,8],[length-25,8],[length-4,16],[length-4,35],[length-53,35],[length-69,40],[5,40]]);
    deck(12,17,length-32,1,'#eaf3fa');
    deck(12,28,length-32,1,'#eaf3fa');
    for(let x=18;x<length-20;x+=16) deck(x,22,8,1,'#fff');
    deck(length*.52,32,27,5,'#263e50');
  }else if(name==='Submarine'){
    ctx.fillStyle='#8ea4b3';
    ctx.beginPath();
    ctx.ellipse(length/2,24,length/2-5,12,0,0,2*Math.PI);
    ctx.fill();
    deck(14,8,4,32,'#758996');
    deck(length*.48,19,19,10,'#344c5b');
  }else{
    hull([[4,17],[length*.22,11],[length*.72,12],[length*.88,17],[length-3,24],[length*.88,31],[length*.72,36],[length*.22,37],[4,31]]);
    deck(length*.4,16,length*.21,16,'#435c70');
    deck(length*.44,18,length*.12,12,'#afbfca');
    const mounts={Battleship:[.14,.28,.70,.82],Cruiser:[.19,.68,.81],Destroyer:[.22,.75]};
    for(const position of mounts[name]){
      const x=length*position;
      deck(x-4,20,8,8,'#30495a');
      deck(position<.4 ? x-11 : x,23,11,2,'#e0e9ee');
    }
  }
}
const verticalShips=new Set(Object.keys(fleet));
const rotateButton=document.querySelector('#rotate');
function rotateSelected(){
  if(!availableShips.has(selected)) return;
  if(verticalShips.has(selected)) verticalShips.delete(selected);
  else verticalShips.add(selected);
  const vertical=verticalShips.has(selected);
  const card=document.getElementById(selected);
  card.classList.toggle('vertical',vertical);
  if(previewStart) showPreview(...previewStart);
  message.textContent=selected+' points '+(vertical?'down':'right')+'. Choose its starting square.';
}
rotateButton.onclick=rotateSelected;
document.addEventListener('keydown',event=>{
  if(event.key.toLowerCase()==='r' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey) rotateSelected();
});
function selectShip(name){
  clearPreview();
  rotateButton.disabled=!availableShips.has(name);
  selected=name;
  for(const card of document.querySelectorAll('#bank button')){
    card.setAttribute('aria-pressed',String(card.id===name));
  }
}
for(const [name,size] of Object.entries(fleet)){
  const card=document.createElement('button');
  card.id=name;
  card.classList.add("vertical");
  card.title=name+" — click to select, click again to rotate";
  card.draggable=true;
  card.innerHTML='<strong>'+name+'</strong><span class="ship-preview"><canvas aria-hidden="true"></canvas></span><progress aria-label="'+name+' health" max="'+size+'" value="'+size+'"></progress>';
  paintShip(card.querySelector('canvas'),name);
  card.onclick=()=>{
    if(selected===name) rotateSelected();
    else selectShip(name);
  };
  card.ondragend=()=>{clearPreview();previewStart=null;};
  card.ondragstart=event=>{
    selectShip(name);
    event.dataTransfer.setData('text/plain',name);
    event.dataTransfer.effectAllowed='move';
  };
  document.querySelector('#bank').append(card);
}
function updateHealth(name,remaining){
  const card=document.getElementById(name);
  const health=card.querySelector('progress');
  if(remaining<health.value){
    health.classList.remove('damage-flash');
    void health.offsetWidth;
    health.classList.add('damage-flash');
    health.onanimationend=()=>health.classList.remove('damage-flash');
  }
  health.value=remaining;
  let marker=card.querySelector('.sunk-marker');
  if(remaining===0 && !marker){
    marker=document.createElement('span');
    marker.className='sunk-marker';
    marker.textContent='SUNK';
    card.append(marker);
  }
  if(remaining>0 && marker)marker.remove();
  card.querySelector('progress').setAttribute('aria-label',name+' health '+remaining+' of '+fleet[name]);
}

function placement(row,column,length,vertical){
  const cells = [];
  for(let offset=0; offset<length; offset++){
    const r = row + (vertical ? offset : 0);
    const c = column + (vertical ? 0 : offset);
    if(r>=10 || c>10) return {error:'The ship extends outside the ocean.'};
    const key = rows[r]+c;
    if(occupied.has(key)) return {error:'Another ship occupies '+key+'.'};
    cells.push(key);
  }
  return {cells};
}

let previewStart=null;
function clearPreview(){
  for(const cell of grid.querySelectorAll('.preview-valid,.preview-invalid')){
    cell.classList.remove('preview-valid','preview-invalid');
  }
}
function showPreview(row,column){
  clearPreview();
  previewStart=[row,column];
  if(!availableShips.has(selected)) return;
  const vertical=verticalShips.has(selected);
  const result=placement(row,column,fleet[selected],vertical);
  for(let offset=0;offset<fleet[selected];offset++){
    const r=row+(vertical?offset:0), c=column+(vertical?0:offset);
    if(r<10 && c<=10){
      document.getElementById(rows[r]+c).classList.add(result.error?'preview-invalid':'preview-valid');
    }
  }
}
grid.onmouseleave=()=>{clearPreview();previewStart=null;};
grid.ondragleave=event=>{if(!grid.contains(event.relatedTarget)){clearPreview();previewStart=null;}};
function place(row,column){
  clearPreview();
  const name = selected;
  if(!availableShips.has(name) || onlineSession?.locked) return;
  const result = placement(row,column,fleet[name],verticalShips.has(name));
  if(result.error){message.textContent=result.error; return;}
  for(const key of result.cells){
    occupied.set(key,name);
    const cell=document.getElementById(key);
    cell.className='occupied';

    cell.setAttribute('aria-label',key+' '+name);
  }
  const vessel=document.createElement('canvas');
  vessel.className='vessel';
  vessel.setAttribute('aria-hidden','true');
  paintShip(vessel,name);
  const size=fleet[name];
  // The board has no gutters between squares.
  vessel.style.width=size*100+'%';
  if(verticalShips.has(name)){
    vessel.style.left='100%';
    vessel.style.transformOrigin='top left';
    vessel.style.transform='rotate(90deg)';
  }
  document.getElementById(result.cells[0]).append(vessel);
  availableShips.delete(name);
  placementHistory.push(name);
  undoButton.disabled=false;

  const card=document.getElementById(name);

  card.draggable=false;
  card.disabled=true;
  card.classList.add("deployed");
  selectShip(null);
  updateHealth(name,size);
  if(!availableShips.size) beginBattle();
  if(onlineMode && !availableShips.size)return;
  message.textContent=availableShips.size ? name+' placed. Choose your next starting square.' : 'Fleet ready. Choose a square in enemy waters.';
}
for(let r=-1;r<10;r++){
  for(let c=0;c<=10;c++){
    const header=r<0 || c===0;
    const cell=document.createElement(header?'span':'button');
    if(header) cell.textContent=r<0?(c||''):rows[r];
    else {
      cell.id=rows[r]+c;
      cell.setAttribute('aria-label',cell.id);
      cell.onclick=()=>place(r,c);
      cell.onmouseenter=()=>showPreview(r,c);
      cell.ondragover=event=>{
        if(availableShips.has(selected)){
          event.preventDefault();
          showPreview(r,c);
        }
      };
      cell.ondrop=event=>{
        event.preventDefault();
        if(availableShips.has(selected) && event.dataTransfer.getData('text/plain')===selected) place(r,c);
      };
    }
    grid.append(cell);
  }
}

const enemy=new Map();
const playerShots=new Set();
const computerShots=new Set();
const targets=new Set();
let finished=false;
const coordinates=Array.from({length:100},(_,i)=>rows[Math.floor(i/10)]+(i%10+1));
function pick(items){return items[Math.floor(Math.random()*items.length)];}

document.querySelector('#random-place').onclick=()=>{
  if(onlineSession?.locked)return;
  // Replace any partial manual layout before drawing a new complete fleet.
  clearPreview();
  occupied.clear();
  placementHistory.length=0;
  availableShips.clear();
  for(const [name,length] of Object.entries(fleet)){
    availableShips.add(name);
    const card=document.getElementById(name);
    card.disabled=false;
    card.draggable=true;
    card.classList.remove('deployed');
    updateHealth(name,length);
  }
  for(const cell of grid.querySelectorAll('button')){
    cell.replaceChildren();
    cell.className='';
    cell.setAttribute('aria-label',cell.id);
  }
  for(const [name,length] of Object.entries(fleet)){
    const choices=[];
    for(let row=0;row<10;row++){
      for(let column=1;column<=10;column++){
        for(const vertical of [false,true]){
          if(!placement(row,column,length,vertical).error) choices.push({row,column,vertical});
        }
      }
    }
    const choice=pick(choices);
    selectShip(name);
    if(choice.vertical) verticalShips.add(name);
    else verticalShips.delete(name);
    document.getElementById(name).classList.toggle('vertical',choice.vertical);
    place(choice.row,choice.column);
  }
};

function beginBattle(){
  if(onlineMode){
    document.querySelector('#fleet-ready').disabled=!onlineSession || onlineSession.phase!=='setup';
    message.textContent='Fleet ready. Lock your fleet when you are satisfied.';
    return;
  }
  document.querySelector('#play-mode').disabled=true;
  shipViewButton.disabled=false;
  for(const [name,length] of Object.entries(fleet)){
    const choices=[];
    for(const start of coordinates){
      const row=rows.indexOf(start[0]), column=Number(start.slice(1));
      for(const vertical of [true,false]){
        const cells=[];
        for(let i=0;i<length;i++){
          const r=row+(vertical?i:0), c=column+(vertical?0:i);
          if(r>=10 || c>10 || enemy.has(rows[r]+c)) break;
          cells.push(rows[r]+c);
        }
        if(cells.length===length) choices.push(cells);
      }
    }
    for(const key of pick(choices)) enemy.set(key,name);
  }
  initializeTargetGrid();
}
let targetEvents=null;
function initializeTargetGrid(){
  if(targetEvents)targetEvents.abort();
  targetEvents=new AbortController();
  const eventOptions={signal:targetEvents.signal};
  document.querySelector('#setup').hidden=true;
  document.querySelector('#opponent').hidden=false;
  const target=document.querySelector('#target');
  target.replaceChildren();
  const coordinateLabel=document.createElement('span');
  coordinateLabel.className='aim-coordinate';
  coordinateLabel.setAttribute('aria-hidden','true');
  target.append(coordinateLabel);
  target.onpointermove=event=>{
    const cell=event.target.closest('button');
    if(!cell || !target.contains(cell) || finished || resolvingTurn || event.pointerType==='touch'){
      target.classList.remove('aiming');
      return;
    }
    const bounds=target.getBoundingClientRect();
    const first=target.querySelector('button').getBoundingClientRect();
    target.style.setProperty('--ocean-top',(first.top-bounds.top)+'px');
    target.style.setProperty('--ocean-left',(first.left-bounds.left)+'px');
    target.style.setProperty('--aim-x',(event.clientX-bounds.left)+'px');
    target.style.setProperty('--aim-y',(event.clientY-bounds.top)+'px');
    coordinateLabel.textContent=cell.id.replace('enemy-','');
    const x=event.clientX-bounds.left;
    const y=event.clientY-bounds.top;
    coordinateLabel.style.left=Math.max(0,Math.min(x+12,bounds.width-58))+'px';
    coordinateLabel.style.top=Math.max(0,y-30)+'px';
    target.classList.add('aiming');
  };
  const hideAim=()=>{
    target.classList.remove('aiming');
    coordinateLabel.textContent='';
  };
  target.onpointerleave=hideAim;
  target.onpointerout=event=>{
    const next=event.relatedTarget;
    if(!(next instanceof Element) || !next.closest('#target button')) hideAim();
  };
  window.addEventListener('blur',hideAim,eventOptions);
  window.addEventListener('scroll',hideAim,{...eventOptions,capture:true});
  document.documentElement.addEventListener('pointerleave',hideAim,eventOptions);
  document.addEventListener('visibilitychange',hideAim,eventOptions);
  document.addEventListener('pointermove',event=>{
    if(!(event.target instanceof Element) || !event.target.closest('#target button')) hideAim();
  },eventOptions);

  for(const original of grid.children){
    const cell=document.createElement(original.tagName);
    if(original.id){
      cell.id='enemy-'+original.id;
      cell.setAttribute('aria-label','Fire at '+original.id);
      cell.onclick=()=>turn(original.id);
    }else cell.textContent=original.textContent;
    target.append(cell);
  }
}
function shoot(key,board,shots,prefix){
  shots.add(key);
  const name=board.get(key);
  const cell=document.getElementById(prefix+key);
  cell.classList.add(name?'hit':'miss');
  const sunk=name && [...board].every(([k,n])=>n!==name || shots.has(k));
  if(board===occupied && name){
    const remaining=[...board].filter(([k,n])=>n===name && !shots.has(k)).length;
    updateHealth(name,remaining);
  }
  const result=sunk?'sunk '+name:name?'hit '+name:'miss';
  cell.setAttribute('aria-label',key+' '+result);
  finished=sunk && [...board.keys()].every(k=>shots.has(k));
  if(finished) document.querySelector('#target').classList.remove('aiming');
  const history=document.querySelector('#history');
  const list=history.querySelector('ol');
  const entry=document.createElement('li');
  const shooter=shots===playerShots ? 'You' : 'Computer';
  entry.textContent=shooter+' · '+key+' · '+result;
  list.append(entry);
  history.hidden=false;
  list.scrollTop=list.scrollHeight;
  return result;
}
let resolvingTurn=false;
async function turn(key){
  if(onlineMode){onlineFire(key);return;}
  if(finished || resolvingTurn) return;
  if(playerShots.has(key)){message.textContent='Already fired there. Choose another square.';return;}
  resolvingTurn=true;
  undoButton.disabled=true;
  document.querySelector('#target').classList.remove('aiming');
  document.querySelector('.aim-coordinate').textContent='';
  try{
  message.textContent='Firing at '+key+'…';
  const playerResult=await battleShot(key,enemy,playerShots,'enemy-');
  const report='You fired at '+key+' — '+playerResult+'. ';
  if(finished){message.textContent=report+'You win!';showGameEnd(true);return;}
  const available=coordinates.filter(k=>!computerShots.has(k));
  const hunt=document.querySelector('#level').value==='2' && targets.size;
  const reply=pick(hunt?[...targets]:available);
  targets.delete(reply);
  message.textContent=report+'Computer firing…';
  const result=await battleShot(reply,occupied,computerShots,'');
  if(result.startsWith('hit')){
    const row=rows.indexOf(reply[0]),column=Number(reply.slice(1));
    for(const [r,c] of [[row-1,column],[row+1,column],[row,column-1],[row,column+1]]){
      const k=rows[r]+c;
      if(r>=0 && r<10 && c>=1 && c<=10 && !computerShots.has(k)) targets.add(k);
    }
  }
  message.textContent=report+'Computer fired at '+reply+' — '+result+'. '+(finished?'Computer wins.':'Your turn.');
  if(finished)showGameEnd(false);
  }finally{resolvingTurn=false;}
}


function battleStats(board,shots){
  const hits=[...shots].filter(key=>board.has(key)).length;
  const sunk=Object.keys(fleet).filter(name=>{
    const cells=[...board].filter(([,ship])=>ship===name).map(([key])=>key);
    return cells.length===fleet[name] && cells.every(key=>shots.has(key));
  }).length;
  return {shots:shots.size,hits,accuracy:shots.size?Math.round(hits/shots.size*100):0,sunk};
}
