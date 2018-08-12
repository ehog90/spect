const fs = require('fs');

const excluded = [
  {path: "./src/app/components/media", oneLevelUp: true},
  {path: "./src/app/components/search", oneLevelUp: false},
  {path: "./src/app/components/files", oneLevelUp: false},
];


async function readDirectory(path, level, excludeRules) {
  const entries = await readDirAsync(path);
  const entriesLstat = await Promise.all(entries
    .map(entry => ({path: `${path}/${entry}`, lstat: null}))
    .map(async (entry) => {
      entry.lstat = await lstatAsync(entry.path);
      return entry;
    })
  );
  const folders = entriesLstat.filter(e => {
    return e.lstat.isDirectory() && !excluded.find(x => x.path === e.path)}
    a);
  const tsFiles = entriesLstat.filter(e => !e.lstat.isDirectory() && e.path.endsWith('.ts') && !e.path.endsWith('.spec.ts'));
  const childEntries = await  Promise.all(
    folders.map(async (folder) => {
      return await readDirectory(folder.path, level + 1)
    })
  );
  for (let childEntry of childEntries) {
    const excludedEntry = excluded.find(x => x.path === childEntry.path);
    const oneLevelUp = excludedEntry ? excludedEntry.oneLevelUp : false;
    if (childEntry.tsFiles.length <= 1 || oneLevelUp) {
      tsFiles.push(...childEntry.tsFiles);
    }
  }
  console.log(' .. ' + path );
  if (tsFiles.length > 1) {
    tsFiles.forEach(tsFile => console.log(`export * from "${tsFile.path}"`));
  }
  console.log(' .. ');
  return {folders, tsFiles};
}


readDirectory("./src", 1, excluded);


async function readDirAsync(path) {
  return new Promise((resolve, reject) => {
    fs.readdir(path, (error, result) => {
      if (error) {
        reject(error);
      } else {
        resolve(result)
      }
    })
  })
}

async function lstatAsync(path) {
  return new Promise((resolve, reject) => {
    fs.lstat(path, (error, result) => {
      if (error) {
        reject(error);
      } else {
        resolve(result)
      }
    })
  })
}
