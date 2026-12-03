const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
test('public deployment bundle includes the game and excludes server code and secrets',()=>{
  const root=path.resolve(__dirname,'..');
  execFileSync(process.execPath,[path.join(root,'scripts/build-static.cjs')]);
  const files=fs.readdirSync(path.join(root,'public'));
  assert.deepEqual(files.sort(),[
    'army-thin.woff2','battle-scene.js','battleship.html','experience.js',
    'game.js','index.html','online.js','three.min.js'
  ].sort());
  const html=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
  for(const [,source] of html.matchAll(/<script src="([^"]+)"/g)){
    assert.ok(fs.existsSync(path.join(root,'public',source)));
  }
});
