const test = require('node:test');
const assert = require('node:assert/strict');
const { game } = require('./harness.cjs');

test('initial UI has 100 cells, five full-health cards, and no enemy targets', t => {
  const g = game(t), d = g.w.document;
  assert.equal(d.querySelectorAll('#grid button').length, 100);
  assert.equal(d.querySelectorAll('#bank button').length, 5);
  assert.equal(d.querySelector('#target').children.length, 0);
  assert.equal(d.querySelector('#rotate').disabled, true);
  for (const bar of d.querySelectorAll('progress')) assert.equal(bar.value, bar.max);
});

test('reference placements reject overflow and overlap but permit touching', t => {
  const g = game(t);
  assert.equal(g.run("JSON.stringify(placement(0,1,2,false).cells)"), '["A1","A2"]');
  g.run("selectShip('Destroyer'); verticalShips.delete('Destroyer'); place(0,1)");
  assert.match(g.run('placement(0,9,5,false).error'), /outside/);
  assert.match(g.run('placement(0,2,3,true).error'), /A2/);
  assert.equal(g.run("JSON.stringify(placement(1,2,3,true).cells)"), '["B2","C2","D2"]');
  assert.match(g.w.document.querySelector('#Destroyer').className, /deployed/);
});

test('click selects, second click rotates, and R rotates with modifier guards', t => {
  const g = game(t);
  g.click('#Destroyer');
  assert.equal(g.run('selected'), 'Destroyer');
  g.click('#Destroyer');
  assert.equal(g.run("verticalShips.has('Destroyer')"), false);
  g.w.document.dispatchEvent(new g.w.KeyboardEvent('keydown', { key: 'r' }));
  assert.equal(g.run("verticalShips.has('Destroyer')"), true);
  g.w.document.dispatchEvent(new g.w.KeyboardEvent('keydown', { key: 'r', ctrlKey: true }));
  assert.equal(g.run("verticalShips.has('Destroyer')"), true);
  g.run('selectShip(null); rotateSelected(); place(0,1)');
  assert.equal(g.run('occupied.size'), 0);
});

test('preview marks full valid footprint and rejects overlap and off-board drops', t => {
  const g = game(t), d = g.w.document;
  g.run("selectShip('Destroyer'); verticalShips.delete('Destroyer'); showPreview(0,1)");
  assert.equal(d.querySelectorAll('.preview-valid').length, 2);
  g.run("showPreview(0,10)");
  assert.equal(d.querySelectorAll('.preview-invalid').length, 1);
  g.run("place(0,10)");
  assert.equal(g.run('occupied.size'), 0);
  g.run("place(0,1); selectShip('Cruiser'); showPreview(0,2)");
  assert.equal(d.querySelectorAll('.preview-invalid').length, 3);
  g.run("place(0,2)");
  assert.equal(g.run('occupied.size'), 2);
  g.run('clearPreview(); selectShip(null); showPreview(1,1)');
  assert.equal(d.querySelectorAll('.preview-valid,.preview-invalid').length, 0);
});

test('drag-and-drop places a selected ship and clears its preview', t => {
  const g = game(t), d = g.w.document;
  const data = new Map();
  const dataTransfer = { setData: (k,v) => data.set(k,v), getData: k => data.get(k) };
  d.querySelector('#Destroyer').ondragstart({ dataTransfer });
  let prevented = false;
  d.querySelector('#A1').ondragover({ preventDefault() { prevented = true; } });
  assert.ok(prevented);
  d.querySelector('#A1').ondrop({ preventDefault() {}, dataTransfer });
  assert.equal(g.run('occupied.size'), 2);
  d.querySelector('#Destroyer').ondragend();
  assert.equal(d.querySelectorAll('.preview-valid').length, 0);
});

test('random placement replaces a partial fleet and creates two legal fleets', t => {
  const g = game(t);
  g.run("selectShip('Destroyer'); place(0,1)");
  g.setup();
  for (const board of ['occupied', 'enemy']) {
    assert.equal(g.run(board + '.size'), 17);
    for (const [name, size] of Object.entries({Carrier:5,Battleship:4,Cruiser:3,Submarine:3,Destroyer:2})) {
      const cells = JSON.parse(g.run("JSON.stringify([..."+board+"].filter(([,n])=>n==='"+name+"').map(([k])=>k))"));
      assert.equal(cells.length, size);
      const rs = cells.map(k => k.charCodeAt(0) - 65), cs = cells.map(k => +k.slice(1));
      assert.ok(rs.every(r => r >= 0 && r < 10) && cs.every(c => c >= 1 && c <= 10));
      assert.ok(new Set(rs).size === 1 || new Set(cs).size === 1);
      const axis = new Set(rs).size === 1 ? cs : rs;
      assert.equal(Math.max(...axis) - Math.min(...axis), size - 1);
    }
  }
  assert.equal(g.w.document.querySelector('#setup').hidden, true);
  assert.equal(g.w.document.querySelector('#opponent').hidden, false);
  assert.equal(g.w.document.querySelectorAll('#target button').length, 100);
});

test('reference firing sequence gives miss, hit, illegal repeat, sunk Destroyer', async t => {
  const g = game(t);
  g.setup(); g.immediateShots();
  g.run("enemy.clear(); enemy.set('A1','Destroyer'); enemy.set('A2','Destroyer'); enemy.set('J10','Carrier'); occupied.clear()");
  await g.run("turn('B5')");
  assert.match(g.w.document.querySelector('#history li').textContent, /B5 · miss/);
  await g.run("turn('A1')");
  assert.ok(g.w.document.querySelector('#enemy-A1').classList.contains('hit'));
  const count = g.w.document.querySelectorAll('#history li').length;
  const replies = g.run('computerShots.size');
  await g.run("turn('A1')");
  assert.match(g.w.document.querySelector('#message').textContent, /Already fired/);
  assert.equal(g.w.document.querySelectorAll('#history li').length, count);
  assert.equal(g.run('computerShots.size'), replies);
  await g.run("turn('A2')");
  assert.match(g.w.document.querySelector('#message').textContent, /sunk Destroyer/);
});

test('17 hits win and block all further shots without a computer reply', async t => {
  const g = game(t); g.setup(); g.immediateShots();
  g.run('for(const key of enemy.keys()) playerShots.add(key); const last=[...enemy.keys()].pop(); playerShots.delete(last)');
  await g.run('turn(last)');
  assert.match(g.w.document.querySelector('#message').textContent, /You win/);
  assert.equal(g.run('computerShots.size'), 0);
  assert.equal(g.run('playerShots.size'), 17);
  const count = g.w.document.querySelectorAll('#history li').length;
  await g.run("turn('J10')");
  assert.equal(g.w.document.querySelectorAll('#history li').length, count);
});

test('computer can win, updates health, and stops the game', async t => {
  const g = game(t); g.setup(); g.immediateShots();
  g.run("const lastOwn=[...occupied.keys()].pop(); for(const key of coordinates) computerShots.add(key); computerShots.delete(lastOwn); const miss=coordinates.find(k=>!enemy.has(k))");
  await g.run('turn(miss)');
  assert.equal(g.run('finished'), true);
  assert.match(g.w.document.querySelector('#message').textContent, /Computer wins/);
  assert.equal(g.run("document.getElementById(occupied.get(lastOwn)).querySelector('progress').value"), 0);
});

test('Level 1 selects an unfired cell even if every other cell was fired', async t => {
  const g = game(t); g.setup(); g.immediateShots();
  g.run("occupied.clear(); for(const key of coordinates) if(key!=='J10') computerShots.add(key); const miss=coordinates.find(k=>!enemy.has(k))");
  await g.run('turn(miss)');
  assert.ok(g.run("computerShots.has('J10')"));
  assert.equal(g.run('computerShots.size'), 100);
});

test('Level 2 follows an edge hit using only unfired orthogonal neighbors', async t => {
  const g = game(t); g.setup(); g.immediateShots();
  g.run("document.querySelector('#level').value='2'; occupied.clear(); occupied.set('A1','Destroyer'); occupied.set('A2','Destroyer'); occupied.set('J10','Carrier'); targets.add('A1'); const misses=coordinates.filter(k=>!enemy.has(k))");
  await g.run('turn(misses[0])');
  assert.equal(g.run('JSON.stringify([...targets].sort())'), '["A2","B1"]');
  await g.run('turn(misses[1])');
  assert.equal(g.run('computerShots.size'), 2);
  assert.ok(g.run("computerShots.has('A2') || computerShots.has('B1')"));
  assert.ok(!g.run("[...targets].some(k=>computerShots.has(k))"));
});

test('turn lock prevents double shots while animation is running', async t => {
  const g = game(t); g.setup();
  g.run('let release; battleShot=()=>new Promise(resolve=>release=resolve); const pending=turn(coordinates[0])');
  await g.run('turn(coordinates[1])');
  assert.equal(g.run('resolvingTurn'), true);
  g.run("finished=true; release('miss')");
  await g.run('pending');
  assert.equal(g.run('resolvingTurn'), false);
});

test('animation errors release the turn lock', async t => {
  const g = game(t); g.setup();
  g.run("battleShot=async()=>{throw Error('animation failed')}");
  await assert.rejects(g.run("turn('A1')"), /animation failed/);
  assert.equal(g.run('resolvingTurn'), false);
});

test('coordinates appear over a target and clear on exit, blur, scroll, and firing', async t => {
  const g = game(t); g.setup();
  const d = g.w.document, target = d.querySelector('#target'), cell = d.querySelector('#enemy-D5');
  function hover() { target.onpointermove({ target: cell, clientX: 10, clientY: 10, pointerType: 'mouse' }); }
  hover();
  assert.equal(d.querySelector('.aim-coordinate').textContent, 'D5');
  assert.ok(target.classList.contains('aiming'));
  for (const event of ['blur', 'scroll']) {
    hover(); g.w.dispatchEvent(new g.w.Event(event));
    assert.equal(d.querySelector('.aim-coordinate').textContent, '');
  }
  hover(); target.onpointerleave();
  assert.equal(d.querySelector('.aim-coordinate').textContent, '');
  hover(); target.onpointerout({ relatedTarget: null });
  assert.ok(!target.classList.contains('aiming'));
  target.onpointermove({ target: cell, pointerType: 'touch' });
  assert.ok(!target.classList.contains('aiming'));
  hover(); d.body.dispatchEvent(new g.w.MouseEvent('pointermove', { bubbles: true }));
  assert.equal(d.querySelector('.aim-coordinate').textContent, '');
  g.immediateShots(); await g.run("turn('D5')");
  assert.equal(d.querySelector('.aim-coordinate').textContent, '');
});

test('reloading the page starts with clean boards, history, and full health', t => {
  const g = game(t); g.setup();
  g.run("shoot('A1',enemy,playerShots,'enemy-')");
  const fresh = game(t);
  assert.equal(fresh.run('occupied.size + playerShots.size + computerShots.size'), 0);
  assert.equal(fresh.w.document.querySelectorAll('#history li').length, 0);
  assert.ok(fresh.w.document.querySelector('#history').hidden);
});

test('Undo returns the latest placed ship to the bank and can remove every ship', t => {
  const g=game(t), d=g.w.document;
  g.click('#Destroyer');
  g.click('#A1');
  g.click('#Cruiser');
  g.click('#A3');
  assert.equal(g.run('occupied.size'),5);
  g.click('#undo-place');
  assert.equal(g.run('occupied.size'),2);
  assert.equal(d.querySelector('#Cruiser').disabled,false);
  assert.equal(d.querySelector('#Cruiser').draggable,true);
  assert.equal(d.querySelector('#A3').children.length,0);
  assert.equal(g.run('selected'),'Cruiser');
  g.click('#undo-place');
  assert.equal(g.run('occupied.size'),0);
  assert.equal(d.querySelector('#undo-place').disabled,true);
  g.run('undoButton.onclick()');
  assert.equal(g.run('occupied.size'),0);
});

test('Undo works after random placement and lets the fleet be completed again', t => {
  const g=game(t),d=g.w.document;
  g.setup();
  assert.equal(g.run('placementHistory.length'),5);
  g.click('#undo-place');
  assert.equal(g.run('occupied.size'),15);
  assert.equal(g.run('enemy.size'),0);
  assert.equal(d.querySelector('#setup').hidden,false);
  assert.equal(d.querySelector('#opponent').hidden,true);
  assert.equal(d.querySelector('#target').children.length,0);
  assert.equal(g.run('shipViewButton.disabled'),true);
  g.run("const candidates=[];for(let r=0;r<10;r++)for(let c=1;c<=10;c++)if(!placement(r,c,2,verticalShips.has('Destroyer')).error)candidates.push([r,c]);place(...candidates[0])");
  assert.equal(g.run('occupied.size'),17);
  assert.equal(g.run('enemy.size'),17);
  assert.equal(d.querySelectorAll('#target button').length,100);
});

test('Undo is unavailable once firing begins and cannot change battle state', async t => {
  const g=game(t);g.setup();g.immediateShots();
  await g.run("turn('A1')");
  const count=g.run('occupied.size');
  assert.equal(g.w.document.querySelector('#undo-place').disabled,true);
  g.run('undoButton.onclick()');
  assert.equal(g.run('occupied.size'),count);
});

test('health flashes only on damage, marks sunk ships, and clears on restore', t => {
  const g=game(t),d=g.w.document,card=d.querySelector('#Destroyer'),bar=card.querySelector('progress');
  g.run("updateHealth('Destroyer',2)");
  assert.equal(bar.classList.contains('damage-flash'),false);
  g.run("updateHealth('Destroyer',1)");
  assert.equal(bar.value,1);
  assert.ok(bar.classList.contains('damage-flash'));
  bar.onanimationend();
  assert.equal(bar.classList.contains('damage-flash'),false);
  g.run("updateHealth('Destroyer',0); updateHealth('Destroyer',0)");
  assert.equal(card.querySelectorAll('.sunk-marker').length,1);
  assert.equal(card.querySelector('.sunk-marker').textContent,'SUNK');
  g.run("updateHealth('Destroyer',2)");
  assert.equal(card.querySelector('.sunk-marker'),null);
});

test('battle stats handle zero shots, hit accuracy, and completed ships', t => {
  const g=game(t);g.setup();
  assert.equal(g.run('JSON.stringify(battleStats(enemy,playerShots))'),'{"shots":0,"hits":0,"accuracy":0,"sunk":0}');
  g.run("enemy.clear();enemy.set('A1','Destroyer');enemy.set('A2','Destroyer');playerShots.add('A1');playerShots.add('B5')");
  assert.equal(g.run('JSON.stringify(battleStats(enemy,playerShots))'),'{"shots":2,"hits":1,"accuracy":50,"sunk":0}');
  g.run("playerShots.add('A2')");
  assert.equal(g.run('JSON.stringify(battleStats(enemy,playerShots))'),'{"shots":3,"hits":2,"accuracy":67,"sunk":1}');
});
