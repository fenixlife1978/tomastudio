const { spawnSync } = require('node:child_process');

const target = process.env.TOMASTUDIO_BUILD_TARGET;
const targetArgs = target ? ({
  win: ['--win'],
  mac: ['--mac'],
  linux: ['--linux'],
})[target] : [];

if (target && !targetArgs) {
  console.error(`Unsupported TOMASTUDIO_BUILD_TARGET: ${target}`);
  process.exit(2);
}

const npmExec = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(
  npmExec,
  ['electron-builder', '--publish', 'never', ...targetArgs],
  { stdio: 'inherit', shell: process.platform === 'win32', env: process.env }
);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
