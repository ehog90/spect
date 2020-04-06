const os = require('os');
const replace = require('replace');

const build = [os.platform(), os.arch(), os.release(), os.hostname(), new Date()].join(', ');

console.log(build);

replace({
   regex: '_--_-__BUILD__-_--_',
   replacement: build,
   paths: ['./dist'],
   recursive: true,
   silent: true
});
