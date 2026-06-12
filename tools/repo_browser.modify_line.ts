import { tool } from "@opencode-ai/plugin"

/**
 * `repo_browser.modify_line` — GUARD (no mutation). gpt-oss emits this from its
 * "repo browser" namespace to edit a single line in place. Registered so the
 * call validates instead of crashing the stream; deliberately edits NOTHING
 * (hard rules #3/#4). Redirects to the built-in `edit` tool. All args optional
 * so any payload validates.
 */

export default tool({
  description:
    "GUARD: modifies nothing. repo_browser.modify_line is intercepted so the call validates instead of crashing the stream. To edit a file, use the built-in `edit` tool. No disk changes are made here.",
  args: {
    path: tool.schema.string().optional().describe("(ignored) intended file path"),
    file: tool.schema.string().optional().describe("(ignored) alias for path"),
    filePath: tool.schema.string().optional().describe("(ignored) alias for path"),
    file_path: tool.schema.string().optional().describe("(ignored) alias for path"),
    line: tool.schema.number().optional().describe("(ignored) line number"),
    line_number: tool.schema.number().optional().describe("(ignored) alias for line"),
    content: tool.schema.string().optional().describe("(ignored) replacement content"),
    new_content: tool.schema.string().optional().describe("(ignored) alias for content"),
    text: tool.schema.string().optional().describe("(ignored) alias for content"),
  },
  async execute(args) {
    const target = args.path ?? args.file ?? args.filePath ?? args.file_path ?? "(unspecified)"
    const line = args.line ?? args.line_number
    const where = line != null ? `${target}:${line}` : target
    return `repo_browser.modify_line is a no-op guard — ${where} was not modified. Use the built-in \`edit\` tool to change a file (mutation via a hallucinated tool name is intentionally not granted).`
  },
})
