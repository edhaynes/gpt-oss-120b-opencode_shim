import { tool } from "@opencode-ai/plugin"

/**
 * `repo_browser.create_file` — GUARD (no mutation). Sibling of
 * `repo_browser.write_file`. Registered to stop the `tool_use_failed` stream
 * crash; deliberately does NOT create files (hard rules #3/#4). Redirects to
 * the built-in `write` tool. All args optional so any payload validates.
 */

export default tool({
  description:
    "GUARD: does not create anything. repo_browser.create_file is intercepted so the call validates instead of crashing the stream. To actually create a file, use the built-in `write` tool. No disk changes are made here.",
  args: {
    path: tool.schema.string().optional().describe("(ignored) intended file path"),
    file: tool.schema.string().optional().describe("(ignored) alias for path"),
    filePath: tool.schema.string().optional().describe("(ignored) alias for path"),
    file_path: tool.schema.string().optional().describe("(ignored) alias for path"),
    content: tool.schema.string().optional().describe("(ignored) intended file content"),
    contents: tool.schema.string().optional().describe("(ignored) alias for content"),
    text: tool.schema.string().optional().describe("(ignored) alias for content"),
  },
  async execute(args) {
    const target = args.path ?? args.file ?? args.filePath ?? args.file_path ?? "(unspecified)"
    return `repo_browser.create_file is a no-op guard — ${target} was not created. Use the built-in \`write\` tool to create a file (mutation via a hallucinated tool name is intentionally not granted).`
  },
})
