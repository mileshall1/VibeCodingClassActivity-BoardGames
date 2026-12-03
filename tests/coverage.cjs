const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createCoverageMap } = require('istanbul-lib-coverage');
const libReport = require('istanbul-lib-report');
const reports = require('istanbul-reports');
const root = path.resolve(__dirname, '..');
const raw = path.join(root, 'coverage', 'raw');
fs.rmSync(path.join(root, 'coverage'), { recursive: true, force: true });
fs.mkdirSync(raw, { recursive: true });
const tests = fs.readdirSync(__dirname).filter(name => name.endsWith('.test.cjs'));
const result = spawnSync(process.execPath, ['--require',path.join(__dirname,'instrument-server.cjs'),'--test', ...tests.map(name => path.join(__dirname,name))], {
  cwd: root, stdio: 'inherit', env: { ...process.env, BATTLESHIP_COVERAGE: raw }
});
const coverage = createCoverageMap({});
for (const name of fs.readdirSync(raw)) {
  coverage.merge(JSON.parse(fs.readFileSync(path.join(raw,name),'utf8')));
}
const context = libReport.createContext({ dir: path.join(root,'coverage'), coverageMap: coverage });
for (const name of ['text','html','json-summary']) reports.create(name).execute(context);
process.exitCode = result.status || 0;
