import { tool } from "@opencode-ai/plugin"
import { $ } from "bun"

export default tool({
  description: "List directory contents.",
  args: {
    path: tool.schema.string().optional().describe("Path to list (defaults to current directory)"),
    flags: tool.schema.string().optional().describe("Optional flags like '-la', '-lh', '-t'"),
  },
  async execute(args) {
    const path = args.path ?? "."
    // Split flags into separate argv entries and pass via the Bun `$`
    // template-tag so model-supplied input can't inject shell metacharacters
    // (no `sh -c` with a concatenated string). Each token lands as one argv.
    const flags = (args.flags ?? "").split(/\s+/).filter(Boolean)
    const result = await $`ls ${flags} ${path}`.nothrow().quiet()
    const stdout = result.stdout.toString().trimEnd()
    const stderr = result.stderr.toString().trim()
    if (result.exitCode !== 0) {
      return stderr || `ls exited ${result.exitCode} with no stderr (path: ${path})`
    }
    return stdout
  },
})
