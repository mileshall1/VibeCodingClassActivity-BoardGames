// Render battle cinematics with real three-dimensional hulls and lighting.
const battleScreen=document.createElement('div');
battleScreen.style.cssText='position:fixed;inset:0;z-index:200;background:#123e53;display:none';
battleScreen.setAttribute('role','dialog');
battleScreen.setAttribute('aria-label','Battle at sea');
const battleCaption=document.createElement('div');
battleCaption.style.cssText='position:absolute;bottom:6%;left:15%;right:15%;padding:15px;background:#000b;color:white;text-align:center;font:20px Arial;pointer-events:none';
document.body.append(battleScreen);
let renderer=null;
function resizeBattleViewport(){
  if(!renderer)return;
  const width=battleScreen.clientWidth||innerWidth,height=battleScreen.clientHeight||innerHeight;
  renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();
}
function createBattleRenderer(){
  if(renderer) return;
  renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText='width:100%;height:100%;display:block';
  const sceneMute=document.createElement('button');
  sceneMute.setAttribute('data-sound-toggle','');
  sceneMute.style.cssText='position:absolute;right:16px;top:80px;z-index:3';
  sceneMute.onclick=soundToggle.onclick;
  battleScreen.append(sceneMute);
  updateSoundButton();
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
const scorchedSteel=material(0x161d20);
function buildFleets(revealEnemy=false){
  disposeGroup(fleetLayer);
  for(const isEnemy of [true,false]){
    const board=isEnemy?enemy:occupied,shots=isEnemy?playerShots:computerShots;
    for(const name of Object.keys(fleet)){
      const cells=[...board].filter(([,n])=>n===name).map(([key])=>key).sort((a,b)=>a[0].localeCompare(b[0])||Number(a.slice(1))-Number(b.slice(1)));
      if(!cells.length)continue;
      const sunk=cells.length===fleet[name]&&cells.every(key=>shots.has(key));
      if(isEnemy && !sunk && !revealEnemy) continue;
      const first=point(cells[0],isEnemy),last=point(cells[cells.length-1],isEnemy);
      const model=shipModel(name);
      model.position.copy(first.clone().add(last).multiplyScalar(.5));
      if(cells[0][0]===cells[cells.length-1][0]) model.rotation.y=Math.PI/2;
      model.userData={shipName:name,isEnemy,sunk};
      model.updateMatrixWorld(true);
      for(const key of cells.filter(k=>shots.has(k))){
        const damagePoint=model.worldToLocal(point(key,isEnemy));
        box(model,damagePoint.x,.39,damagePoint.z,.61,.055,.7,scorchedSteel);
      }
      if(sunk){model.position.y=-2.8;model.rotation.z=.38;}
      fleetLayer.add(model);
    }
    // Until a ship sinks, enemy damage appears only at revealed hit cells.
    if(isEnemy && !revealEnemy) for(const key of shots){
      if(!board.has(key)) continue;
      const name=board.get(key);
      const shipCells=[...board].filter(([,n])=>n===name);
      const sunk=shipCells.length===fleet[name]&&shipCells.every(([k])=>shots.has(k));
      if(sunk) continue;
      const wreck=box(fleetLayer,0,0,0,.55,.35,.65,scorchedSteel);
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
      const name=board.get(key);
      const shipCells=[...board].filter(([,n])=>n===name);
      if(shipCells.length===fleet[name]&&shipCells.every(([k])=>shots.has(k))) continue;
      const p=point(key,isEnemy);
      const fire=new THREE.Mesh(new THREE.ConeGeometry(.19,.7,6),flameMaterial);
      fire.position.copy(p);fire.position.y=.65;
      fire.scale.y=1+.25*Math.sin(time*19+p.x);effects.add(fire);
      const damage=shipCells.filter(([k])=>shots.has(k)).length/fleet[name];
      const smokeSize=.16+damage*.33;
      const smoke=new THREE.Mesh(new THREE.SphereGeometry(smokeSize,8,6),smokeMaterial);
      smoke.position.copy(p);smoke.position.y=1.1+damage*.6+(time*.5%1);smoke.position.x+=Math.sin(time+p.z)*.15;
      effects.add(smoke);
      if(damage>=.5){
        const plume=new THREE.Mesh(new THREE.SphereGeometry(smokeSize*.8,8,6),smokeMaterial);
        plume.position.copy(smoke.position).add(new THREE.Vector3(.18,.45,.08));
        effects.add(plume);
      }
    }
  }
}
const shotTiles=new THREE.Group();
scene.add(shotTiles);
const hitTileMaterial=new THREE.MeshBasicMaterial({color:0xd51d25,transparent:true,opacity:.78,side:THREE.DoubleSide,depthWrite:false});
const missTileMaterial=new THREE.MeshBasicMaterial({color:0x00ff00,transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false});
let shotTileSignature=null;
function updateShotTiles(){
  const tiles=[];
  for(const isEnemy of [true,false]){
    const board=isEnemy?enemy:occupied,shots=isEnemy?playerShots:computerShots;
    for(const key of shots)tiles.push({key,isEnemy,hit:board.has(key)});
  }
  const signature=tiles.map(tile=>(tile.isEnemy?'enemy':'own')+tile.key+tile.hit).join('|');
  if(signature===shotTileSignature)return;
  shotTileSignature=signature;
  disposeGroup(shotTiles);
  for(const tile of tiles){
    const square=new THREE.Mesh(new THREE.PlaneGeometry(.96,.96),tile.hit?hitTileMaterial:missTileMaterial);
    square.rotation.x=-Math.PI/2;
    square.position.copy(point(tile.key,tile.isEnemy));square.position.y=.025;
    square.userData={key:tile.key,isEnemy:tile.isEnemy,hit:tile.hit};
    shotTiles.add(square);
  }
}
const rescuedCrews=new Map();
function renderBattle(time){
  for(const {evacuation,startedAt} of rescuedCrews.values()){
    evacuation.update(Math.max(0,time-startedAt));
  }
  rippleTexture.offset.set(time*.008,time*.004);
  const position=waterGeometry.attributes.position;
  for(let i=0;i<position.count;i++){
    position.setY(i,Math.sin(position.getX(i)*1.3+time*1.4)*.075+Math.cos(position.getZ(i)*1.6+time)*.05);
  }
  position.needsUpdate=true;
  updateFire(time);
  updateShotTiles();
  renderer.render(scene,camera);
  updateShipLabels();
}
function createImpact(position,hit,sunk){
  const group=new THREE.Group();
  group.position.copy(position);
  const particles=[];
  const count=sunk?65:hit?32:38;
  for(let i=0;i<count;i++){
    const smoke=hit && i%4===0;
    const debris=sunk && i%3===0;
    const mat=new THREE.MeshBasicMaterial({
      color:debris?0x343c40:smoke?0x303539:hit?(i%2?0xff7e13:0xffe39b):0xc2f3ff,
      transparent:true,opacity:smoke?.65:1
    });
    const geometry=debris?new THREE.BoxGeometry(.12,.08,.22):new THREE.SphereGeometry(smoke?.22:hit?.045:.07,5,4);
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.userData.temporaryMaterial=true;
    const angle=i*2.39996;
    const force=(sunk?2.7:hit?1.6:1.2)*(1+(i%7)/7);
    const velocity=new THREE.Vector3(Math.cos(angle)*force,smoke?1.5:2+(i%5)*.5,Math.sin(angle)*force);
    group.add(mesh);particles.push({mesh,velocity,smoke,debris});
  }
  const ring=new THREE.Mesh(
    new THREE.RingGeometry(.8,1,48),
    new THREE.MeshBasicMaterial({color:hit?0xffb443:0xd0faff,transparent:true,side:THREE.DoubleSide})
  );
  ring.userData.temporaryMaterial=true;
  ring.rotation.x=-Math.PI/2;ring.position.y=.02;group.add(ring);
  scene.add(group);
  return {
    group,
    update(age){
      ring.scale.setScalar(.1+age*(sunk?4:2));
      ring.material.opacity=Math.max(0,.8-age*.6);
      for(const {mesh,velocity,smoke,debris} of particles){
        mesh.position.copy(velocity).multiplyScalar(age);
        mesh.position.y-=smoke?0:2.5*age*age;
        if(debris)mesh.rotation.set(age*4,age*3,age*2);
        if(smoke)mesh.scale.setScalar(1+age*1.8);
        mesh.material.opacity=Math.max(0,(smoke?.65:1)-age*(smoke?.22:.45));
      }
    },
    dispose(){disposeGroup(group);scene.remove(group);}
  };
}
// Small repeating fabric patches stay visible on the low-poly crew models.
const camoPixels=new Uint8Array(32*32*4);
const camoPalette=[[72,88,47],[39,53,35],[116,107,73],[61,66,42]];
for(let y=0;y<32;y++){
  for(let x=0;x<32;x++){
    const patch=(Math.floor(x/5)*7+Math.floor(y/4)*11+Math.floor((x+y)/9))%4;
    const offset=(y*32+x)*4;
    camoPixels.set([...camoPalette[patch],255],offset);
  }
}
const camoTexture=new THREE.DataTexture(camoPixels,32,32);
camoTexture.magFilter=THREE.NearestFilter;
camoTexture.needsUpdate=true;
const uniformMaterial=new THREE.MeshStandardMaterial({map:camoTexture,roughness:1});
const helmetMaterial=new THREE.MeshStandardMaterial({color:0x48582f,roughness:.85});
const crewSkinMaterial=new THREE.MeshStandardMaterial({color:0xd7aa7e,roughness:1});
const floatOrangeMaterial=new THREE.MeshStandardMaterial({color:0xff7900,roughness:.65});
const floatWhiteMaterial=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.65});
function createCrewFigure(){
  const swimmer=new THREE.Group();
  const torso=new THREE.Mesh(new THREE.CylinderGeometry(.075,.08,.22,8),uniformMaterial);
  torso.name='camo-uniform';swimmer.add(torso);
  for(const side of [-1,1]){
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(.025,.024,.18,6),uniformMaterial);
    arm.position.set(side*.095,-.01,0);arm.rotation.z=side*.3;swimmer.add(arm);
    const leg=new THREE.Mesh(new THREE.CylinderGeometry(.03,.025,.15,6),uniformMaterial);
    leg.position.set(side*.038,-.17,0);swimmer.add(leg);
  }
  const head=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),crewSkinMaterial);
  head.position.y=.17;swimmer.add(head);
  const helmet=new THREE.Group();helmet.name='helmet';helmet.position.y=.19;
  helmet.add(new THREE.Mesh(new THREE.SphereGeometry(.064,10,6,0,Math.PI*2,0,Math.PI/2),helmetMaterial));
  const brim=new THREE.Mesh(new THREE.CylinderGeometry(.073,.073,.012,12),helmetMaterial);
  helmet.add(brim);swimmer.add(helmet);
  const ring=new THREE.Group();ring.name='life-ring';
  ring.rotation.x=Math.PI/2;ring.position.y=-.06;
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(.17,.043,8,32),floatOrangeMaterial));
  for(let i=0;i<4;i++){
    const stripe=new THREE.Mesh(new THREE.TorusGeometry(.17,.044,8,6,.43),floatWhiteMaterial);
    stripe.rotation.z=i*Math.PI/2-.215;ring.add(stripe);
  }
  swimmer.add(ring);
  return swimmer;
}
function createEvacuation(model){
  const group=new THREE.Group();
  const crew=[];
  model.updateMatrixWorld(true);
  for(let i=0;i<6;i++){
    const side=i%2===0?1:-1;
    const origin=model.localToWorld(new THREE.Vector3(side*.35,.7,(i/5-.5)*2));
    const swimmer=createCrewFigure();
    const outward=new THREE.Vector3(side,0,0).applyQuaternion(model.quaternion);
    const landing=origin.clone().addScaledVector(outward,1.1+i*.12);
    landing.y=.05;
    swimmer.position.copy(origin);group.add(swimmer);
    const splash=new THREE.Mesh(new THREE.RingGeometry(.14,.2,16),new THREE.MeshBasicMaterial({color:0xc2f3ff,transparent:true,side:THREE.DoubleSide}));
    splash.rotation.x=-Math.PI/2;splash.position.copy(landing);splash.visible=false;
    splash.userData.temporaryMaterial=true;group.add(splash);
    crew.push({swimmer,splash,origin,landing,delay:i*.11});
  }
  scene.add(group);
  return {
    group,
    update(age){
      for(const {swimmer,splash,origin,landing,delay} of crew){
        const jump=THREE.MathUtils.clamp((age-delay)/.65,0,1);
        swimmer.position.lerpVectors(origin,landing,jump);
        swimmer.position.y+=Math.sin(jump*Math.PI)*.8;
        const afloat=age-delay-.65;
        if(afloat>=0){
          swimmer.position.y=.05+Math.sin(afloat*5)*.035;
          swimmer.position.z+=Math.min(afloat,12)*.08;
          splash.visible=afloat<.6;
          splash.scale.setScalar(1+afloat*3);
          splash.material.opacity=Math.max(0,1-afloat/.6);
        }
      }
    },
    dispose(){disposeGroup(group);scene.remove(group);}
  };
}
function createLaunchEffects(origin){
  const group=new THREE.Group();
  const flash=new THREE.Mesh(new THREE.SphereGeometry(.3,8,6),new THREE.MeshBasicMaterial({color:0xffe4a0,transparent:true}));
  flash.userData.temporaryMaterial=true;
  flash.position.copy(origin);group.add(flash);
  const puffs=[];
  for(let i=0;i<20;i++){
    const puff=new THREE.Mesh(new THREE.SphereGeometry(.09,6,5),new THREE.MeshBasicMaterial({color:0xd0d9d8,transparent:true,opacity:0}));
    puff.userData.temporaryMaterial=true;puff.visible=false;group.add(puff);
    puffs.push({mesh:puff,born:-1});
  }
  scene.add(group);
  let lastEmission=-1,next=0;
  return {
    group,
    update(age,current){
      flash.visible=age<.25;
      flash.material.opacity=Math.max(0,1-age/.25);
      flash.scale.setScalar(1+age*5);
      if(current && age-lastEmission>.045){
        const puff=puffs[next++%puffs.length];
        puff.mesh.position.copy(current);puff.born=age;puff.mesh.visible=true;
        lastEmission=age;
      }
      for(const puff of puffs){
        const life=age-puff.born;
        puff.mesh.visible=puff.born>=0 && life<1;
        puff.mesh.scale.setScalar(1+life*2.5);
        puff.mesh.material.opacity=Math.max(0,.55*(1-life));
      }
    },
    dispose(){disposeGroup(group);scene.remove(group);}
  };
}
async function battleShot(key,board,shots,prefix,authoritativeResult=null){
  const animationSpeed=currentAnimationSpeed();
  if(animationSpeed===0){
    if(authoritativeResult)shots.add(key);
    const result=authoritativeResult||shoot(key,board,shots,prefix);
    playBattleSound(result.startsWith('sunk')?'sunk':result.startsWith('hit')?'hit':'miss');
    if(result.startsWith('sunk')){
      buildFleets();
      const model=fleetLayer.children.find(ship=>ship.userData.shipName===board.get(key)&&ship.userData.isEnemy===(board===enemy));
      model.position.y=0;model.rotation.z=0;
      const evacuation=createEvacuation(model);
      const startedAt=performance.now()/1000-2;
      evacuation.update(2);
      rescuedCrews.set((board===enemy?'enemy:':'player:')+board.get(key),{evacuation,startedAt});
      model.position.y=-2.8;model.rotation.z=.38;
    }
    if(viewingShips&&!result.startsWith('sunk'))buildFleets();
    return result;
  }
  const firstPersonAtLaunch=viewingShips;
  playBattleSound('launch');
  createBattleRenderer();
  battleScreen.style.display='block';
  battleCaption.style.display='';
  document.querySelector('#target').classList.remove('aiming');
  const resize=resizeBattleViewport;
  resize();window.addEventListener('resize',resize);
  buildFleets();
  const isEnemy=board===enemy;
  const firingBoard=isEnemy?occupied:enemy;
  const firingShots=isEnemy?computerShots:playerShots;
  const firingCells=[...firingBoard].filter(([,name])=>[...firingBoard].some(([k,n])=>n===name&&!firingShots.has(k)));
  const launch=point((firingCells[0]||[...firingBoard][0]||['E5'])[0],!isEnemy);
  launch.y=.8;
  if(firstPersonAtLaunch && isEnemy){
    const selectedCells=[...occupied].filter(([,name])=>name===deckSelect.value);
    if(selectedCells.some(([key])=>!computerShots.has(key))){
      const positions=selectedCells.map(([key])=>point(key,false));
      launch.copy(positions[0]).add(positions[positions.length-1]).multiplyScalar(.5);
      launch.y=.85;
    }
  }
  const destination=point(key,isEnemy);destination.y=.25;
  const missile=new THREE.Group();
  const body=new THREE.Mesh(new THREE.CylinderGeometry(.045,.06,.65,10),steel);
  missile.add(body);
  const nose=new THREE.Mesh(new THREE.ConeGeometry(.05,.2,10),darkSteel);nose.position.y=.42;missile.add(nose);
  const exhaust=new THREE.Mesh(new THREE.ConeGeometry(.10,.45,8),flameMaterial);exhaust.rotation.z=Math.PI;exhaust.position.y=-.5;missile.add(exhaust);
  const launchEffects=createLaunchEffects(launch);
  scene.add(missile);
  const burst=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({color:0xffa026,transparent:true}));
  burst.visible=false;scene.add(burst);
  const savedCamera=camera.position.clone(),savedRotation=camera.quaternion.clone();
  let result=null,start=performance.now(),impact=null,sinkingModel=null,evacuation=null;
  let impactCamera=null;
  const lookTarget=launch.clone();
  const direction=destination.clone().sub(launch).normalize();
  const chaseOffset=direction.clone().multiplyScalar(-7).add(new THREE.Vector3(4,5,4));
  try{
    return await new Promise(resolve=>{
      function frame(now){
        const elapsed=(now-start)/1000*animationSpeed,flight=1.8;
        if(elapsed<flight){
          const t=elapsed/flight;
          const current=launch.clone().lerp(destination,t);
          current.y+=Math.sin(Math.PI*t)*7;
          missile.position.copy(current);
          launchEffects.update(elapsed,current);
          if(!firstPersonAtLaunch){
            const chase=current.clone().add(chaseOffset);
            camera.position.lerpVectors(savedCamera,chase,THREE.MathUtils.smoothstep(t,0,.5));
            lookTarget.copy(current).lerp(destination,.25);
            camera.lookAt(lookTarget);
          }
          const tangent=destination.clone().sub(launch);tangent.y+=Math.PI*7*Math.cos(Math.PI*t);
          missile.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tangent.normalize());
          battleCaption.textContent=(isEnemy?'Your fleet':'Enemy fleet')+' launches → '+key;
        }else{
          missile.visible=false;
          launchEffects.update(elapsed,null);
          if(result===null){
            if(authoritativeResult)shots.add(key);
            result=authoritativeResult||shoot(key,board,shots,prefix);
            playBattleSound(result.startsWith('sunk')?'sunk':result.startsWith('hit')?'hit':'miss');
            buildFleets();
            burst.position.copy(destination);
            impact=createImpact(destination,board.has(key),result.startsWith('sunk'));
            impactCamera=camera.position.clone();
            if(result.startsWith('sunk')){
              sinkingModel=fleetLayer.children.find(model=>model.userData.shipName===board.get(key)&&model.userData.isEnemy===isEnemy);
              sinkingModel.position.y=0;sinkingModel.rotation.z=0;
              evacuation=createEvacuation(sinkingModel);
              rescuedCrews.set((isEnemy?'enemy:':'player:')+board.get(key),{evacuation,startedAt:now/1000});
            }
          }
          const age=elapsed-flight,sunk=result.startsWith('sunk'),hit=board.has(key);
          impact.update(age);

          if(!firstPersonAtLaunch){
            const closeCamera=destination.clone().add(new THREE.Vector3(7,7,9));
            camera.position.lerpVectors(impactCamera,closeCamera,THREE.MathUtils.smoothstep(age,0,.7));
            camera.lookAt(destination);
          }
          if(sinkingModel){
            const sinkProgress=THREE.MathUtils.smoothstep(age,0,2.4);
            sinkingModel.position.y=-2.8*sinkProgress;
            sinkingModel.rotation.z=.38*sinkProgress;
            sinkingModel.rotation.x=.15*sinkProgress;
          }
          burst.visible=age<(sunk?1.15:.55);
          burst.material.color.set(hit?0xff8a13:0xbceeff);
          burst.scale.setScalar(.1+age*(sunk?3.7:1.4));
          burst.scale.y=hit?burst.scale.x:burst.scale.x*.25;
          burst.material.opacity=Math.max(0,1-age/(sunk?1.15:.55));
          battleCaption.textContent=(isEnemy?'You':onlineMode?'Opponent':'Computer')+' · '+key+' · '+result;
        }
        renderBattle(now/1000);
        if(elapsed>flight+(result&&result.startsWith('sunk')?2.7:1.5))resolve(result);
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }finally{
    if(!firstPersonAtLaunch){camera.position.copy(savedCamera);camera.quaternion.copy(savedRotation);}
    if(impact)impact.dispose();

    if(sinkingModel){sinkingModel.position.y=-2.8;sinkingModel.rotation.z=.38;}
    launchEffects.dispose();
    scene.remove(missile,burst);
    missile.traverse(child=>{if(child.geometry)child.geometry.dispose();});
    burst.geometry.dispose();burst.material.dispose();
    window.removeEventListener('resize',resize);
    battleScreen.style.display=viewingShips?'block':'none';
    battleCaption.style.display=viewingShips?'none':'';
  }
}

// Ship view uses the same damage state as the shot cinematics.
const shipViewButton=document.createElement('button');
shipViewButton.textContent='Ship view';
shipViewButton.style.marginLeft='12px';
shipViewButton.disabled=true;
document.querySelector('h2').after(shipViewButton);
shipViewButton.id='ship-view';
let viewingShips=false;
let shipViewEpoch=0;
const viewControls=document.createElement('div');
viewControls.style.cssText='position:absolute;top:16px;left:16px;right:16px;display:none;gap:12px;align-items:center;flex-wrap:wrap;padding:12px;background:#000c;color:white;font:14px Arial;z-index:1';
const deckSelect=document.createElement('select');
deckSelect.setAttribute('aria-label','View from ship');
for(const name of Object.keys(fleet))deckSelect.add(new Option(name,name));
const returnButton=document.createElement('button');
returnButton.textContent='Exit Ship view (Esc)';
const viewHelp=document.createElement('span');
viewHelp.textContent='Drag to look · WASD to move · Click enemy water or enter a coordinate, then Fire';
const shipTargetInput=document.createElement('input');
shipTargetInput.id='ship-target-coordinate';shipTargetInput.maxLength=3;shipTargetInput.placeholder='A1';
shipTargetInput.setAttribute('aria-label','Target coordinate');
shipTargetInput.autocomplete='off';
const shipFireButton=document.createElement('button');
shipFireButton.id='ship-view-fire';shipFireButton.textContent='Fire';shipFireButton.disabled=true;
const shipTargetStatus=document.createElement('span');
shipTargetStatus.setAttribute('role','status');
shipTargetStatus.textContent='Select a target in enemy waters.';
const birdEyeButton=document.createElement('button');
birdEyeButton.id='bird-eye-view';birdEyeButton.textContent="Bird’s-eye view";
birdEyeButton.setAttribute('aria-pressed','false');
const minimizeViewButton=document.createElement('button');
minimizeViewButton.textContent='Minimize';minimizeViewButton.id='minimize-ship-view';
const maximizeViewButton=document.createElement('button');
maximizeViewButton.textContent='Maximize';maximizeViewButton.id='maximize-ship-view';
maximizeViewButton.disabled=true;
const shipTurnIndicator=document.createElement('div');
shipTurnIndicator.id='ship-turn-indicator';shipTurnIndicator.setAttribute('role','status');
shipTurnIndicator.setAttribute('aria-live','polite');
const minimap=document.createElement('aside');
minimap.id='ship-minimap';minimap.setAttribute('aria-label','Battle minimap');
minimap.innerHTML='<strong>TACTICAL MAP</strong><svg role="img" aria-label="Your fleet and confirmed enemy shots" viewBox="-17 -12 34 24"><g class="minimap-cells"></g><path class="minimap-camera" d="M 0 -1 L -.55 .6 L 0 .3 L .55 .6 Z" fill="white" stroke="black" stroke-width=".1"/></svg><small>Gray: fleet · Red: hit · Green: miss<br>White arrow: your position</small>';
const hudStyles=document.createElement('style');
hudStyles.textContent=`
#ship-turn-indicator{position:absolute;bottom:20px;left:20px;padding:12px 18px;border:1px solid #00ff00;background:#000e;color:#00ff00;font:700 15px monospace;z-index:3;max-width:calc(100% - 330px)}
#ship-turn-indicator[data-state="waiting"]{border-color:#ffbe55;color:#ffbe55}
#ship-minimap{position:absolute;right:20px;bottom:20px;width:250px;padding:12px;background:#000e;border:1px solid #00ff00;color:#00ff00;z-index:3;font:12px monospace;pointer-events:none}
#ship-minimap svg{display:block;width:100%;height:auto;margin:8px 0} #ship-minimap small{color:#ddd;font:10px monospace}
#ship-view-controls{z-index:4!important;border:1px solid #00ff00;max-height:45%;overflow:auto}
#ship-view-controls button,#ship-view-controls select,#ship-view-controls input{font-size:14px;padding:7px 10px}
#ship-view-controls input{width:60px} #ship-view-controls span{font:12px monospace}
.ship-view-compact{inset:auto 16px 16px auto!important;width:min(540px,calc(100vw - 32px));height:min(390px,calc(100vh - 32px));border:2px solid #00ff00;box-shadow:0 12px 60px #000c}
.ship-view-compact #ship-minimap,.ship-view-compact .ship-view-help{display:none}
.ship-view-compact #ship-turn-indicator{bottom:8px;left:8px;max-width:calc(100% - 40px);font-size:12px;padding:7px}
@media(max-width:650px){#ship-minimap{width:150px;right:8px;bottom:8px;padding:7px}#ship-turn-indicator{left:8px;bottom:8px;max-width:calc(100% - 200px);font-size:12px;padding:8px}#ship-view-controls{top:8px!important;left:8px!important;right:8px!important;gap:6px!important}}
`;
document.head.append(hudStyles);
viewHelp.className='ship-view-help';viewControls.id='ship-view-controls';
viewControls.append(deckSelect,birdEyeButton,minimizeViewButton,maximizeViewButton,returnButton,viewHelp,shipTargetInput,shipFireButton,shipTargetStatus);
battleScreen.append(shipTurnIndicator,minimap);
shipTurnIndicator.hidden=true;minimap.hidden=true;
let birdEyeView=false;
let minimapSignature='';
function setShipViewCompact(compact){
  battleScreen.classList.toggle('ship-view-compact',compact);
  minimizeViewButton.disabled=compact;maximizeViewButton.disabled=!compact;
  resizeBattleViewport();
}
minimizeViewButton.onclick=()=>setShipViewCompact(true);
maximizeViewButton.onclick=()=>setShipViewCompact(false);
function updateShipViewHUD(){
  shipTurnIndicator.hidden=!viewingShips;minimap.hidden=!viewingShips;
  if(!viewingShips)return;
  let text,state='waiting';
  if(finished)text='BATTLE COMPLETE';
  else if(onlineMode){
    if(!onlineSession?.connected?.every(Boolean))text='PAUSED · Opponent disconnected';
    else if(resolvingTurn||onlineShotRequested||onlineSession?.pending)text='SHOT IN FLIGHT · Please wait';
    else if(onlineSession.canFire){text='YOUR TURN · Select a target, then Fire';state='ready';}
    else text='PLAYER '+((onlineSession?.turn??0)+1)+'’S TURN · Waiting for opponent';
  }else if(resolvingTurn)text=message.textContent.includes('Computer firing')?'COMPUTER’S TURN · Incoming fire':'SHOT IN FLIGHT · Please wait';
  else{text='YOUR TURN · Select a target, then Fire';state='ready';}
  if(shipTurnIndicator.textContent!==text)shipTurnIndicator.textContent=text;
  shipTurnIndicator.dataset.state=state;
  const signature=JSON.stringify([[...occupied],[...playerShots],[...computerShots],shipViewTarget]);
  if(signature!==minimapSignature){
    minimapSignature=signature;
    let cells='';
    for(const isEnemy of [true,false]){
      const shots=isEnemy?playerShots:computerShots,board=isEnemy?enemy:occupied;
      for(const key of coordinates){
        const pos=point(key,isEnemy),fired=shots.has(key);
        const fill=fired?(board.has(key)?'#d71927':'#00aa00'):!isEnemy&&board.has(key)?'#819399':'#020b0d';
        cells+='<rect x="'+(pos.x-.5)+'" y="'+(pos.z-.5)+'" width="1" height="1" fill="'+fill+'" stroke="'+(isEnemy&&key===shipViewTarget?'white':'#008000')+'" stroke-width="'+(isEnemy&&key===shipViewTarget?'.16':'.045')+'"/>';
      }
      cells+='<text x="'+(isEnemy?-9:9)+'" y="'+(isEnemy?-9: -3)+'" text-anchor="middle" fill="#00ff00" font-size="1.2">'+(isEnemy?'ENEMY':'YOUR FLEET')+'</text>';
    }
    minimap.querySelector('.minimap-cells').innerHTML=cells;
  }
  const angle=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').y;
  minimap.querySelector('.minimap-camera').setAttribute('transform','translate('+THREE.MathUtils.clamp(camera.position.x,-16,16)+' '+THREE.MathUtils.clamp(camera.position.z,-11,11)+') rotate('+(-angle*180/Math.PI)+')');
}

let shipViewTarget=null;
const shipTargetMarker=new THREE.LineLoop(
  new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-.48,0,-.48),new THREE.Vector3(.48,0,-.48),
    new THREE.Vector3(.48,0,.48),new THREE.Vector3(-.48,0,.48)
  ]),new THREE.LineBasicMaterial({color:0xffffff})
);
shipTargetMarker.visible=false;scene.add(shipTargetMarker);
function enemyCoordinateAtWorld(point){
  if(point.x< -14 || point.x>= -4 || point.z< -8 || point.z>=2)return null;
  return rows[Math.floor(point.z+8)]+(Math.floor(point.x+14)+1);
}
function canFireFromShipView(){
  return viewingShips&&!finished&&!resolvingTurn&&(!onlineMode||!!onlineSession?.canFire&&!onlineShotRequested);
}
function selectShipViewTarget(value){
  const key=String(value||'').trim().toUpperCase();
  shipViewTarget=null;shipTargetMarker.visible=false;
  if(!/^[A-J](10|[1-9])$/.test(key)){
    shipTargetStatus.textContent='Select a target in enemy waters.';
  }else if(playerShots.has(key)){
    shipTargetStatus.textContent=key+' was already fired on. Choose another cell.';
  }else{
    shipViewTarget=key;shipTargetInput.value=key;
    shipTargetMarker.position.copy(point(key,true));shipTargetMarker.position.y=.04;
    shipTargetMarker.visible=viewingShips;
    shipTargetStatus.textContent='Target '+key+(canFireFromShipView()?' selected.':' selected. Waiting for your turn.');
  }
  shipFireButton.disabled=!shipViewTarget||!canFireFromShipView();
  shipFireButton.textContent=shipViewTarget?'Fire at '+shipViewTarget:'Fire';
}
shipTargetInput.oninput=()=>selectShipViewTarget(shipTargetInput.value);
shipFireButton.onclick=()=>{
  if(!shipViewTarget||!canFireFromShipView())return;
  const target=shipViewTarget;
  shipTargetInput.value='';selectShipViewTarget(null);
  return Promise.resolve(turn(target)).catch(error=>{message.textContent='Unable to fire: '+error.message;});
};
function pickShipViewTarget(event){
  const bounds=renderer.domElement.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return;
  const pointer=new THREE.Vector2((event.clientX-bounds.left)/bounds.width*2-1,-(event.clientY-bounds.top)/bounds.height*2+1);
  camera.updateMatrixWorld();
  const raycaster=new THREE.Raycaster();
  raycaster.setFromCamera(pointer,camera);
  const target=raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-.04),new THREE.Vector3());
  selectShipViewTarget(target?enemyCoordinateAtWorld(target):null);
}
battleScreen.append(viewControls);
shipViewButton.onclick=()=>{
  if(resolvingTurn || viewingShips || occupied.size!==17 || (!onlineMode && enemy.size!==17))return;
  createBattleRenderer();
  viewingShips=true;
  const viewEpoch=++shipViewEpoch;
  const savedPosition=camera.position.clone(),savedRotation=camera.quaternion.clone();
  const keys=new Set();
  let yaw=0,pitch=0,dragging=false,lastX=0,lastY=0,startX=0,startY=0,dragDistance=0;
  function placeOnDeck(){
    birdEyeView=false;birdEyeButton.textContent="Bird’s-eye view";birdEyeButton.setAttribute('aria-pressed','false');
    const cells=[...occupied].filter(([,name])=>name===deckSelect.value).map(([key])=>point(key,false));
    const center=cells[0].clone().add(cells[cells.length-1]).multiplyScalar(.5);
    camera.position.copy(center);camera.position.y=1.7;
    yaw=Math.atan2(center.x+9,center.z+3);pitch=-Math.atan2(1.7,Math.hypot(center.x+9,center.z+3));
  }
  const resizeView=resizeBattleViewport;
  let deckPosition,deckRotation;
  birdEyeButton.onclick=()=>{
    birdEyeView=!birdEyeView;keys.clear();dragging=false;
    if(birdEyeView){
      deckPosition=camera.position.clone();deckRotation=camera.quaternion.clone();
      camera.position.set(0,34,.01);camera.lookAt(0,0,0);
    }else{camera.position.copy(deckPosition);camera.quaternion.copy(deckRotation);}
    birdEyeButton.textContent=birdEyeView?'Return to deck':"Bird’s-eye view";
    birdEyeButton.setAttribute('aria-pressed',String(birdEyeView));
    updateShipViewHUD();
  };
  function down(event){
    if(event.target!==renderer.domElement)return;
    dragging=true;lastX=startX=event.clientX;lastY=startY=event.clientY;dragDistance=0;
    renderer.domElement.setPointerCapture(event.pointerId);
  }
  function move(event){
    if(!dragging)return;
    dragDistance=Math.max(dragDistance,Math.hypot(event.clientX-startX,event.clientY-startY));
    if(birdEyeView)return;
    yaw-=(event.clientX-lastX)*.004;
    pitch=Math.max(-1.25,Math.min(1.25,pitch-(event.clientY-lastY)*.004));
    lastX=event.clientX;lastY=event.clientY;
  }
  function up(event){
    const clicked=dragging&&event.type!=='pointercancel'&&Math.max(dragDistance,Math.hypot(event.clientX-startX,event.clientY-startY))<6;
    dragging=false;
    if(clicked)pickShipViewTarget(event);
  }
  function keydown(event){
    if(event.key==='Escape'){closeView();return;}
    if(event.target instanceof Element && event.target.closest('input,select,button'))return;
    if(birdEyeView)return;
    if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(event.key.toLowerCase())){
      event.preventDefault();keys.add(event.key.toLowerCase());
    }
  }
  function keyup(event){keys.delete(event.key.toLowerCase());}
  function blur(){keys.clear();dragging=false;}
  function closeView(){
    if(!viewingShips)return;
    viewingShips=false;shipViewEpoch++;birdEyeView=false;
    setShipViewCompact(false);updateShipViewHUD();
    shipTargetMarker.visible=false;shipViewTarget=null;
    shipFireButton.disabled=true;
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
    battleScreen.style.display=endScreenActive?'block':'none';
    battleCaption.style.display=endScreenActive?'none':'';
    if(endScreenActive)frameWinningFleet(endScreenWon);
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
  shipTargetInput.value='';selectShipViewTarget(null);
  buildFleets();placeOnDeck();setShipViewCompact(false);resizeView();updateShipViewHUD();
  battleScreen.style.display='block';
  viewControls.style.display='flex';
  battleCaption.style.display='none';
  returnButton.focus();
  let previous=performance.now();
  function look(now){
    if(!viewingShips||viewEpoch!==shipViewEpoch)return;
    const speed=Math.min((now-previous)/1000,.05)*4;
    previous=now;
    const forward=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'));
    const strafe=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
    if(!birdEyeView){
    camera.position.x+=(-Math.sin(yaw)*forward+Math.cos(yaw)*strafe)*speed;
    camera.position.z+=(-Math.cos(yaw)*forward-Math.sin(yaw)*strafe)*speed;
    camera.position.x=THREE.MathUtils.clamp(camera.position.x,-28,28);
    camera.position.z=THREE.MathUtils.clamp(camera.position.z,-22,22);
    camera.quaternion.setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));
    }
    updateShipViewHUD();
    shipFireButton.disabled=!shipViewTarget||!canFireFromShipView();
    renderBattle(now/1000);
    requestAnimationFrame(look);
  }
  requestAnimationFrame(look);
};


// The final screen can reveal both fleets because targeting is complete.
let endScreenActive=false;
let endScreenWon=false;
function frameWinningFleet(won){
  const center=new THREE.Vector3(won?9:-9,0,won?3:-3);
  camera.position.copy(center).add(new THREE.Vector3(12,13,17));
  camera.lookAt(center);
}
function showGameEnd(won){
  createBattleRenderer();
  endScreenActive=true;endScreenWon=won;
  buildFleets(true);
  if(!viewingShips)viewControls.style.display='none';
  battleCaption.style.display='none';
  battleScreen.style.display='block';
  battleScreen.setAttribute('aria-label',won?'Victory':'Defeat');
  if(!viewingShips)frameWinningFleet(won);
  const oldPanel=battleScreen.querySelector('.end-panel');
  if(oldPanel)oldPanel.remove();
  const panel=document.createElement('section');
  panel.className='end-panel';
  panel.setAttribute('role','alertdialog');
  panel.setAttribute('aria-modal','true');
  panel.setAttribute('aria-labelledby','end-title');
  const title=document.createElement('h2');
  title.id='end-title';
  title.textContent=won?'Victory':'Defeat';
  if(!won)title.style.color='#ff795e';
  const detail=document.createElement('p');
  detail.textContent=won?'All five enemy ships sunk. Your surviving fleet holds the water.':'Your fleet has been sunk. The enemy fleet holds the water.';
  const rematch=document.createElement('button');
  rematch.id='request-rematch';rematch.textContent='Rematch';
  rematch.hidden=!onlineMode;
  rematch.onclick=()=>requestRematch();
  const rematchStatus=document.createElement('p');
  rematchStatus.className='rematch-status';
  rematchStatus.setAttribute('aria-live','polite');
  const again=document.createElement('button');
  again.id='play-again';
  again.textContent=onlineMode?'New room':'Play again';
  again.onclick=()=>{endScreenActive=false;restartGame();};
  const statsTable=document.createElement('table');
  statsTable.className='battle-stats';
  statsTable.innerHTML='<caption>Battle stats</caption><thead><tr><th></th><th>You</th><th>Computer</th></tr></thead>';
  const yours=battleStats(enemy,playerShots),theirs=battleStats(occupied,computerShots);
  const body=document.createElement('tbody');
  for(const [label,key] of [['Shots','shots'],['Hits','hits'],['Accuracy','accuracy'],['Ships sunk','sunk']]){
    const row=document.createElement('tr');
    row.innerHTML='<th scope="row">'+label+'</th><td>'+yours[key]+(key==='accuracy'?'%':'')+'</td><td>'+theirs[key]+(key==='accuracy'?'%':'')+'</td>';
    body.append(row);
  }
  if(onlineMode)statsTable.querySelector('thead th:last-child').textContent='Opponent';
  statsTable.append(body);
  panel.append(title,detail,statsTable,rematch,rematchStatus,again);
  battleScreen.append(panel);
  if(onlineMode)updateRematchStatus();
  again.focus();
  function renderEnd(now){
    if(!endScreenActive)return;
    renderer.setSize(innerWidth,innerHeight);
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    if(!viewingShips)renderBattle(now/1000);
    requestAnimationFrame(renderEnd);
  }
  requestAnimationFrame(renderEnd);
}


const shipLabels=document.createElement('div');
shipLabels.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden';
battleScreen.append(shipLabels);
const shipLabelNodes=new Map();
for(const name of Object.keys(fleet)){
  const label=document.createElement('span');
  label.className='ship-label';
  const title=document.createElement('span');title.textContent=name;
  const health=document.createElement('progress');health.max=fleet[name];health.value=fleet[name];
  health.setAttribute('aria-label',name+' health');
  label.append(title,health);
  shipLabels.append(label);shipLabelNodes.set(name,label);
}
function updateShipLabels(){
  shipLabels.style.display=viewingShips?'block':'none';
  if(!viewingShips)return;
  camera.updateMatrixWorld();
  for(const [name,label] of shipLabelNodes){
    const model=fleetLayer.children.find(ship=>ship.userData.shipName===name && !ship.userData.isEnemy);
    if(!model || model.userData.sunk){label.hidden=true;continue;}
    const projected=model.position.clone().add(new THREE.Vector3(0,1.35,0)).project(camera);
    const visible=projected.z>-1 && projected.z<1 && Math.abs(projected.x)<.95 && Math.abs(projected.y)<.85;
    label.hidden=!visible;
    const remaining=[...occupied].filter(([key,n])=>n===name&&!computerShots.has(key)).length;
    label.querySelector('progress').value=remaining;
    label.style.left=(projected.x+1)*50+'%';
    label.style.top=(1-projected.y)*50+'%';
  }
}
