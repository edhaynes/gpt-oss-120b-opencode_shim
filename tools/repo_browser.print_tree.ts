import { tool } from "@opencode-ai/plugin"
import { $ } from "bun"

/**
 * `repo_browser.print_tree` — companion to `repo_browser.search`,
 * `repo_browser.find`, and `repo_browser.open_file`. Prints a directory
 * tree so the model can orient itself in an unfamiliar repo.
 *
 * gpt-oss emits this from the same internal "repo browser" namespace. The
 * prior implementation was a hand-rolled `node:fs` recursion that did NOT
 * follow the template (no `tool()`, no `Bun.$`). This version shells out
 * to `find` via the Bun `$` template-tag — every interpolation lands as a
 * separate argv entry, so a model-supplied `path` can't inject shell
 * metacharacters.
 */

export default tool({
  description:
    "Print a directory tree under `path` (default cwd) up to `max_depth` levels deep. Returns paths relative to the search root, one per line, directories marked with a trailing '/'. Use this to orient in an unfamiliar repository before searching or opening files.",
  args: {
    path: tool.schema.string().optional().describe("Directory to print (default: current working directory)"),
    max_depth: tool.schema.number().optional().describe("Maximum recursion depth (default 4, cap 12)"),
    max_lines: tool.schema.number().optional().describe("Maximum entries to emit before truncation (default 2000, cap 20000)"),
  },
  async execute(args) {
    const root = args.path ?? "."
    const depth = Math.max(1, Math.min(args.max_depth ?? 4, 12))
    const maxLines = Math.max(1, Math.min(args.max_lines ?? 2000, 20000))

    // `find -print` with a depth limit. Directories get a trailing '/' via
    // -printf where available (GNU); BSD/macOS find lacks -printf, so we
    // append the slash client-side from the type marker instead.
    // Portable approach: ask find to print a type marker + path, then format.
    const result = await $`find ${root} -maxdepth ${String(depth)} -mindepth 1`
      .nothrow()
      .quiet()

    if (result.exitCode !== 0) {
      const stderr = result.stderr.toString().trim()
      return stderr || `find exited ${result.exitCode} (path: ${root})`
    }

    const paths = result.stdout
      .toString()
      .split("\n")
      .filter((p) => p.length > 0)
      .sort((a, b) => a.localeCompare(b))

    // Mark directories with a trailing slash. A path is a directory if any
    // other path has it as a prefix segment; cheaper and portable: stat via
    // a second find restricted to directories.
    const dirResult = await $`find ${root} -maxdepth ${String(depth)} -mindepth 1 -type d`
      .nothrow()
      .quiet()
    const dirs = new Set(
      dirResult.exitCode === 0
        ? dirResult.stdout.toString().split("\n").filter((p) => p.length > 0)
        : [],
    )

    const lines = paths.map((p) => (dirs.has(p) ? `${p}/` : p))

    if (lines.length <= maxLines) {
      return lines.join("\n") || `(empty: no entries under ${root})`
    }
    return [
      ...lines.slice(0, maxLines),
      "",
      `[…truncated to ${maxLines} of ${lines.length} entries; lower \`max_depth\` or pass a deeper \`path\`]`,
    ].join("\n")
  },
})
