import { tool } from "@opencode-ai/plugin"

/**
 * `repo_browser.pwd` — print the current working directory. gpt-oss emits this
 * from its internal "repo browser" namespace, usually paired with `change_dir`
 * (see `repo_browser.change_dir.ts`, a guard — OpenCode tool calls are
 * stateless, so cwd cannot be changed between calls). Registering `pwd` avoids
 * the `tool_use_failed` stream crash. Read-only.
 */

export default tool({
  description:
    "Print the absolute path of the current working directory. Read-only. Note: OpenCode tool calls are stateless — there is no persistent cwd to change between calls; pass explicit paths to the other repo_browser.* tools.",
  args: {},
  async execute() {
    return process.cwd()
  },
})
