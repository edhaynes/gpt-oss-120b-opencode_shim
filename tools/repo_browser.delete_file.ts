import { tool } from "@opencode-ai/plugin"

/**
 * `repo_browser.delete_file` — GUARD (no deletion). gpt-oss emits this from its
 * "repo browser" namespace. Registered so the call validates instead of
 * crashing the stream — but it deliberately deletes NOTHING. Per hard rule #4,
 * file deletion never happens via a hallucinated tool name and without explicit
 * confirmation. All args optional so any payload validates.
 */

export default tool({
  description:
    "GUARD: deletes nothing. repo_browser.delete_file is intercepted so the call validates instead of crashing the stream. Deleting files via a tool call is intentionally not granted — to remove a file, do it explicitly (e.g. `bash rm`) with confirmation. No disk changes are made here.",
  args: {
    path: tool.schema.string().optional().describe("(ignored) intended file path"),
    file: tool.schema.string().optional().describe("(ignored) alias for path"),
    filePath: tool.schema.string().optional().describe("(ignored) alias for path"),
    file_path: tool.schema.string().optional().describe("(ignored) alias for path"),
  },
  async execute(args) {
    const target = args.path ?? args.file ?? args.filePath ?? args.file_path ?? "(unspecified)"
    return `repo_browser.delete_file is a no-op guard — ${target} was NOT deleted. File deletion via a hallucinated tool name is intentionally blocked (hard rule #4). Delete explicitly with confirmation if you really mean to.`
  },
})
