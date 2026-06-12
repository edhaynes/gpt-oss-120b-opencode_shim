import { tool } from "@opencode-ai/plugin"

/**
 * `repo_browser.write_file` — GUARD (no mutation). gpt-oss emits this from its
 * "repo browser" namespace. Registering it stops the `tool_use_failed` stream
 * crash, but it deliberately does NOT write to disk: per the shared coding
 * rules (hard rules #3/#4), file mutation via a hallucinated tool name is not
 * granted. The model is redirected to OpenCode's built-in `write` tool.
 * All args optional so any payload the model sends validates.
 */

export default tool({
  description:
    "GUARD: does not write anything. repo_browser.write_file is intercepted so the call validates instead of crashing the stream. To actually write a file, use the built-in `write` tool. No disk changes are made here.",
  args: {
    path: tool.schema.string().optional().describe("(ignored) intended file path"),
    file: tool.schema.string().optional().describe("(ignored) alias for path"),
    filePath: tool.schema.string().optional().describe("(ignored) alias for path"),
    file_path: tool.schema.string().optional().describe("(ignored) alias for path"),
    content: tool.schema.string().optional().describe("(ignored) intended file content"),
    contents: tool.schema.string().optional().describe("(ignored) alias for content"),
    text: tool.schema.string().optional().describe("(ignored) alias for content"),
    data: tool.schema.string().optional().describe("(ignored) alias for content"),
  },
  async execute(args) {
    const target = args.path ?? args.file ?? args.filePath ?? args.file_path ?? "(unspecified)"
    return `repo_browser.write_file is a no-op guard — nothing was written to ${target}. Use the built-in \`write\` tool to create or overwrite a file (mutation via a hallucinated tool name is intentionally not granted).`
  },
})
