// Render battle cinematics with real three-dimensional hulls and lighting.
const battleScreen=document.createElement('div');
battleScreen.style.cssText='position:fixed;inset:0;z-index:200;background:#123e53;display:none';
battleScreen.setAttribute('role','dialog');
battleScreen.setAttribute('aria-label','Battle at sea');
const battleCaption=document.createElement('div');
battleCaption.style.cssText='position:absolute;bottom:6%;left:15%;right:15%;padding:15px;background:#000b;color:white;text-align:center;font:20px Arial;pointer-events:none';
document.body.append(battleScreen);
let renderer=null;
function createBattleRenderer(){
  if(renderer) return;
  renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText='width:100%;height:100%;display:block';
  battleScreen.append(renderer.domElement,battleCaption);
}
const scene=new THREE.Scene();
scene.background=new THREE.Color('#204e65');
scene.fog=new THREE.Fog('#204e65',65,150);
const camera=new THREE.PerspectiveCamera(40,1,.1,250);
camera.position.set(23,29,33);
camera.lookAt(0,0,0);
scene.add(new THREE.HemisphereLight(0xc8efff,0x22323d,2.2));
const sunlight=new THREE.DirectionalLight(0xfff2ce,3);
sunlight.position.set(-18,35,12);
sunlight.castShadow=true;
sunlight.shadow.mapSize.set(2048,2048);
Object.assign(sunlight.shadow.camera,{left:-35,right:35,top:30,bottom:-30});
scene.add(sunlight);
const waterGeometry=new THREE.PlaneGeometry(180,180,90,90);
waterGeometry.rotateX(-Math.PI/2);
const water=new THREE.Mesh(waterGeometry,new THREE.MeshStandardMaterial({color:0x176984,metalness:.45,roughness:.32}));
water.position.y=-.22;water.receiveShadow=true;scene.add(water);
// Layered ripples provide surface detail between the larger geometric waves.
const waterTextureCanvas=document.createElement('canvas');
waterTextureCanvas.width=512;waterTextureCanvas.height=512;
const textureContext=waterTextureCanvas.getContext('2d');
textureContext.fillStyle='#508692';
textureContext.fillRect(0,0,512,512);
let textureSeed=57;
function textureRandom(){
  textureSeed=(textureSeed*1664525+1013904223)>>>0;
  return textureSeed/4294967296;
}
for(let i=0;i<6500;i++){
  const x=textureRandom()*512,y=textureRandom()*512;
  const bright=textureRandom()>.5;
  textureContext.strokeStyle=bright?'rgba(198,238,238,.19)':'rgba(9,42,56,.22)';
  textureContext.lineWidth=.5+textureRandom();
  textureContext.beginPath();
  textureContext.moveTo(x,y);
  textureContext.quadraticCurveTo(x+4,y-2,x+7+textureRandom()*9,y-1);
  textureContext.stroke();
}
const rippleTexture=new THREE.CanvasTexture(waterTextureCanvas);
rippleTexture.wrapS=rippleTexture.wrapT=THREE.RepeatWrapping;
rippleTexture.repeat.set(24,24);
water.material.map=rippleTexture;
water.material.bumpMap=rippleTexture;
water.material.bumpScale=.2;
water.material.roughness=.42;
water.material.needsUpdate=true;

// Keep scenery beyond the playable grids so it never covers a target.
const scenery=new THREE.Group();
scene.add(scenery);
const rockMaterial=new THREE.MeshStandardMaterial({color:0x56615e,roughness:.95,flatShading:true});
const grassMaterial=new THREE.MeshStandardMaterial({color:0x405846,roughness:1,flatShading:true});
const sandMaterial=new THREE.MeshStandardMaterial({color:0x99917a,roughness:1});
function island(x,z,radius,height){
  const shore=new THREE.Mesh(new THREE.CylinderGeometry(radius*.85,radius*1.12,.5,12),sandMaterial);
  shore.position.set(x,-.35,z);shore.receiveShadow=true;scenery.add(shore);
  for(let i=0;i<9;i++){
    const angle=i*2.4,spread=i===0?0:radius*.55;
    const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(1,1),i%3===0?grassMaterial:rockMaterial);
    rock.position.set(x+Math.cos(angle)*spread,height*.22,z+Math.sin(angle)*spread);
    rock.scale.set(radius*(.35+textureRandom()*.3),height*(.35+textureRandom()*.5),radius*(.3+textureRandom()*.25));
    rock.rotation.set(textureRandom(),textureRandom()*3,textureRandom()*.3);
    rock.castShadow=true;rock.receiveShadow=true;scenery.add(rock);
  }
}
island(-22,-13,4,5);
island(23,-12,6,7);
island(-22,14,5,4);
island(20,20,4,4);
island(-5,-27,7,8);
island(30,7,4,5);
for(let i=0;i<9;i++)island(-55+i*13,-51-(i%3)*4,6+(i%3)*2,9+i%4);

const fleetLayer=new THREE.Group();scene.add(fleetLayer);
const effects=new THREE.Group();scene.add(effects);
const material=(color)=>new THREE.MeshStandardMaterial({color,roughness:.5,metalness:.45});
const steel=material(0x8198a3),darkSteel=material(0x334b58),deckSteel=material(0x60747c),redHull=material(0x8f3029);
function box(parent,x,y,z,w,h,d,mat){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
  mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function shipModel(name){
  const length=fleet[name];
  const model=new THREE.Group();
  const outline=new THREE.Shape();
  outline.moveTo(-.34,-length/2+.12);
  outline.lineTo(.34,-length/2+.12);
  outline.lineTo(.43,length/2-.7);
  outline.quadraticCurveTo(.32,length/2-.15,0,length/2);
  outline.quadraticCurveTo(-.32,length/2-.15,-.43,length/2-.7);
  outline.closePath();
  const hullGeometry=new THREE.ExtrudeGeometry(outline,{depth:.35,bevelEnabled:true,bevelSize:.06,bevelThickness:.06,bevelSegments:2,steps:1});
  hullGeometry.rotateX(-Math.PI/2);
  const hull=new THREE.Mesh(hullGeometry,name==='Submarine'?darkSteel:steel);
  hull.castShadow=true;hull.receiveShadow=true;model.add(hull);
  box(model,0,.03,0,.67,.15,length-.3,redHull);
  if(name==='Carrier'){
    box(model,0,.44,-.15,.94,.12,length-.25,deckSteel);
    box(model,.31,.68,-.65,.22,.42,.8,steel);
    for(let z=-length/2+.5;z<length/2-.4;z+=.5)box(model,-.12,.512,z,.035,.006,.23,material(0xe8e8ca));
    for(let z=-1.4;z<1.3;z+=.8){
      box(model,.2,.56,z,.34,.04,.08,darkSteel);
      box(model,.2,.58,z,.08,.04,.3,darkSteel);
    }
  }else if(name==='Submarine'){
    box(model,0,.55,0,.28,.45,.65,darkSteel);
    box(model,0,.87,.1,.035,.25,.035,steel);
  }else{
    box(model,0,.48,-.2,.49,.3,length*.32,deckSteel);
    box(model,0,.73,-.2,.31,.22,.35,steel);
    box(model,0,1,-.28,.035,.4,.035,darkSteel);
    for(const z of [-length*.31,length*.28]){
      box(model,0,.46,z,.3,.17,.32,darkSteel);
      box(model,0,.49,z+.28,.055,.055,.48,steel);
    }
    box(model,0,.79,-.65,.16,.38,.18,darkSteel);
  }
  return model;
}
function point(key,isEnemy){
  return new THREE.Vector3((Number(key.slice(1))-5.5)+(isEnemy?-9:9),0,(rows.indexOf(key[0])-4.5)+(isEnemy?-3:3));
}
for(const isEnemy of [true,false]){
  const grid=new THREE.GridHelper(10,10,0x163c47,0x204651);
  grid.position.set(isEnemy?-9:9,.015,isEnemy?-3:3);
  grid.material.transparent=true;grid.material.opacity=.65;scene.add(grid);
  const outlinePoints=[
    new THREE.Vector3(-5,.025,-5),new THREE.Vector3(5,.025,-5),
    new THREE.Vector3(5,.025,5),new THREE.Vector3(-5,.025,5)
  ];
  const outline=new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(outlinePoints),
    new THREE.LineBasicMaterial({color:0x72b4bf})
  );
  outline.position.copy(grid.position);
  scene.add(outline);
}
function disposeGroup(group){
  for(const object of [...group.children]){
    object.traverse(child=>{
      if(child.geometry) child.geometry.dispose();
      if(child.userData.temporaryMaterial && child.material) child.material.dispose();
    });
    group.remove(object);
  }
}
function buildFleets(){
  disposeGroup(fleetLayer);
  for(const isEnemy of [true,false]){
    const board=isEnemy?enemy:occupied,shots=isEnemy?playerShots:computerShots;
    for(const name of Object.keys(fleet)){
      const cells=[...board].filter(([,n])=>n===name).map(([key])=>key);
      const sunk=cells.every(key=>shots.has(key));
      if(isEnemy && !sunk) continue;
      const first=point(cells[0],isEnemy),last=point(cells[cells.length-1],isEnemy);
      const model=shipModel(name);
      model.position.copy(first.clone().add(last).multiplyScalar(.5));
      if(cells[0][0]===cells[cells.length-1][0]) model.rotation.y=Math.PI/2;
      if(sunk){model.position.y=-.28;model.rotation.z=.2;}
      fleetLayer.add(model);
    }
    // Until a ship sinks, enemy damage appears only at revealed hit cells.
    if(isEnemy) for(const key of shots){
      if(!board.has(key)) continue;
      const name=board.get(key);
      const sunk=[...board].filter(([,n])=>n===name).every(([k])=>shots.has(k));
      if(sunk) continue;
      const wreck=box(fleetLayer,0,0,0,.55,.35,.65,darkSteel);
      wreck.position.copy(point(key,true));wreck.position.y=.12;
    }
  }
}
const flameMaterial=new THREE.MeshBasicMaterial({color:0xff771a,transparent:true,opacity:.9});
const smokeMaterial=new THREE.MeshBasicMaterial({color:0x23313a,transparent:true,opacity:.5});
function updateFire(time){
  disposeGroup(effects);
  for(const isEnemy of [true,false]){
    const board=isEnemy?enemy:occupied,shots=isEnemy?playerShots:computerShots;
    for(const key of shots){
      if(!board.has(key)) continue;
      const p=point(key,isEnemy);
      const fire=new THREE.Mesh(new THREE.ConeGeometry(.19,.7,6),flameMaterial);
      fire.position.copy(p);fire.position.y=.65;
      fire.scale.y=1+.25*Math.sin(time*19+p.x);effects.add(fire);
      const smoke=new THREE.Mesh(new THREE.SphereGeometry(.25,6,5),smokeMaterial);
      smoke.position.copy(p);smoke.position.y=1.3+(time*.5%1);smoke.position.x+=Math.sin(time+p.z)*.15;
      effects.add(smoke);
    }
  }
}
function renderBattle(time){
  rippleTexture.offset.set(time*.008,time*.004);
  const position=waterGeometry.attributes.position;
  for(let i=0;i<position.count;i++){
    position.setY(i,Math.sin(position.getX(i)*1.3+time*1.4)*.075+Math.cos(position.getZ(i)*1.6+time)*.05);
  }
  position.needsUpdate=true;
  updateFire(time);
  renderer.render(scene,camera);
}
async function battleShot(key,board,shots,prefix){
  createBattleRenderer();
  battleScreen.style.display='block';
  document.querySelector('#target').classList.remove('aiming');
  const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();};
  resize();window.addEventListener('resize',resize);
  buildFleets();
  const isEnemy=board===enemy;
  const firingBoard=isEnemy?occupied:enemy;
  const firingShots=isEnemy?computerShots:playerShots;
  const firingCells=[...firingBoard].filter(([,name])=>[...firingBoard].some(([k,n])=>n===name&&!firingShots.has(k)));
  const launch=point((firingCells[0]||[...firingBoard][0])[0],!isEnemy);
  launch.y=.8;
  const destination=point(key,isEnemy);destination.y=.25;
  const missile=new THREE.Group();
  const body=new THREE.Mesh(new THREE.CylinderGeometry(.045,.06,.65,10),steel);
  missile.add(body);
  const nose=new THREE.Mesh(new THREE.ConeGeometry(.05,.2,10),darkSteel);nose.position.y=.42;missile.add(nose);
  const exhaust=new THREE.Mesh(new THREE.ConeGeometry(.10,.45,8),flameMaterial);exhaust.rotation.z=Math.PI;exhaust.position.y=-.5;missile.add(exhaust);
  scene.add(missile);
  const burst=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({color:0xffa026,transparent:true}));
  burst.visible=false;scene.add(burst);
  let result=null,start=performance.now();
  try{
    return await new Promise(resolve=>{
      function frame(now){
        const elapsed=(now-start)/1000,flight=1.8;
        if(elapsed<flight){
          const t=elapsed/flight;
          const current=launch.clone().lerp(destination,t);
          current.y+=Math.sin(Math.PI*t)*7;
          missile.position.copy(current);
          const tangent=destination.clone().sub(launch);tangent.y+=Math.PI*7*Math.cos(Math.PI*t);
          missile.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tangent.normalize());
          battleCaption.textContent=(isEnemy?'Your fleet':'Enemy fleet')+' launches → '+key;
        }else{
          missile.visible=false;
          if(result===null){
            result=shoot(key,board,shots,prefix);
            buildFleets();
            burst.position.copy(destination);
          }
          const age=elapsed-flight,sunk=result.startsWith('sunk'),hit=board.has(key);
          burst.visible=age<(sunk?1.15:.55);
          burst.material.color.set(hit?0xff8a13:0xbceeff);
          burst.scale.setScalar(.1+age*(sunk?3.7:1.4));
          burst.scale.y=hit?burst.scale.x:burst.scale.x*.25;
          burst.material.opacity=Math.max(0,1-age/(sunk?1.15:.55));
          battleCaption.textContent=(isEnemy?'You':'Computer')+' · '+key+' · '+result;
        }
        renderBattle(now/1000);
        if(elapsed>flight+(result&&result.startsWith('sunk')?1.75:.9))resolve(result);
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }finally{
    scene.remove(missile,burst);
    missile.traverse(child=>{if(child.geometry)child.geometry.dispose();});
    burst.geometry.dispose();burst.material.dispose();
    window.removeEventListener('resize',resize);
    battleScreen.style.display='none';
  }
}

// Ship view uses the same damage state as the shot cinematics.
const shipViewButton=document.createElement('button');
shipViewButton.textContent='Ship view';
shipViewButton.style.marginLeft='12px';
shipViewButton.disabled=true;
document.querySelector('#message').after(shipViewButton);
let viewingShips=false;
const viewControls=document.createElement('div');
viewControls.style.cssText='position:absolute;top:16px;left:16px;right:16px;display:none;gap:12px;align-items:center;flex-wrap:wrap;padding:12px;background:#000c;color:white;font:14px Arial;z-index:1';
const deckSelect=document.createElement('select');
deckSelect.setAttribute('aria-label','View from ship');
for(const name of Object.keys(fleet))deckSelect.add(new Option(name,name));
const returnButton=document.createElement('button');
returnButton.textContent='Return to targeting (Esc)';
const viewHelp=document.createElement('span');
viewHelp.textContent='Drag to look · WASD or arrow keys to move';
viewControls.append(deckSelect,returnButton,viewHelp);
battleScreen.append(viewControls);
shipViewButton.onclick=()=>{
  if(resolvingTurn || viewingShips || enemy.size!==17)return;
  createBattleRenderer();
  viewingShips=true;
  const savedPosition=camera.position.clone(),savedRotation=camera.quaternion.clone();
  const keys=new Set();
  let yaw=0,pitch=0,dragging=false,lastX=0,lastY=0;
  function placeOnDeck(){
    const cells=[...occupied].filter(([,name])=>name===deckSelect.value).map(([key])=>point(key,false));
    const center=cells[0].clone().add(cells[cells.length-1]).multiplyScalar(.5);
    camera.position.copy(center);camera.position.y=1.7;
    yaw=0;pitch=-.04;
  }
  function resizeView(){
    renderer.setSize(innerWidth,innerHeight);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  function down(event){
    if(event.target!==renderer.domElement)return;
    dragging=true;lastX=event.clientX;lastY=event.clientY;
    renderer.domElement.setPointerCapture(event.pointerId);
  }
  function move(event){
    if(!dragging)return;
    yaw-=(event.clientX-lastX)*.004;
    pitch=Math.max(-1.25,Math.min(1.25,pitch-(event.clientY-lastY)*.004));
    lastX=event.clientX;lastY=event.clientY;
  }
  function up(){dragging=false;}
  function keydown(event){
    if(event.key==='Escape'){closeView();return;}
    if(event.target===deckSelect)return;
    if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(event.key.toLowerCase())){
      event.preventDefault();keys.add(event.key.toLowerCase());
    }
  }
  function keyup(event){keys.delete(event.key.toLowerCase());}
  function blur(){keys.clear();dragging=false;}
  function closeView(){
    if(!viewingShips)return;
    viewingShips=false;
    keys.clear();
    renderer.domElement.removeEventListener('pointerdown',down);
    renderer.domElement.removeEventListener('pointermove',move);
    renderer.domElement.removeEventListener('pointerup',up);
    renderer.domElement.removeEventListener('pointercancel',up);
    window.removeEventListener('keydown',keydown);
    window.removeEventListener('keyup',keyup);
    window.removeEventListener('blur',blur);
    window.removeEventListener('resize',resizeView);
    camera.position.copy(savedPosition);camera.quaternion.copy(savedRotation);
    viewControls.style.display='none';
    battleScreen.style.display='none';
    battleCaption.style.display='';
    shipViewButton.focus();
  }
  returnButton.onclick=closeView;
  deckSelect.onchange=placeOnDeck;
  renderer.domElement.style.touchAction='none';
  renderer.domElement.addEventListener('pointerdown',down);
  renderer.domElement.addEventListener('pointermove',move);
  renderer.domElement.addEventListener('pointerup',up);
  renderer.domElement.addEventListener('pointercancel',up);
  window.addEventListener('keydown',keydown);
  window.addEventListener('keyup',keyup);
  window.addEventListener('blur',blur);
  window.addEventListener('resize',resizeView);
  buildFleets();placeOnDeck();resizeView();
  battleScreen.style.display='block';
  viewControls.style.display='flex';
  battleCaption.style.display='none';
  returnButton.focus();
  let previous=performance.now();
  function look(now){
    if(!viewingShips)return;
    const speed=Math.min((now-previous)/1000,.05)*4;
    previous=now;
    const forward=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'));
    const strafe=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
    camera.position.x+=(-Math.sin(yaw)*forward+Math.cos(yaw)*strafe)*speed;
    camera.position.z+=(-Math.cos(yaw)*forward-Math.sin(yaw)*strafe)*speed;
    camera.position.x=THREE.MathUtils.clamp(camera.position.x,-28,28);
    camera.position.z=THREE.MathUtils.clamp(camera.position.z,-22,22);
    camera.quaternion.setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));
    renderBattle(now/1000);
    requestAnimationFrame(look);
  }
  requestAnimationFrame(look);
};
