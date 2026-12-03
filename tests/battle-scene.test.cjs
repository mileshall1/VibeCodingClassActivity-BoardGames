const test = require('node:test');
const assert = require('node:assert/strict');
const { game } = require('./harness.cjs');

test('3D models have hulls and raised geometry for every ship', t => {
  const g = game(t);
  for (const name of ['Carrier','Battleship','Cruiser','Submarine','Destroyer']) {
    assert.ok(g.run("shipModel('"+name+"').children.length") >= 4);
  }
  assert.equal(g.run("scene.children.filter(o=>o.type==='LineLoop'&&o!==shipTargetMarker).length"), 2);
  assert.equal(g.run('scenery.children.length'), 150);
});

test('water ripples and wave heights change with time', t => {
  const g = game(t);
  g.run('createBattleRenderer(); renderBattle(0); const heightBefore=waterGeometry.attributes.position.getY(0); renderBattle(1)');
  assert.notEqual(g.run('waterGeometry.attributes.position.getY(0)'), g.run('heightBefore'));
  assert.equal(g.run('rippleTexture.offset.x'), .008);
});

test('enemy models remain hidden until a whole ship is sunk', t => {
  const g = game(t); g.setup();
  g.run('buildFleets()');
  assert.equal(g.run('fleetLayer.children.length'), 5);
  g.run("const keys=[...enemy].filter(([,n])=>n==='Destroyer').map(([k])=>k); playerShots.add(keys[0]); buildFleets()");
  assert.equal(g.run('fleetLayer.children.length'), 6);
  g.run('playerShots.add(keys[1]); buildFleets()');
  assert.equal(g.run('fleetLayer.children.length'), 6);
  assert.equal(g.run('fleetLayer.children.filter(o=>o.isGroup).length'), 6);
});

test('miss, hit, sinking, and return fire resolve once and close the scene', async t => {
  const g = game(t); g.setup();
  g.run("enemy.clear(); let fixtureRow=0; for(const [name,length] of Object.entries(fleet)){const row=name==='Destroyer'?'A':'BCDE'[fixtureRow++]; for(let c=1;c<=length;c++)enemy.set(row+c,name)}");
  for (const [coordinate, expected] of [['J10','miss'],['A1','hit Destroyer'],['A2','sunk Destroyer']]) {
    assert.equal(await g.animate("battleShot('"+coordinate+"',enemy,playerShots,'enemy-')"), expected);
    assert.equal(g.run('battleScreen.style.display'), 'none');
  }
  const ownKey = g.run('[...occupied.keys()][0]');
  assert.match(await g.animate("battleShot('"+ownKey+"',occupied,computerShots,'')"), /^hit /);
  assert.equal(g.w.document.querySelectorAll('#history li').length, 4);
  assert.ok(g.run('effects.children.length') > 0);
});

test('missile launches from player fleet toward selected enemy square', t => {
  const g = game(t); g.setup();
  g.run("const pendingFlight=battleShot('A1',enemy,playerShots,'enemy-')");
  g.frame();
  const startX=g.run('scene.children[scene.children.length-2].position.x');
  assert.ok(startX > 0, 'player missile starts on player side');
  for(let i=0;i<14;i++)g.frame();
  const endX=g.run('scene.children[scene.children.length-2].position.x');
  assert.ok(endX < 0, 'missile travels across to enemy side');
});

test('ship view supports look, movement, deck changes, and restores the camera', t => {
  const g = game(t); g.setup();
  const d = g.w.document;
  g.run('const savedCamera=camera.position.clone(); shipViewButton.click()');
  assert.equal(g.run('viewingShips'), true);
  g.frame();
  g.w.dispatchEvent(new g.w.KeyboardEvent('keydown', {key:'w'}));
  g.run('const zBefore=camera.position.z');
  g.frame();
  assert.ok(g.run('camera.position.z<zBefore'));
  g.w.dispatchEvent(new g.w.KeyboardEvent('keyup', {key:'w'}));
  const canvas=g.run('renderer.domElement');
  canvas.setPointerCapture=()=>{};
  const down=new g.w.MouseEvent('pointerdown',{bubbles:true,clientX:10,clientY:10});
  canvas.dispatchEvent(down);
  canvas.dispatchEvent(new g.w.MouseEvent('pointermove',{clientX:60,clientY:20}));
  canvas.dispatchEvent(new g.w.MouseEvent('pointerup'));
  g.frame();
  assert.notEqual(g.run('camera.quaternion.y'), 0);
  g.run("deckSelect.value='Destroyer'; deckSelect.onchange()");
  assert.equal(g.run('camera.position.y'), 1.7);
  g.w.dispatchEvent(new g.w.Event('blur'));
  g.w.dispatchEvent(new g.w.KeyboardEvent('keydown',{key:'Escape'}));
  assert.equal(g.run('viewingShips'), false);
  assert.equal(g.run('camera.position.equals(savedCamera)'), true);
  g.frame();
  assert.equal(g.run('battleScreen.style.display'), 'none');
  assert.equal(d.activeElement.textContent, 'Ship view');
});

test('impact particles distinguish water, sparks, smoke, and sinking debris', t => {
  const g=game(t);
  g.run("const splash=createImpact(new THREE.Vector3(),false,false); splash.update(.2)");
  assert.equal(g.run('splash.group.children.length'),39);
  assert.ok(g.run('splash.group.children.some(mesh=>mesh.material.color.getHex()===0xc2f3ff)'));
  g.run('splash.dispose(); const sparks=createImpact(new THREE.Vector3(),true,false); sparks.update(.3)');
  assert.ok(g.run('sparks.group.children.some(mesh=>mesh.material.color.getHex()===0x303539)'));
  assert.ok(g.run('sparks.group.children.some(mesh=>mesh.position.y>0)'));
  g.run('sparks.dispose(); const debris=createImpact(new THREE.Vector3(),true,true); debris.update(.5)');
  assert.ok(g.run("debris.group.children.some(mesh=>mesh.geometry.type==='BoxGeometry' && mesh.rotation.x!==0)"));
  g.run('debris.dispose()');
  assert.equal(g.run('scene.children.includes(debris.group)'),false);
});

test('damaged player hulls gain scorched sections without revealing enemy ships', t => {
  const g=game(t);g.setup();
  g.run("const ownHit=[...occupied.keys()][0];computerShots.add(ownHit);buildFleets()");
  assert.ok(g.run('fleetLayer.children.some(model=>model.children.some(mesh=>mesh.material===scorchedSteel))'));
  assert.equal(g.run('fleetLayer.children.filter(model=>model.userData.isEnemy).length'),0);
});

test('camera follows flight, sinking slides underwater, then camera and effects reset', async t => {
  const g=game(t);g.setup();
  g.run("const destroyerCells=[...enemy].filter(([,n])=>n==='Destroyer').map(([key])=>key); playerShots.add(destroyerCells[0]);const originalPosition=camera.position.clone();const originalQuaternion=camera.quaternion.clone();const sinkingFlight=battleShot(destroyerCells[1],enemy,playerShots,'enemy-')");
  g.frame();g.frame();
  assert.equal(g.run('camera.position.equals(originalPosition)'),false);
  for(let i=0;i<22;i++)g.frame();
  assert.ok(g.run("fleetLayer.children.find(model=>model.userData.isEnemy && model.userData.shipName==='Destroyer').position.y<0"));
  assert.ok(g.run("fleetLayer.children.find(model=>model.userData.isEnemy && model.userData.shipName==='Destroyer').position.y>-2.8"));
  const result=await g.animate('sinkingFlight');
  assert.equal(result,'sunk Destroyer');
  assert.equal(g.run('camera.position.equals(originalPosition)'),true);
  assert.equal(g.run('camera.quaternion.equals(originalQuaternion)'),true);
  assert.equal(g.run("fleetLayer.children.find(model=>model.userData.isEnemy && model.userData.shipName==='Destroyer').position.y"),-2.8);
});

test('crew jump away from a sinking ship, float with rings, and clean up', t => {
  const g=game(t);
  g.run("const evacuationModel=shipModel('Battleship');scene.add(evacuationModel);const evacuation=createEvacuation(evacuationModel)");
  assert.equal(g.run('evacuation.group.children.length'),12);
  g.run('evacuation.update(.3)');
  assert.ok(g.run('evacuation.group.children[0].position.y>.7'));
  g.run('evacuation.update(.8)');
  assert.ok(g.run('evacuation.group.children[0].position.x>.8'));
  assert.ok(g.run('evacuation.group.children[0].position.y<.1'));
  assert.equal(g.run('evacuation.group.children[1].visible'),true);
  g.run('evacuation.update(2)');
  assert.equal(g.run('evacuation.group.children[1].visible'),false);
  g.run('evacuation.dispose()');
  assert.equal(g.run('scene.children.includes(evacuation.group)'),false);
});

test('victory and defeat screens reveal surviving fleets and offer Play again', t => {
  const g=game(t);g.setup();
  for(const won of [true,false]){
    g.run('showGameEnd('+won+')');
    assert.equal(g.w.document.querySelector('#end-title').textContent,won?'Victory':'Defeat');
    assert.equal(g.run('battleScreen.style.display'),'block');
    assert.equal(g.run('fleetLayer.children.filter(model=>model.isGroup).length'),10);
    assert.equal(g.w.document.querySelectorAll('.end-panel').length,1);
    assert.equal(g.w.document.activeElement.id,'play-again');
    g.frame();
    assert.equal(g.run('endScreenActive'),true);
  }
  g.run('endScreenActive=false');
  g.frame();
});

test('rescued crew persist after a sinking and remain animated in Ship view', async t => {
  const g=game(t);g.setup();
  g.run("const rescueCells=[...enemy].filter(([,n])=>n==='Destroyer').map(([key])=>key);playerShots.add(rescueCells[0])");
  await g.animate("battleShot(rescueCells[1],enemy,playerShots,'enemy-')");
  assert.equal(g.run('rescuedCrews.size'),1);
  assert.equal(g.run("scene.children.includes(rescuedCrews.get('enemy:Destroyer').evacuation.group)"),true);
  g.run('shipViewButton.click()');
  g.frame();
  assert.equal(g.run("rescuedCrews.get('enemy:Destroyer').evacuation.group.children[0].visible"),true);
  assert.ok(g.run("rescuedCrews.get('enemy:Destroyer').evacuation.group.children[0].position.y<.1"));
  g.w.dispatchEvent(new g.w.KeyboardEvent('keydown',{key:'Escape'}));
  assert.equal(g.run('rescuedCrews.size'),1);
  assert.equal(g.w.document.querySelector('h2').nextElementSibling.id,'ship-view');
});

test('launch flash fades and smoke trail particles expire and clean up', t => {
  const g=game(t);
  g.run('const trail=createLaunchEffects(new THREE.Vector3());trail.update(.1,new THREE.Vector3(1,2,3))');
  assert.equal(g.run('trail.group.children[0].visible'),true);
  assert.ok(g.run('trail.group.children.slice(1).some(puff=>puff.visible)'));
  g.run('trail.update(.3,new THREE.Vector3(2,3,4))');
  assert.equal(g.run('trail.group.children[0].visible'),false);
  g.run('trail.update(2,null)');
  assert.ok(g.run('trail.group.children.every(mesh=>!mesh.visible)'));
  g.run('trail.dispose()');
  assert.equal(g.run('scene.children.includes(trail.group)'),false);
});

test('Ship view labels show player health without identifying hidden enemy ships', t => {
  const g=game(t);g.setup();
  g.run("createBattleRenderer();buildFleets();viewingShips=true;const inspected=fleetLayer.children.find(model=>model.userData.shipName==='Carrier');camera.position.copy(inspected.position).add(new THREE.Vector3(0,3,5));camera.lookAt(inspected.position);updateShipLabels()");
  assert.equal(g.w.document.querySelectorAll('.ship-label').length,5);
  assert.ok(g.w.document.querySelector('.ship-label').textContent.includes('Carrier'));
  assert.equal(g.run('shipLabelNodes.get("Carrier").hidden'),false);
  g.run('viewingShips=false;updateShipLabels()');
  assert.equal(g.run('shipLabels.style.display'),'none');
});

test('end screen presents accurate stats for both sides', t => {
  const g=game(t);g.setup();
  g.run("const hit=[...enemy.keys()][0];playerShots.add(hit);playerShots.add(coordinates.find(key=>!enemy.has(key)));computerShots.add([...occupied.keys()][0]);showGameEnd(true)");
  const rows=[...g.w.document.querySelectorAll('.battle-stats tbody tr')];
  assert.equal(rows.length,4);
  assert.deepEqual([...rows[0].querySelectorAll('td')].map(cell=>cell.textContent),['2','1']);
  assert.deepEqual([...rows[2].querySelectorAll('td')].map(cell=>cell.textContent),['50%','100%']);
  g.run('endScreenActive=false');
});

test('crew wear camouflage uniforms and helmets with orange and white striped rings',t=>{
  const g=game(t);
  g.run('const uniformedCrew=createCrewFigure()');
  assert.equal(g.run("uniformedCrew.getObjectByName('camo-uniform').material.map===camoTexture"),true);
  assert.equal(g.run("uniformedCrew.getObjectByName('helmet').children.length"),2);
  assert.equal(g.run("uniformedCrew.getObjectByName('life-ring').children.length"),5);
  assert.equal(g.run("uniformedCrew.getObjectByName('life-ring').children[0].material.color.getHex()"),0xff7900);
  assert.equal(g.run("uniformedCrew.getObjectByName('life-ring').children.slice(1).every(stripe=>stripe.material.color.getHex()===0xffffff)"),true);
  assert.equal(g.run('new Set(Array.from({length:1024},(_,i)=>Array.from(camoPixels.slice(i*4,i*4+3)).join())).size'),4);
});

test('Ship view shows health bars with ship names and no numeric health text',t=>{
  const g=game(t);g.setup();
  g.run("const hit=[...occupied].find(([,n])=>n==='Carrier')[0];computerShots.add(hit);shipViewButton.click();updateShipLabels()");
  const label=g.w.document.querySelector('.ship-label');
  assert.equal(label.textContent,'Carrier');
  assert.equal(label.querySelector('progress').max,5);
  assert.equal(label.querySelector('progress').value,4);
  assert.equal(label.querySelector('progress').getAttribute('aria-label'),'Carrier health');
});

test('world coordinates map to the enemy grid and reject player water and edges outside it',t=>{
  const g=game(t);
  assert.equal(g.run("enemyCoordinateAtWorld(new THREE.Vector3(-13.5,0,-7.5))"),'A1');
  assert.equal(g.run("enemyCoordinateAtWorld(new THREE.Vector3(-4.5,0,1.5))"),'J10');
  assert.equal(g.run("enemyCoordinateAtWorld(new THREE.Vector3(9,0,3))"),null);
  assert.equal(g.run("enemyCoordinateAtWorld(new THREE.Vector3(-4,0,0))"),null);
  assert.equal(g.run("enemyCoordinateAtWorld(new THREE.Vector3(-10,0,2))"),null);
});

test('Ship view requires confirmation and fires through the normal turn flow',async t=>{
  const g=game(t);g.setup();g.immediateShots();
  g.run("shipViewButton.click();selectShipViewTarget('a1')");
  assert.equal(g.run('shipViewTarget'),'A1');
  assert.equal(g.run('playerShots.size'),0);
  assert.equal(g.run('shipFireButton.disabled'),false);
  assert.equal(g.run('shipTargetMarker.visible'),true);
  await g.run('shipFireButton.onclick()');
  assert.equal(g.run('viewingShips'),true);
  assert.equal(g.run('shipTargetMarker.visible'),false);
  assert.equal(g.run('playerShots.size'),1);
  assert.equal(g.run('computerShots.size'),1);
  g.run("shipViewButton.click();selectShipViewTarget('A1')");
  assert.equal(g.run('shipFireButton.disabled'),true);
  assert.match(g.run('shipTargetStatus.textContent'),/already fired/);
});

test('Ship view raycasts clicks onto enemy water and camera drags never select a target',t=>{
  const g=game(t);g.setup();
  g.run("shipViewButton.click();renderer.domElement.getBoundingClientRect=()=>({left:0,top:0,width:1000,height:800});camera.position.set(0,10,10);camera.lookAt(point('D5',true));camera.updateMatrixWorld();pickShipViewTarget({clientX:500,clientY:400})");
  assert.equal(g.run('shipViewTarget'),'D5');
  g.run('selectShipViewTarget(null)');
  const canvas=g.run('renderer.domElement');
  canvas.setPointerCapture=()=>{};
  canvas.dispatchEvent(new g.w.MouseEvent('pointerdown',{clientX:500,clientY:400}));
  canvas.dispatchEvent(new g.w.MouseEvent('pointermove',{clientX:600,clientY:400}));
  canvas.dispatchEvent(new g.w.MouseEvent('pointerup',{clientX:600,clientY:400}));
  assert.equal(g.run('shipViewTarget'),null);
  g.run('camera.lookAt(point("D5",true));camera.updateMatrixWorld()');
  canvas.dispatchEvent(new g.w.MouseEvent('pointerdown',{clientX:500,clientY:400}));
  canvas.dispatchEvent(new g.w.MouseEvent('pointerup',{clientX:500,clientY:400}));
  assert.equal(g.run('shipViewTarget'),'D5');
});

test('typing coordinates does not move the camera and online firing waits for the turn',t=>{
  const g=game(t);g.setup();
  g.run("onlineMode=true;onlineSession={canFire:false};shipViewButton.click();const startPosition=camera.position.clone()");
  const input=g.w.document.querySelector('#ship-target-coordinate');
  input.value='D5';input.oninput();
  input.dispatchEvent(new g.w.KeyboardEvent('keydown',{key:'a',bubbles:true}));
  g.frame();
  assert.equal(g.run('camera.position.equals(startPosition)'),true);
  assert.equal(g.run('shipFireButton.disabled'),true);
  g.run('shipFireButton.onclick()');
  assert.equal(g.run('viewingShips'),true);
  assert.equal(g.run('playerShots.size'),0);
});

test('first-person launches use the selected ship and keep the camera and view active',async t=>{
  const g=game(t);g.setup();
  g.run("shipViewButton.click();deckSelect.value='Battleship';deckSelect.onchange()");
  g.frame();
  g.run("const firstPersonPosition=camera.position.clone();const firstPersonRotation=camera.quaternion.clone();const launchCells=[...occupied].filter(([,name])=>name==='Battleship').map(([key])=>point(key,false));const launchCenter=launchCells[0].clone().add(launchCells[launchCells.length-1]).multiplyScalar(.5);const outgoingFlight=battleShot('J10',enemy,playerShots,'enemy-')");
  g.frame();
  assert.equal(g.run('scene.children.at(-3).children[0].position.x'),g.run('launchCenter.x'));
  assert.equal(g.run('scene.children.at(-3).children[0].position.z'),g.run('launchCenter.z'));
  assert.equal(g.run('camera.position.equals(firstPersonPosition)'),true);
  await g.animate('outgoingFlight');
  assert.equal(g.run('viewingShips'),true);
  assert.equal(g.run('battleScreen.style.display'),'block');
  assert.equal(g.run('camera.position.equals(firstPersonPosition)'),true);
  assert.equal(g.run('camera.quaternion.equals(firstPersonRotation)'),true);
  const incoming=g.run('[...occupied.keys()][0]');
  await g.animate("battleShot('"+incoming+"',occupied,computerShots,'')");
  assert.equal(g.run('viewingShips'),true);
  assert.equal(g.run('camera.position.equals(firstPersonPosition)'),true);
  assert.equal(g.run('camera.quaternion.equals(firstPersonRotation)'),true);
  g.run('returnButton.onclick()');
  assert.equal(g.run('viewingShips'),false);
  assert.equal(g.run('battleScreen.style.display'),'none');
});

test('leaving first-person during a missile does not reopen the view or override the restored camera',async t=>{
  const g=game(t);g.setup();
  g.run('const boardCamera=camera.position.clone();shipViewButton.click();const activeFlight=battleShot("J10",enemy,playerShots,"enemy-")');
  g.frame();
  g.run('returnButton.onclick()');
  assert.equal(g.run('camera.position.equals(boardCamera)'),true);
  await g.animate('activeFlight');
  assert.equal(g.run('viewingShips'),false);
  assert.equal(g.run('battleScreen.style.display'),'none');
  assert.equal(g.run('camera.position.equals(boardCamera)'),true);
});

test('victory preserves first-person until the player explicitly exits',t=>{
  const g=game(t);g.setup();
  g.run('shipViewButton.click()');g.frame();
  g.run('const victoryCamera=camera.position.clone();showGameEnd(true)');
  assert.equal(g.run('viewingShips'),true);
  assert.equal(g.run('camera.position.equals(victoryCamera)'),true);
  assert.equal(g.run('viewControls.style.display'),'flex');
  g.frame();
  g.run('returnButton.onclick()');
  assert.equal(g.run('viewingShips'),false);
  assert.equal(g.run('battleScreen.style.display'),'block');
  assert.equal(g.run('viewControls.style.display'),'none');
  g.run('endScreenActive=false');g.frame();
});

test('3D grids fill only fired cells red for hits and green for misses on both fleets',t=>{
  const g=game(t);g.setup();
  g.run("const hit=[...enemy.keys()][0],miss=coordinates.find(key=>!enemy.has(key)),ownHit=[...occupied.keys()][0];playerShots.add(hit);playerShots.add(miss);computerShots.add(ownHit);updateShotTiles()");
  assert.equal(g.run('shotTiles.children.length'),3);
  assert.equal(g.run('shotTiles.children.filter(tile=>tile.userData.hit).every(tile=>tile.material.color.getHex()===0xd51d25)'),true);
  assert.equal(g.run('shotTiles.children.find(tile=>!tile.userData.hit).material.color.getHex()'),0x00ff00);
  g.run('const existingTile=shotTiles.children[0];updateShotTiles()');
  assert.equal(g.run('shotTiles.children[0]===existingTile'),true);
  g.run('playerShots.clear();computerShots.clear();updateShotTiles()');
  assert.equal(g.run('shotTiles.children.length'),0);
});

test('minimap hides unhit enemy ships and tracks damage, misses and the camera',t=>{
  const g=game(t);g.setup();
  g.run("shipViewButton.click(); playerShots.add('J10'); enemy.delete('J10'); computerShots.add([...occupied.keys()][0]); updateShipViewHUD()");
  const map=g.w.document.querySelector('#ship-minimap');
  assert.equal(map.hidden,false);
  assert.equal(map.querySelectorAll('rect').length,200);
  const cells=[...map.querySelectorAll('rect')];
  assert.equal(cells.slice(0,100).filter(c=>c.getAttribute('fill')==='#819399').length,0);
  assert.equal(cells.slice(100).filter(c=>c.getAttribute('fill')==='#819399').length,16);
  assert.equal(cells.filter(c=>c.getAttribute('fill')==='#d71927').length,1);
  assert.equal(cells.filter(c=>c.getAttribute('fill')==='#00aa00').length,1);
  const before=map.querySelector('.minimap-camera').getAttribute('transform');
  g.run('camera.position.x+=2; updateShipViewHUD()');
  assert.notEqual(map.querySelector('.minimap-camera').getAttribute('transform'),before);
  g.run('returnButton.click()');assert.equal(map.hidden,true);
});

test('Ship view displays own turn, opponent turn, flight and disconnected states',t=>{
  const g=game(t);g.setup();g.run('shipViewButton.click(); updateShipViewHUD()');
  const indicator=g.w.document.querySelector('#ship-turn-indicator');
  assert.match(indicator.textContent,/YOUR TURN/);
  g.run('onlineMode=true; onlineSession={connected:[true,true],canFire:false,turn:1}; updateShipViewHUD()');
  assert.match(indicator.textContent,/PLAYER 2’S TURN/);assert.equal(indicator.dataset.state,'waiting');
  g.run('onlineSession.canFire=true; updateShipViewHUD()');assert.equal(indicator.dataset.state,'ready');
  g.run('onlineShotRequested=true; updateShipViewHUD()');assert.match(indicator.textContent,/SHOT IN FLIGHT/);
  g.run('onlineSession.connected[1]=false; updateShipViewHUD()');assert.match(indicator.textContent,/PAUSED/);
});

test('bird’s-eye and window controls preserve the deck camera and targeting',t=>{
  const g=game(t);g.setup();g.run('shipViewButton.click()');g.frame();
  g.run('const deckCamera=camera.position.clone(); birdEyeButton.click()');g.frame();
  assert.equal(g.run('birdEyeView'),true);assert.equal(g.run('camera.position.y'),34);
  g.run("selectShipViewTarget('A1'); minimizeViewButton.click()");
  assert.equal(g.run("battleScreen.classList.contains('ship-view-compact')"),true);
  assert.equal(g.run('shipViewTarget'),'A1');assert.equal(g.run('viewingShips'),true);
  g.run('maximizeViewButton.click(); birdEyeButton.click()');
  assert.equal(g.run("battleScreen.classList.contains('ship-view-compact')"),false);
  assert.equal(g.run('camera.position.equals(deckCamera)'),true);
  g.run('minimizeViewButton.click(); returnButton.click()');
  assert.equal(g.run('viewingShips'),false);
  assert.equal(g.run("battleScreen.classList.contains('ship-view-compact')"),false);
});
