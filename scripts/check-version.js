// Usage: node scripts/check-version.js <latest tag, or empty before the first release>
// Prints the version to release, or fails if it is not newer than the latest tag.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function parse(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`"${version}" is not in the format 1.2.3`);
  return match.slice(1).map(Number);
}

export function checkVersion({ packageVersion, lockVersion, latestTag }) {
  if (packageVersion !== lockVersion) {
    throw new Error(`package.json has ${packageVersion}, but package-lock.json has ${lockVersion}`);
  }
  const next = parse(packageVersion);
  if (latestTag) {
    const latest = parse(latestTag.replace(/^v/, ''));
    const changed = next.findIndex((part, i) => part !== latest[i]);
    if (changed === -1 || next[changed] < latest[changed]) {
      throw new Error(`${packageVersion} is not newer than ${latestTag}`);
    }
  }
  return packageVersion;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const readVersion = (file) => JSON.parse(readFileSync(new URL(`../src/${file}`, import.meta.url))).version;
  try {
    console.log(checkVersion({
      packageVersion: readVersion('package.json'),
      lockVersion: readVersion('package-lock.json'),
      latestTag: process.argv[2],
    }));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
