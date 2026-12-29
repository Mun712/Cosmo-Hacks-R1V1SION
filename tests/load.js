// Loads the same script files as the browser, in the same order.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const name of ['random', 'maths', 'questions', 'recorder', 'marking', 'paper', 'route', 'ghost', 'settings', 'live', 'replay', 'study', 'progress', 'topics']) {
  const file = path.join(__dirname, '..', 'js', `${name}.js`);
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
}
