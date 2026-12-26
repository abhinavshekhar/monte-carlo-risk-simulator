// Loads the browser scripts (which attach to `window`) into a Node sandbox.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadScripts(...files) {
  const window = { devicePixelRatio: 1 };
  const document = { documentElement: {} };
  const getComputedStyle = () => ({ getPropertyValue: () => '#000' });
  const context = vm.createContext({ window, document, getComputedStyle, console });
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8'), context, { filename: file });
  }
  return window;
}

module.exports = { loadScripts };
