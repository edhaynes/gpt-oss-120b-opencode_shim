import { tool } from "@opencode-ai/plugin"

/**
 * `repo_browser.glob` — companion to `repo_browser.search` (content search),
 * `repo_browser.find` (filename search), `repo_browser.print_tree`, and
 * `repo_browser.open_file`. Glob-pattern file matching.
 *
 * gpt-oss hallucinated this name in an OpenCode session (2026-06-02) from the
 * same internal "repo browser" namespace; when it isn't registered,
 * LiteLLM-strict rejects the stream as an unavailable-tool call. Registering a
 * real tool with the exact dotted name is the durable "meet the model where it
 * is" fix.
 *
 * Backed by `Bun.Glob` rather than a shelled-out CLI: the matching happens in
 * Bun's native globber, so there is no shell to inject into even when the model
 * hands us a pattern full of metacharacters.
 */

export default tool({
  description:
    "List repository files matching a glob pattern (e.g. '**/*.ts', 'src/**/test_*.py'). Returns matching paths relative to `path`, one per line. Complements `repo_browser.find` (name/substring search) and `repo_browser.search` (content search). Use this when you want every file matching a shell-style glob.",
  args: {
    pattern: tool.schema.string().describe("Glob pattern, e.g. '**/*.ts' or 'src/**/*.test.*'."),
    path: tool.schema.string().optional().describe("Directory to scan within (default: current working directory)"),
    cwd: tool.schema.string().optional().describe("Alias for `path` (some callers emit `cwd`). `path` wins if both are set."),
    limit: tool.schema.number().optional().describe("Max paths to return (default 1000, cap 10000)"),
  },
  async execute(args) {
    const root = args.path ?? args.cwd ?? "."
    const limit = Math.max(1, Math.min(args.limit ?? 1000, 10000))

    let files: string[]
    try {
      files = await Array.fromAsync(new Bun.Glob(args.pattern).scan({ cwd: root }))
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return `glob failed for pattern ${args.pattern} in ${root}: ${msg}`
    }

    if (files.length === 0) {
      return `No files match glob: ${args.pattern}`
    }

    files.sort((a, b) => a.localeCompare(b))

    if (files.length <= limit) {
      return files.join("\n")
    }
    return [
      ...files.slice(0, limit),
      "",
      `[…truncated to ${limit} of ${files.length} matches; tighten the pattern, scope with \`path\`, or raise \`limit\` (cap 10000)]`,
    ].join("\n")
  },
})
