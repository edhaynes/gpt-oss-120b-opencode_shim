import { tool } from "@opencode-ai/plugin"
import { $ } from "bun"

/**
 * `repo_browser.locate_symbol` — find where a symbol (class / function /
 * method / const / type) is likely DEFINED. gpt-oss emits this from its
 * "repo browser" namespace; registering it avoids the `tool_use_failed`
 * stream crash.
 *
 * HEURISTIC, not a language server: it ripgreps for common definition
 * keywords adjacent to the symbol name across the repo. No OpenAI spec;
 * see `repo_browser.ls.ts` for provenance. Args via the Bun `$` template-tag.
 */

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export default tool({
  description:
    "Locate where a symbol is defined (class, function, method, const, type, enum). Returns file:line:definition lines (ripgrep, heuristic — keyword-adjacent, not a language server). Pass the symbol under `symbol`/`name`/`query`.",
  args: {
    symbol: tool.schema.string().optional().describe("Symbol name to locate"),
    name: tool.schema.string().optional().describe("Alias for `symbol`"),
    query: tool.schema.string().optional().describe("Alias for `symbol`"),
    path: tool.schema.string().optional().describe("Directory to search within (default: cwd)"),
    max_results: tool.schema.number().optional().describe("Max matches before truncation (default 50, cap 500)"),
  },
  async execute(args) {
    const sym = args.symbol ?? args.name ?? args.query
    if (!sym) return "repo_browser.locate_symbol: no symbol provided (pass `symbol`)."
    const name = escapeRegex(sym)
    const path = args.path ?? "."
    const max = Math.max(1, Math.min(args.max_results ?? 50, 500))

    // Definition-shaped patterns across common languages.
    const patterns = [
      `\\b(class|interface|struct|trait|enum|protocol|record|type|typedef)\\s+${name}\\b`,
      `\\b(def|function|func|fn|sub|module|namespace)\\s+${name}\\b`,
      `\\b(const|let|var|val|static)\\s+${name}\\b`,
      `\\b${name}\\s*[:=]\\s*(async\\s*)?(function|\\(|\\[)`,
      `\\b${name}\\s*\\([^)]*\\)\\s*[:{]`,
    ]
    const flags: string[] = ["-n", "--no-heading", "--color=never", "-S"]
    for (const p of patterns) flags.push("-e", p)

    const result = await $`rg ${flags} -- ${path}`.nothrow().quiet()

    if (result.exitCode === 1) return `No definition found for symbol: ${sym}`
    if (result.exitCode !== 0) {
      const stderr = result.stderr.toString().trim()
      return stderr || `rg exited ${result.exitCode}`
    }

    const all = result.stdout.toString().split("\n").filter((l) => l.length > 0)
    if (all.length <= max) return all.join("\n")
    return [
      ...all.slice(0, max),
      "",
      `[…truncated to ${max} of ${all.length} candidate definitions; narrow with \`path\` or raise \`max_results\` (cap 500)]`,
    ].join("\n")
  },
})
