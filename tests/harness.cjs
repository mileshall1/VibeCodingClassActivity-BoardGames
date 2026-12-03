const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../three.min.js');
const root = path.resolve(__dirname, '..');

// Keep real Three.js geometry and scene logic. Substitute only GPU rendering.
class TestRenderer {
  constructor() {
    this.domElement = activeDocument.createElement('canvas');
    this.shadowMap = {};
  }
  setPixelRatio() {}
  setSize() {}
  render() {}
}
let activeDocument;
let coverageRun = 0;
function game(t,options={}) {
  const html = fs.readFileSync(path.join(root, 'battleship.html'), 'utf8');
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true,url:options.url||'http://localhost:8000/battleship.html' });
  const w = dom.window;
  t.after(() => {
    if (process.env.BATTLESHIP_COVERAGE) {
      fs.writeFileSync(path.join(process.env.BATTLESHIP_COVERAGE, process.pid+'-'+coverageRun+++'.json'), JSON.stringify(w.__coverage__));
    }
    w.dispatchEvent(new w.Event('pagehide'));
    w.close();
  });
  activeDocument = w.document;
  const drawing = new Proxy({}, {
    get(object, key) { return object[key] || (() => {}); },
    set(object, key, value) { object[key] = value; return true; }
  });
  w.HTMLCanvasElement.prototype.getContext = () => drawing;
  w.THREE = { ...THREE, WebGLRenderer: TestRenderer };
  let now = 0;
  const frames = [];
  w.requestAnimationFrame = callback => { frames.push(callback); return frames.length; };
  Object.defineProperty(w.performance, 'now', { value: () => now });
  const context = dom.getInternalVMContext();
  const run = source => vm.runInContext(source, context);
  for (const file of ['experience.js','game.js', 'battle-scene.js','online.js']) {
    let source = fs.readFileSync(path.join(root, file), 'utf8');
    if (process.env.BATTLESHIP_COVERAGE) {
      const { createInstrumenter } = require('istanbul-lib-instrument');
      source = createInstrumenter().instrumentSync(source,path.join(root,file));
    }
    vm.runInContext(source, context, {
      filename: path.join(root, file)
    });
  }
  return {
    w, run,
    click: selector => w.document.querySelector(selector).click(),
    setup() { w.document.querySelector('#random-place').click(); },
    immediateShots() {
      run('battleShot = async (key,board,shots,prefix) => shoot(key,board,shots,prefix)');
    },
    frame() {
      now += 100;
      const pending = frames.splice(0);
      for (const callback of pending) callback(now);
    },
    async animate(source) {
      let done = false, result, failure;
      Promise.resolve(run(source)).then(value => { done = true; result = value; }, error => {
        failure = error; done = true;
      });
      for (let i = 0; i < 100 && !done; i++) {
        this.frame();
        await new Promise(resolve => setImmediate(resolve));
      }
      if (failure) throw failure;
      if (!done) throw new Error('Animation did not finish within 100 frames');
      return result;
    }
  };
}
module.exports = { game };
