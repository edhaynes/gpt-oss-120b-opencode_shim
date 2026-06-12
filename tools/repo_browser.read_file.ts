import { tool } from "@opencode-ai/plugin"
import { promises as fs } from "node:fs"

/**
 * `repo_browser.read_file` — read a file's contents. Documented schema-sharing
 * alias of `repo_browser.open_file` (arXiv:2604.00362 lists `read_file` as an
 * alias of `open_file {path, line_start?, line_end?}`). gpt-oss emits this name
 * from its internal namespace; registering it avoids the `tool_use_failed`
 * stream crash. Output mirrors the `read`/`open_file` cat -n format.
 */

const MAX_BYTES = 5 * 1024 * 1024 // 5 MB hard cap
const DEFAULT_WINDOW = 200
const MAX_LINE_LEN = 2000

export default tool({
  description:
    "Read a file and return its contents with line numbers (cat -n format). Alias of repo_browser.open_file. Accepts the path under `path`/`filePath`/`file`/`filename`/`file_path`; an optional line range under `line_start`+`line_end` / `start_line`+`end_line` / `offset`+`limit`. With no range, returns the first 200 lines.",
  args: {
    path: tool.schema.string().optional().describe("Path to the file (absolute or relative)"),
    filePath: tool.schema.string().optional().describe("Alias for `path`"),
    file: tool.schema.string().optional().describe("Alias for `path`"),
    filename: tool.schema.string().optional().describe("Alias for `path`"),
    file_path: tool.schema.string().optional().describe("Alias for `path`"),
    line_start: tool.schema.number().optional().describe("1-indexed first line to include"),
    line_end: tool.schema.number().optional().describe("1-indexed last line to include (inclusive)"),
    start_line: tool.schema.number().optional().describe("Alias for `line_start`"),
    end_line: tool.schema.number().optional().describe("Alias for `line_end`"),
    offset: tool.schema.number().optional().describe("Alias for `line_start`"),
    limit: tool.schema.number().optional().describe("Max lines to return (used when no end line is given)"),
  },
  async execute(args) {
    const target = args.path ?? args.filePath ?? args.file ?? args.filename ?? args.file_path
    if (!target) return "repo_browser.read_file: no file path provided (pass `path`)."

    let stat
    try {
      stat = await fs.stat(target)
    } catch (err) {
      const e = err as NodeJS.ErrnoException
      if (e.code === "ENOENT") return `No such file: ${target}`
      if (e.code === "EACCES") return `Permission denied: ${target}`
      return `read_file failed for ${target}: ${e.message ?? String(err)}`
    }
    if (stat.isDirectory()) return `Is a directory (use repo_browser.ls): ${target}`
    if (stat.size > MAX_BYTES) return `File too large (${stat.size} bytes > ${MAX_BYTES} cap): ${target}`

    const buf = await fs.readFile(target)
    if (buf.includes(0)) return `Binary file (not shown): ${target}`

    const all = buf.toString("utf8").split("\n")
    const totalLines = all.length
    const start = Math.max(1, args.line_start ?? args.start_line ?? args.offset ?? 1)
    const explicitEnd = args.line_end ?? args.end_line
    const end = explicitEnd != null
      ? Math.min(totalLines, Math.max(start, explicitEnd))
      : Math.min(totalLines, start + (args.limit ?? DEFAULT_WINDOW) - 1)

    if (start > totalLines) return `Start line ${start} is past end of file (${totalLines} lines): ${target}`

    const width = String(end).length
    const out: string[] = []
    for (let i = start; i <= end; i++) {
      let text = all[i - 1] ?? ""
      if (text.length > MAX_LINE_LEN) text = `${text.slice(0, MAX_LINE_LEN)}… [line truncated]`
      out.push(`${String(i).padStart(width)}\t${text}`)
    }
    const footer = end < totalLines ? `\n\n[showing lines ${start}-${end} of ${totalLines}; pass line_start/line_end to read more]` : ""
    return out.join("\n") + footer
  },
})
