import { spawn } from "node:child_process";
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";

import { InvalidRecipeDraftError, type CodexGeneration, type RecipeGenerationInput, type RecipeGenerator } from "../../domain/planning/RecipeGenerator.js";
import { RECIPE_PROMPT_VERSION, recipePrompt } from "./codexRecipePrompt.js";
import { recipeDraftJsonSchema, recipeDraftSchema } from "./codexRecipeSchema.js";

interface LlmClientOptions {
  binaryPath: string;
  codexHome: string;
  modelId: string;
  reasoningEffort?: string | undefined;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_RESPONSE_BYTES = 128 * 1024;
const MAX_VERSION_BYTES = 512;
const MAX_DIAGNOSTIC_CHARS = 32 * 1024;
const OS_ENV_KEYS = new Set(["PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "HOME"]);
const DISABLED_FEATURES = [
  "shell_tool", "shell_snapshot", "hooks", "plugins", "apps",
  "multi_agent", "multi_agent_v2", "view_image", "image_generation",
  "browser_use", "browser_use_external", "computer_use", "daemon_auto_start",
  "skill_mcp_dependency_install",
];

export class LlmClient implements RecipeGenerator {
  constructor(private readonly options: LlmClientOptions) {}

  get modelId(): string { return this.options.modelId; }
  readonly promptVersion = RECIPE_PROMPT_VERSION;

  async generate(input: RecipeGenerationInput, requestDeadline = Infinity): Promise<CodexGeneration> {
    const { binaryPath, modelId, codexHome, reasoningEffort = "low", timeoutMs = DEFAULT_TIMEOUT_MS } = this.options;
    const deadline = Math.min(requestDeadline, performance.now() + Math.min(timeoutMs, DEFAULT_TIMEOUT_MS));
    if (!isAbsolute(binaryPath) || !isAbsolute(codexHome)) {
      throw new Error("Codex CLI and its dedicated home require absolute paths.");
    }
    if (!/^[a-z0-9][a-z0-9_.:-]*$/i.test(modelId)) {
      throw new Error("An explicit Codex model ID is required.");
    }
    if (!["low", "medium", "high"].includes(reasoningEffort)) {
      throw new Error("Codex reasoning effort must be low, medium or high.");
    }
    const isolatedHome = await realpath(codexHome).catch(() => {
      throw new Error("The dedicated Codex home is unavailable.");
    });
    const defaultHome = join(homedir(), ".codex");
    if (relative(await realpath(defaultHome).catch(() => defaultHome), isolatedHome) === "") {
      throw new Error("Cooksi requires a dedicated Codex home separate from ~/.codex.");
    }
    const homeEntries = await readdir(isolatedHome).catch(() => {
      throw new Error("The dedicated Codex home is unavailable.");
    });
    if (homeEntries.some((name) => /^agents(?:\.override)?\.md$/i.test(name))) {
      throw new Error("The dedicated Codex home must be free of user instructions.");
    }
    await checkSystemConfig();

    const env = Object.fromEntries(
      Object.entries(process.env).filter(([key]) => OS_ENV_KEYS.has(key.toUpperCase())),
    );
    env.CODEX_HOME = isolatedHome;

    const workspace = await mkdtemp(join(tmpdir(), "cooksi-codex-"));
    try {
      const cwd = join(workspace, "work");
      const schemaPath = join(workspace, "schema.json");
      const replyPath = join(workspace, "reply.json");
      await mkdir(cwd);
      await writeFile(schemaPath, JSON.stringify(recipeDraftJsonSchema(input.count)), { mode: 0o600 });
      const versionOutput = await runCli(binaryPath, ["--version"], cwd, env, deadline);
      const cliVersion = /^codex-cli (\d+\.\d+\.\d+(?:[-+][\w.+-]+)?)$/.exec(versionOutput.trim())?.[1];
      if (!cliVersion) throw new Error("The Codex CLI reported an unrecognized version.");

      await runCli(binaryPath, [
        "exec", "--sandbox", "read-only", "--ephemeral", "--skip-git-repo-check",
        "--ignore-user-config", "--ignore-rules", "--strict-config",
        "-c", 'approval_policy="never"',
        "-c", 'web_search="disabled"',
        "-c", 'forced_login_method="chatgpt"',
        "-c", 'cli_auth_credentials_store="file"',
        "-c", `model_reasoning_effort="${reasoningEffort}"`,
        "-c", 'model_provider="openai"',
        "-c", 'history.persistence="none"',
        "-c", "project_doc_max_bytes=0",
        "-c", "project_root_markers=[]",
        "-c", "notify=[]",
        "-c", "mcp_servers={}",
        ...DISABLED_FEATURES.flatMap((feature) => ["--disable", feature]),
        "-m", modelId, "--output-schema", schemaPath, "--output-last-message", replyPath, "-",
      ], cwd, env, deadline, recipePrompt(input));

      try {
        if ((await stat(replyPath)).size > MAX_RESPONSE_BYTES) throw new Error();
        const draft: unknown = JSON.parse(await readFile(replyPath, "utf8"));
        const { recipes } = recipeDraftSchema.parse(draft);
        if (recipes.length !== input.count) throw new InvalidRecipeDraftError();
        return {
          recipes,
          provenance: { cliVersion, modelId, promptVersion: RECIPE_PROMPT_VERSION },
        };
      } catch {
        throw new InvalidRecipeDraftError();
      }
    } finally {
      await rm(workspace, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
    }
  }
}

async function checkSystemConfig(): Promise<void> {
  // Managed requirements can pin feature values above CLI flags.
  const systemDirs = process.platform === "win32"
    ? [process.env.ProgramData, "C:\\ProgramData"].filter((path): path is string => !!path && isAbsolute(path))
      .map((path) => join(path, "OpenAI", "Codex"))
    : ["/etc/codex"];
  const paths = systemDirs.flatMap((dir) => [
    join(dir, "config.toml"), join(dir, "requirements.toml"), join(dir, "managed_config.toml"),
  ]);
  if (process.platform === "darwin") paths.push("/Library/Managed Preferences/com.openai.codex.plist");
  for (const path of paths) {
    const metadata = await lstat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw new Error("The Codex CLI system configuration could not be checked.");
    });
    if (metadata) throw new Error("Cooksi requires a host without system or managed Codex configuration.");
  }
}

function cliFailure(code: number | null, diagnostic: string): Error {
  if (/error loading (?:config\.toml|rules)|unknown feature|unexpected argument|invalid schema/i.test(diagnostic)) {
    return new Error("The Codex CLI rejected its configuration or output schema.");
  }
  if (/not logged in|unauthorized|authentication required|requires chatgpt login/i.test(diagnostic)) {
    return new Error("The Codex CLI requires ChatGPT sign-in in the dedicated home.");
  }
  if (/usage limit|quota exceeded|rate limit|too many requests/i.test(diagnostic)) {
    return new Error("The Codex CLI reported a quota or rate limit.");
  }
  return new Error(`The Codex CLI failed (exit ${code ?? "signal"}).`);
}

function runCli(
  binary: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  deadline: number,
  prompt?: string,
): Promise<string> {
  const remaining = deadline - performance.now();
  if (remaining <= 0) return Promise.reject(new Error("The Codex CLI timed out."));

  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      cwd, env, shell: false, windowsHide: true,
      stdio: [prompt === undefined ? "ignore" : "pipe", prompt === undefined ? "pipe" : "ignore", "pipe"],
    });
    let version = "";
    let diagnostic = "";
    let failure: Error | undefined;
    const timer = setTimeout(() => {
      failure = new Error("The Codex CLI timed out.");
      child.kill("SIGKILL");
    }, remaining);
    child.once("error", () => {
      failure ??= new Error("The Codex CLI could not be started.");
    });
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      version += chunk;
      if (Buffer.byteLength(version) > MAX_VERSION_BYTES) {
        failure = new Error("The Codex CLI reported an unrecognized version.");
        version = "";
        child.kill("SIGKILL");
      }
    });
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      diagnostic += chunk.slice(0, MAX_DIAGNOSTIC_CHARS - diagnostic.length);
    });
    child.stdin?.on("error", () => {
      failure ??= new Error("The Codex CLI closed its input before accepting the prompt.");
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (failure) reject(failure);
      else if (code !== 0) reject(cliFailure(code, diagnostic));
      else resolve(version);
    });
    child.stdin?.end(prompt);
  });
}
