const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'public');
const assets = [
  'battleship.html', 'game.js', 'battle-scene.js', 'experience.js',
  'online.js', 'three.min.js', 'army-thin.woff2'
];
fs.rmSync(destination, { recursive: true, force: true });
fs.mkdirSync(destination, { recursive: true });
for (const file of assets) fs.copyFileSync(path.join(root, file), path.join(destination, file));
fs.copyFileSync(path.join(root, 'battleship.html'), path.join(destination, 'index.html'));
console.log('Built public game assets.');
