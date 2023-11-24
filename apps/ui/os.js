const os = require('os');
const replace = require('replace');
const git = require('git-last-commit');

const build = [os.platform(), os.arch(), os.release(), os.hostname(), new Date()].join(', ');
console.log(build);

replace({
   regex: '_--_-__BUILD__-_--_',
   replacement: build,
   paths: ['./dist'],
   recursive: true,
   silent: true
});

git.getLastCommit(function(err, commit) {
   replace({
      regex: '_--_-__LAST_COMMIT_SUBJECT__-_--_',
      replacement: commit.subject,
      paths: ['./dist'],
      recursive: true,
      silent: true
   });
   replace({
      regex: '_--_-__LAST_COMMIT_HASH__-_--_',
      replacement: commit.hash + ' / ' + commit.shortHash,
      paths: ['./dist'],
      recursive: true,
      silent: true
   });
   replace({
      regex: '_--_-__LAST_COMMIT_TIME__-_--_',
      replacement: new Date(Number(commit.committedOn) * 1000),
      paths: ['./dist'],
      recursive: true,
      silent: true
   });
});
