import { tool } from "@opencode-ai/plugin"
import { promises as fs } from "node:fs"
import * as nodePath from "node:path"

/**
 * `repo_browser.ls` — list a directory's contents. Sibling of
 * `repo_browser.list` / `list_dir` / `list_directory` (identical behaviour,
 * different hallucinated names) and `repo_browser.walk` (same engine, deeper
 * default).
 *
 * gpt-oss emits these from its internal "repo browser" namespace; an
 * unregistered name crashes the Groq/LiteLLM stream with `tool_use_failed`.
 * Registering the exact name is the durable fix.
 *
 * No OpenAI-published spec exists for `repo_browser.*` (due-diligence, Linda,
 * 2026-06-07). The only public characterisation is arXiv:2604.00362, which
 * documents the listing primitive as `print_tree {path, depth}` with
 * `list_dir`/`list_directory` as schema-sharing aliases — `ls`/`list` are not
 * documented at all. We therefore accept `{path, depth}` for schema tolerance
 * and treat this as a directory-listing alias. Contract is INFERRED, not
 * OpenAI-published.
 *
 * Backed by `node:fs.readdir` (no shell) so a metacharacter-laden path can't
 * inject. Directories marked `/`, symlinks `@`; dotfiles hidden unless `all`.
 */

const DEFAULT_DEPTH = 1

export default tool({
  description:
    "List a directory's contents. Entries sorted alphabetically, one per line; directories marked with a trailing '/', symlinks '@'. Hidden dotfiles omitted unless `all`. Pass `depth` > 1 to recurse (or use `repo_browser.walk`). Accepts the directory under `path`/`dir`/`directory`/`cwd`.",
  args: {
    path: tool.schema.string().optional().describe("Directory to list (default: current working directory)"),
    dir: tool.schema.string().optional().describe("Alias for `path`"),
    directory: tool.schema.string().optional().describe("Alias for `path`"),
    cwd: tool.schema.string().optional().describe("Alias for `path` (some callers emit `cwd`)"),
    all: tool.schema.boolean().optional().describe("Include hidden dotfile entries (default false)"),
    depth: tool.schema.number().optional().describe("Levels to recurse; 1 = this directory only (default). Mirrors print_tree's {path, depth} (arXiv:2604.00362)."),
    max_depth: tool.schema.number().optional().describe("Alias for `depth`"),
    limit: tool.schema.number().optional().describe("Max entries to return (default 1000, cap 10000)"),
  },
  async execute(args) {
    const root = args.path ?? args.dir ?? args.directory ?? args.cwd ?? "."
    const showAll = args.all ?? false
    const depth = Math.max(1, Math.min(args.depth ?? args.max_depth ?? DEFAULT_DEPTH, 12))
    const limit = Math.max(1, Math.min(args.limit ?? 1000, 10000))

    const lines: string[] = []
    let topError: string | null = null

    async function list(dir: string, rel: string, level: number): Promise<void> {
      let entries
      try {
        entries = await fs.readdir(dir, { withFileTypes: true })
      } catch (err) {
        if (level === 0) {
          const e = err as NodeJS.ErrnoException
          if (e.code === "ENOENT") topError = `No such directory: ${dir}`
          else if (e.code === "ENOTDIR") topError = `Not a directory (use repo_browser.read_file to view a file): ${dir}`
          else if (e.code === "EACCES") topError = `Permission denied: ${dir}`
          else topError = `list failed for ${dir}: ${e.message ?? String(err)}`
        }
        return // deeper unreadable dirs are skipped silently
      }
      const visible = (showAll ? entries : entries.filter((d) => !d.name.startsWith(".")))
        .sort((a, b) => a.name.localeCompare(b.name))
      for (const d of visible) {
        if (lines.length >= limit) return
        const isDir = d.isDirectory()
        const suffix = isDir ? "/" : d.isSymbolicLink() ? "@" : ""
        const relPath = rel ? `${rel}/${d.name}` : d.name
        lines.push(`${relPath}${suffix}`)
        if (isDir && level + 1 < depth) {
          await list(nodePath.join(dir, d.name), relPath, level + 1)
        }
      }
    }

    await list(root, "", 0)

    if (topError) return topError
    if (lines.length === 0) {
      return showAll
        ? `(empty: no entries under ${root})`
        : `(empty: no non-hidden entries under ${root}; pass all=true to include dotfiles)`
    }
    if (lines.length < limit) return lines.join("\n")
    return [
      ...lines.slice(0, limit),
      "",
      `[…truncated to ${limit} entries; lower \`depth\`, raise \`limit\` (cap 10000), or scope with \`path\`]`,
    ].join("\n")
  },
})
