import { tool } from "@opencode-ai/plugin"
import { promises as fs } from "node:fs"
import { $ } from "bun"

/**
 * `repo_browser.inspect_class` — locate a class/interface/struct/type
 * declaration and show a window of its body. gpt-oss emits this from its
 * "repo browser" namespace; registering it avoids the `tool_use_failed`
 * stream crash.
 *
 * HEURISTIC, not a language server: ripgreps for the declaration keyword +
 * name, then prints a fixed line window (no brace/scope parsing). No OpenAI
 * spec; see `repo_browser.ls.ts` for provenance.
 */

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

const WINDOW = 60
const MAX_HITS = 5

export default tool({
  description:
    "Inspect a class declaration: locate `class/interface/struct/trait/enum/type <name>` and show the following lines (default 60) so you can read its shape. Heuristic (ripgrep + fixed window, not a language server). Name under `class_name`/`name`/`symbol`/`query`.",
  args: {
    class_name: tool.schema.string().optional().describe("Class/type name to inspect"),
    name: tool.schema.string().optional().describe("Alias for `class_name`"),
    symbol: tool.schema.string().optional().describe("Alias for `class_name`"),
    query: tool.schema.string().optional().describe("Alias for `class_name`"),
    path: tool.schema.string().optional().describe("Directory to search within (default: cwd)"),
    window: tool.schema.number().optional().describe("Lines to show after the declaration (default 60, cap 400)"),
  },
  async execute(args) {
    const raw = args.class_name ?? args.name ?? args.symbol ?? args.query
    if (!raw) return "repo_browser.inspect_class: no class name provided (pass `class_name`)."
    const name = escapeRegex(raw)
    const path = args.path ?? "."
    const window = Math.max(1, Math.min(args.window ?? WINDOW, 400))

    const pattern = `\\b(class|interface|struct|trait|enum|protocol|record|type|typedef)\\s+${name}\\b`
    const result = await $`rg -n --no-heading --color=never -S -e ${pattern} -- ${path}`.nothrow().quiet()

    if (result.exitCode === 1) return `No class/type declaration found for: ${raw}`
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
    return blocks.join("\n\n") || `No class/type declaration found for: ${raw}`
  },
})
