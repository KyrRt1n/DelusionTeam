import assert from 'node:assert/strict';
import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { hooks } = JSON.parse(readFileSync(new URL('../.codex/hooks.json', import.meta.url), 'utf8'));

test('requires a commit for turn edits, preserves existing changes, and protects main', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'cooksi codex hook '));
  const git = (...args) => execFileSync('git', args, { cwd, stdio: 'pipe' });
  const write = (file, content) => writeFileSync(join(cwd, file), content);
  const event = (name, turn_id = 'first') => JSON.parse(execSync(hooks[name][0].hooks[0].command, {
    cwd: join(cwd, 'scripts'),
    input: JSON.stringify({ cwd: join(cwd, 'scripts'), session_id: cwd, turn_id, hook_event_name: name }),
    encoding: 'utf8',
  }));

  try {
    git('init', '--initial-branch=main');
    git('config', 'user.name', 'Hook Test');
    git('config', 'user.email', 'hook-test@example.invalid');
    mkdirSync(join(cwd, 'scripts'));
    copyFileSync(new URL('./codex-commit-hook.mjs', import.meta.url), join(cwd, 'scripts', 'codex-commit-hook.mjs'));
    write('.gitignore', 'ignored.txt\n');
    git('add', '.gitignore', 'scripts/codex-commit-hook.mjs');
    git('commit', '-m', 'chore: initialize test fixture');

    write('existing edit.txt', 'user edit');
    event('UserPromptSubmit');
    write('ignored.txt', 'local only');
    assert.deepEqual(event('Stop'), {});

    event('UserPromptSubmit', 'second');
    write('agent edit.txt', 'agent edit');
    event('UserPromptSubmit', 'second');
    assert.match(event('Stop', 'second').reason, /Create a feature branch/);
    git('checkout', '-b', 'feature/hook-test');
    assert.equal(event('Stop', 'second').decision, 'block');
    git('add', 'agent edit.txt');
    assert.equal(event('Stop', 'second').decision, 'block');
    git('commit', '-m', 'chore: save agent change');
    assert.deepEqual(event('Stop', 'second'), {});
    assert.match(git('status', '--porcelain').toString(), /\?\? "existing edit\.txt"/);

    event('UserPromptSubmit', 'third');
    write('existing edit.txt', 'extra agent edit');
    assert.equal(event('Stop', 'third').decision, 'block');
    git('add', 'existing edit.txt');
    git('commit', '-m', 'chore: save fixture update');
    assert.deepEqual(event('Stop', 'third'), {});
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
