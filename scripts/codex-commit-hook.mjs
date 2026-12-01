import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function dirtyFiles(root) {
  const status = git(root, '--no-optional-locks', 'status', '--porcelain=v2', '-z',
    '--no-renames', '--untracked-files=all');
  const files = new Map();
  for (const entry of status.split('\0').filter(Boolean)) {
    const fields = entry.split(' ');
    const pathIndex = { '1': 8, u: 10, '?': 1 }[fields[0]];
    if (pathIndex === undefined) throw new Error('Unexpected Git status entry');
    const path = fields.slice(pathIndex).join(' ');
    const stat = lstatSync(join(root, path), { bigint: true, throwIfNoEntry: false });
    // Also detect edits to files that were already dirty, without reading their contents.
    files.set(path, JSON.stringify([entry, String(stat?.mtimeNs), String(stat?.ctimeNs), String(stat?.size)]));
  }
  return files;
}

function readBaseline(path) {
  try {
    return new Map(JSON.parse(readFileSync(path, 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return new Map();
  }
}

function checkCommit(event) {
  const root = git(event.cwd, 'rev-parse', '--show-toplevel').trimEnd();
  const key = createHash('sha256').update(JSON.stringify([root, event.session_id, event.turn_id])).digest('hex');
  const path = join(tmpdir(), `cooksi-codex-commit-${key}.json`);
  const current = dirtyFiles(root);

  if (event.hook_event_name === 'UserPromptSubmit') {
    try {
      writeFileSync(path, JSON.stringify([...current]), { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    return {};
  }

  const baseline = readBaseline(path);
  if (![...current].some(([file, state]) => baseline.get(file) !== state)) {
    rmSync(path, { force: true });
    return {};
  }

  const branch = spawnSync('git', ['symbolic-ref', '--quiet', '--short', 'HEAD'], {
    cwd: root, encoding: 'utf8',
  });
  if (branch.error || ![0, 1].includes(branch.status)) throw new Error('Cannot determine Git branch');
  const protectedBranch = branch.status === 1 || /^(main|master)$/i.test(branch.stdout.trimEnd());
  const branchInstruction = protectedBranch
    ? 'HEAD is detached or on main/master. Create a feature branch before committing.'
    : 'Use the current branch and recheck that it is neither main nor master immediately before committing.';
  return {
    decision: 'block',
    reason: `Git has uncommitted changes since this turn began. ${branchInstruction} ` +
      'Review the diff, run the required checks, and commit only your changes before finishing. ' +
      'Preserve pre-existing and concurrent edits. Do not push.',
  };
}

try {
  const event = JSON.parse(readFileSync(0, 'utf8'));
  console.log(JSON.stringify(checkCommit(event)));
} catch {
  console.log(JSON.stringify({ decision: 'block', reason: 'The Codex commit hook could not inspect Git. Check the repository and rerun the hook.' }));
}
