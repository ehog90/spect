const os = require('os');
const crypto = require('crypto');
const replace = require('replace');
const git = require('git-last-commit');

const build = [os.platform(), os.arch(), os.release(), os.hostname(), new Date()].join(', ');
console.log(build);

const generateHash = (str) => crypto.createHash('sha256').update(str, 'utf-8').digest('hex');

const stamp = (regex, replacement) => {
   replace({
      regex,
      replacement,
      paths: ['./dist'],
      recursive: true,
      silent: true,
   });
};

stamp('_--_-__BUILD__-_--_', build);
stamp('_--_-__BUILD_HASH__-_--_', generateHash(build));

git.getLastCommit((err, commit) => {
   if (err) {
      console.error('Failed to read last commit info:', err.message);
      return;
   }

   stamp('_--_-__LAST_COMMIT_SUBJECT__-_--_', commit.subject);
   stamp('_--_-__LAST_COMMIT_HASH__-_--_', `${commit.hash} / ${commit.shortHash}`);
   stamp('_--_-__LAST_COMMIT_TIME__-_--_', new Date(Number(commit.committedOn) * 1000));
});
