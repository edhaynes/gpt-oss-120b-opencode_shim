import { tool } from "@opencode-ai/plugin"
import { promises as fs } from "node:fs"
import * as nodePath from "node:path"

/**
 * `repo_browser.change_dir` — GUARD (stateless). gpt-oss emits this expecting
 * to change a persistent working directory. OpenCode tool calls are stateless:
 * each runs in its own context, so there is no cwd to carry between calls.
 * Registering it stops the `tool_use_failed` stream crash; instead of changing
 * state it validates the target exists and tells the model to pass explicit
 * paths. Read-only. All args optional so any payload validates.
 */

export default tool({
  description:
    "GUARD: does not change directory. Tool calls are stateless — there is no persistent cwd to change. This validates that the target path exists and returns the current cwd; pass an explicit `path` to the other repo_browser.* tools instead of relying on a cwd change.",
  args: {
    path: tool.schema.string().optional().describe("Directory the model intended to switch to (validated, not persisted)"),
    dir: tool.schema.string().optional().describe("Alias for `path`"),
    directory: tool.schema.string().optional().describe("Alias for `path`"),
    cwd: tool.schema.string().optional().describe("Alias for `path`"),
  },
  async execute(args) {
    const here = process.cwd()
    const target = args.path ?? args.dir ?? args.directory ?? args.cwd
    if (!target) {
      return `repo_browser.change_dir is a no-op (tool calls are stateless). Current working directory: ${here}. Pass explicit paths to other repo_browser.* tools.`
    }
    const resolved = nodePath.resolve(here, target)
    let ok = false
    try {
      ok = (await fs.stat(resolved)).isDirectory()
    } catch {
      ok = false
    }
    const verdict = ok ? `exists` : `does NOT exist (or is not a directory)`
    return `repo_browser.change_dir is a no-op (tool calls are stateless — cwd is not persisted between calls). Current cwd stays: ${here}. Requested target ${resolved} ${verdict}. Pass it explicitly as \`path\` to repo_browser.ls / read_file / grep instead.`
  },
})
