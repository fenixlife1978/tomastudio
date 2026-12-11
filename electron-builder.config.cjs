const pkg = require('./package.json');
const hostTarget = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
const target = process.env.TOMASTUDIO_BUILD_TARGET || hostTarget;

if (target !== hostTarget) {
  throw new Error(`Build target "${target}" must run on a native ${target} runner (current platform: ${process.platform}).`);
}

const config = { ...pkg.build };
for (const key of ['win', 'mac', 'linux']) {
  if (key !== target) delete config[key];
}

module.exports = config;
