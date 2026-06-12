import { tool } from "@opencode-ai/plugin"
import { $ } from "bun"

/**
 * `repo_browser.grep` — content search across the repository. Functional alias
 * of `repo_browser.search`, exposed under the `grep` name gpt-oss also emits.
 * Backed by ripgrep; args passed via the Bun `$` template-tag so a query full
 * of shell metacharacters can't inject. Accepts the pattern under `pattern`
 * (grep idiom) or `query` (search idiom). No OpenAI spec; see
 * `repo_browser.ls.ts` for provenance.
 */

export default tool({
  description:
    "Search the repository for a regex pattern (ripgrep). Returns file paths with line numbers and matching lines. Alias of repo_browser.search. Smart-case by default; `glob` scopes by file pattern. Pattern under `pattern` or `query`.",
  args: {
    pattern: tool.schema.string().optional().describe("Search pattern (regex, PCRE2). Plain string = substring search."),
    query: tool.schema.string().optional().describe("Alias for `pattern`"),
    path: tool.schema.string().optional().describe("Directory or file to search within (default: cwd)"),
    glob: tool.schema.string().optional().describe("File-name glob filter, e.g. '*.ts' (leading '!' negates). Newline-separate to repeat."),
    case_sensitive: tool.schema.boolean().optional().describe("Force case-sensitive match. Default: smart-case."),
    max_results: tool.schema.number().optional().describe("Max matching lines before truncation (default 200, cap 1000)."),
  },
  async execute(args) {
    const pattern = args.pattern ?? args.query
    if (!pattern) return "repo_browser.grep: no search pattern provided (pass `pattern`)."
    const path = args.path ?? "."
    const max = Math.max(1, Math.min(args.max_results ?? 200, 1000))
    const caseFlag = args.case_sensitive ? "-s" : "-S"

    const flags: string[] = ["-n", "--no-heading", "--color=never", "--max-count=50", caseFlag]
    if (args.glob) {
      for (const g of args.glob.split("\n").map((x) => x.trim()).filter(Boolean)) {
        flags.push("-g", g)
      }
    }

    const result = await $`rg ${flags} -- ${pattern} ${path}`.nothrow().quiet()

    if (result.exitCode === 1) return "No matches."
    if (result.exitCode === 2) {
      const stderr = result.stderr.toString().trim()
      return stderr || "rg exited 2 (search error). Check your pattern."
    }
    if (result.exitCode !== 0) {
      const stderr = result.stderr.toString().trim()
      return stderr || `rg exited ${result.exitCode}`
    }

    const all = result.stdout.toString().split("\n").filter((l) => l.length > 0)
    if (all.length <= max) return all.join("\n")
    return [
      ...all.slice(0, max),
      "",
      `[…truncated to ${max} of ${all.length} matches; refine the pattern, narrow with \`path\`/\`glob\`, or raise \`max_results\` (cap 1000)]`,
    ].join("\n")
  },
})
