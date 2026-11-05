import { execSync } from 'child_process';
import { writeFileSync } from 'fs';

// Get build metadata
const platform = process.platform;
const arch = process.arch;
const buildDate = new Date().toISOString();

let buildInfo = {
  platform,
  arch,
  buildDate,
  gitCommit: {
    subject: 'unknown',
    hash: 'unknown',
    shortHash: 'unknown',
    time: new Date().toISOString(),
  },
};

// Get git commit info
try {
  const commitOutput = execSync('git log -1 --format=%s%n%H%n%h%n%cI', { encoding: 'utf-8' }).trim().split('\n');
  buildInfo.gitCommit = {
    subject: commitOutput[0] || 'unknown',
    hash: commitOutput[1] || 'unknown',
    shortHash: commitOutput[2] || 'unknown',
    time: commitOutput[3] || new Date().toISOString(),
  };
} catch (err) {
  console.warn('Could not read git info:', err.message);
}

// Write as TypeScript constant that can be imported
const tsContent = `// Auto-generated file - do not edit
export const BUILD_INFO = ${JSON.stringify(buildInfo, null, 2)} as const;
`;

writeFileSync('src/app/constants/build-info.const.ts', tsContent);

console.log('Build info generated:', buildInfo);
