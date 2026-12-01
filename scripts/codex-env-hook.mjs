import { readFileSync } from 'node:fs';

const denied = {
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: 'Access to environment files is blocked. Use .env.example for configuration examples.',
  },
};

function targetsEnvFile(input) {
  if (typeof input === 'string') {
    // Check path components across shell commands and structured tool arguments.
    return input.split(/[\s/\\'"`=:;|&<>()[\]{},]+/u).some((part) => {
      const name = part.toLowerCase().replace(/\.+$/u, '');
      return name !== '.env.example' && (name.endsWith('.env') || /^\.env[.*?]/u.test(name));
    });
  }

  return input !== null && typeof input === 'object' && Object.values(input).some(targetsEnvFile);
}

try {
  const { tool_name, tool_input } = JSON.parse(readFileSync(0, 'utf8'));
  let blocked = tool_input === undefined;
  if (tool_name === 'apply_patch') {
    const paths = [...tool_input.command.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gmu)];
    blocked = paths.some(([, file]) => targetsEnvFile(file));
  } else {
    blocked ||= targetsEnvFile(tool_input);
  }
  console.log(JSON.stringify(blocked ? denied : {}));
} catch {
  console.log(JSON.stringify(denied));
}
