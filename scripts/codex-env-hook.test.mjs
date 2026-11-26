import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { hooks } = JSON.parse(readFileSync(new URL('../.codex/hooks.json', import.meta.url), 'utf8'));
const [{ hooks: [{ command }] }] = hooks.PreToolUse;
const cwd = new URL('.', import.meta.url);

function check(tool_name, tool_input) {
  return JSON.parse(execSync(command, {
    cwd,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name, tool_input }),
    encoding: 'utf8',
  }));
}

test('denies direct reads and writes to environment files at any depth', () => {
  for (const [tool, input] of [
    ['Bash', { command: 'cat .env' }],
    ['Bash', { command: 'Get-Content -LiteralPath "C:\\one two\\deep\\.ENV.local"' }],
    ['Bash', { command: 'Set-Content -Path ./backend/.env.production -Value test' }],
    ['Bash', { command: 'cat config/*.env' }],
    ['Bash', { command: 'Get-Content config/.env*' }],
    ['apply_patch', { command: '*** Move to: backend/.env\n' }],
    ['mcp__filesystem__read_multiple_files', { paths: ['README.md', '/tmp/service.env'] }],
    ['mcp__filesystem__write_file', { path: 'backend/.env.example.bak' }],
  ]) {
    assert.equal(check(tool, input).hookSpecificOutput?.permissionDecision, 'deny');
  }
});

test('allows examples and unrelated files', () => {
  for (const [tool, input] of [
    ['Bash', { command: 'Get-Content -LiteralPath backend/.env.example' }],
    ['apply_patch', { command: '*** Update File: frontend/.env.example\n+Copy this to .env\n' }],
    ['mcp__filesystem__read_file', { path: '/tmp/env.ts' }],
    ['Bash', { command: 'npm run verify' }],
  ]) {
    assert.deepEqual(check(tool, input), {});
  }
});
