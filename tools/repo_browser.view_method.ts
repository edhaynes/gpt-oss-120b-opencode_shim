import { tool } from "@opencode-ai/plugin"
import { promises as fs } from "node:fs"
import { $ } from "bun"

/**
 * `repo_browser.view_method` — locate a function/method definition and show a
 * window of its body. gpt-oss emits this from its "repo browser" namespace;
 * registering it avoids the `tool_use_failed` stream crash.
 *
 * HEURISTIC, not a language server: ripgreps for common definition shapes
 * (`def`/`function`/`func`/`fn name`, `name(...)` openers, arrow assignments),
 * then prints a fixed line window (no scope parsing). No OpenAI spec; see
 * `repo_browser.ls.ts` for provenance.
 */

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

const WINDOW = 40
const MAX_HITS = 5

export default tool({
  description:
    "View a method/function: locate its definition and show the following lines (default 40) so you can read its body. Heuristic (ripgrep + fixed window, not a language server). Name under `method_name`/`name`/`symbol`/`query`; optionally narrow by `class_name`/`path`.",
  args: {
    method_name: tool.schema.string().optional().describe("Method/function name to view"),
    name: tool.schema.string().optional().describe("Alias for `method_name`"),
    symbol: tool.schema.string().optional().describe("Alias for `method_name`"),
    query: tool.schema.string().optional().describe("Alias for `method_name`"),
    class_name: tool.schema.string().optional().describe("Optional class name to narrow the search file set (substring filter on path/content is not applied; informational + future use)"),
    path: tool.schema.string().optional().describe("Directory to search within (default: cwd)"),
    window: tool.schema.number().optional().describe("Lines to show after the definition (default 40, cap 400)"),
  },
  async execute(args) {
    const raw = args.method_name ?? args.name ?? args.symbol ?? args.query
    if (!raw) return "repo_browser.view_method: no method name provided (pass `method_name`)."
    const name = escapeRegex(raw)
    const path = args.path ?? "."
    const window = Math.max(1, Math.min(args.window ?? WINDOW, 400))

    const patterns = [
      `\\b(def|function|func|fn|sub|method)\\s+${name}\\b`,
      `\\b${name}\\s*\\([^)]*\\)\\s*[:{]`,
      `\\b${name}\\s*[:=]\\s*(async\\s*)?(function\\b|\\([^)]*\\)\\s*=>)`,
    ]
    const flags: string[] = ["-n", "--no-heading", "--color=never", "-S"]
    for (const p of patterns) flags.push("-e", p)

    const result = await $`rg ${flags} -- ${path}`.nothrow().quiet()

    if (result.exitCode === 1) return `No method/function definition found for: ${raw}`
    if (result.exitCode !== 0) {
      const stderr = result.stderr.toString().trim()
      return stderr || `rg exited ${result.exitCode}`
    }

    const hits = result.stdout.toString().split("\n").filter((l) => l.length > 0).slice(0, MAX_HITS)
    const blocks: string[] = []
    for (const hit of hits) {
      const m = hit.match(/^(.*?):(\d+):/)
      if (!m) continue
      const [, file, lineStr] = m
      const startLine = parseInt(lineStr, 10)
      let lines: string[]
      try {
        lines = (await fs.readFile(file, "utf8")).split("\n")
      } catch {
        blocks.push(`${file}:${startLine}\n  (could not read file)`)
        continue
      }
      const end = Math.min(lines.length, startLine + window - 1)
      const width = String(end).length
      const body = []
      for (let i = startLine; i <= end; i++) {
        body.push(`${String(i).padStart(width)}\t${lines[i - 1] ?? ""}`)
      }
      blocks.push(`── ${file}:${startLine} ──\n${body.join("\n")}`)
    }
    return blocks.join("\n\n") || `No method/function definition found for: ${raw}`
  },
})
