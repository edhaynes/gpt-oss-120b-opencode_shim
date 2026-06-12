# gpt-oss-120b-opencode_shim

**Tool shims that make `gpt-oss-120b` (and other weak tool-callers) usable
inside [OpenCode](https://opencode.ai).**

Open-weight models trained on OpenAI's internal tool namespace keep calling
tools that don't exist in OpenCode's registry — `repo_browser.search`,
`apply_patch`, `browser.open`, `python`, plain `ls`. When that happens via
Groq, the stream dies with `tool_use_failed`, and (through LiteLLM ≤ 1.85.0)
crashes the whole session. Prompt-engineering the habit away is unreliable;
**registering a real tool under the exact hallucinated name is the durable
fix**. This repo is that fix: ~30 shims, a config validator, and the registry
of observed hallucinated names.

## Who is this for?

Anyone running OpenCode against `gpt-oss-120b` (Groq, Ollama, vLLM, or any
OpenAI-compatible endpoint) — or any model whose tool calls keep failing with
"tool not found".

## Quick start

Prereqs: OpenCode installed; `ripgrep` (`rg`) on PATH; optionally `fd`;
`python3` for the validator. macOS and Linux supported by the sync script;
on Windows copy `tools/*.ts` manually.

```bash
git clone https://github.com/edhaynes/gpt-oss-120b-opencode_shim.git
cd gpt-oss-120b-opencode_shim
./sync.sh
# restart OpenCode — the plugin registry is built at startup
```

`sync.sh` copies the shims into `~/.config/opencode/tools/`. It copies rather
than symlinks deliberately: OpenCode's Bun plugin loader resolves symlinks to
their real path and then can't find `@opencode-ai/plugin`, which silently
kills tool resolution for the entire session.

## Configuration

| Variable | Default | Description | Required |
|---|---|---|---|
| `OPENCODE_TOOLS_DIR` | `~/.config/opencode/tools` | Where `sync.sh` copies the shims | no |
| `SHIM_DIR` | auto-detected | Repo location, used by the pre-commit hook | no |

A known-good minimal `opencode.jsonc` (local Ollama, zero setup) lives in
`templates/opencode.minimal.jsonc`.

## What's in the box

**Read-only shims** — real implementations under the hallucinated names:
`repo_browser.search/grep` (ripgrep), `repo_browser.open_file/read_file`
(line-numbered file views with tolerant arg schemas), `repo_browser.ls/list/
list_dir/list_directory/walk/print_tree/find/glob/pwd`, heuristic
`locate_symbol`/`inspect_class`/`view_method` (ripgrep windows, not a language
server), `browser.search/open/find` (DuckDuckGo HTML + curl, no API key),
`python` (project venv if present, 120 s timeout), `fetch`/`webfetch`, `ls`,
`apply_patch` (parses the OpenAI envelope format), and a tolerant-schema
`read` replacement.

**Guards — no mutation.** `repo_browser.write_file/create_file/delete_file/
modify_line/change_dir` register so the call *validates* (no stream crash)
but perform **no disk change** — they redirect the model to OpenCode's
built-in `write`/`edit` tools. Destructive operations stay where the
harness's permission system can see them.

**Validator.** `validate.py` (stdlib-only Python 3) checks `opencode.json`/
`.jsonc` against the rule catalog in `VALIDATION.md` — one finding per
violation with a JSON pointer. Exit 0 clean / 1 findings / 2 parse failure.
`hooks/validate_opencode_config.sh` wires it as a pre-commit hook (staged
content, not working tree).

**Registry.** `missing_tools.txt` — every hallucinated tool name observed in
the wild, dated, with its inferred contract and implementation status. PRs
adding newly observed names are welcome.

**`groq_logging.ts`** — optional fetch wrapper that JSON-lines-logs Groq
requests (including 429s) to `logs/groq_requests.log`.

## How to run tests

There is no automated test suite yet (tracked in `features.md` — F1).
Manual smoke: `python3 validate.py templates/opencode.minimal.jsonc`
must exit 0.

## Architecture

Three independent layers, no shared state:

1. **Name shims** (`tools/*.ts`) — one file per tool name (the filename *is*
   the registered name). Three kinds: real read-only implementations,
   schema-sharing aliases, and no-op guards for mutating names.
2. **Config validation** (`validate.py` + `VALIDATION.md` + hook) — keeps
   `opencode.json` from silently breaking the provider/tool wiring.
3. **Observability** (`groq_logging.ts`) — opt-in request logging.

Shims never string-concatenate model input into shell commands — `Bun.$`
template-tags (or pure `node:fs`) only.

## Deployment notes

Local developer tooling — there is nothing to deploy. The shims ride along
to any machine via `git clone` + `./sync.sh` (re-run after every pull).

## Troubleshooting

1. **Tools silently missing from every prompt** — you symlinked instead of
   copying, or `sync.sh` ran but OpenCode wasn't restarted. Copies + restart.
2. **`tool_use_failed` still appearing** — a new hallucinated name. Find it
   in the session transcript, add `tools/<exact-name>.ts`, re-sync, and PR
   the name into `missing_tools.txt`.
3. **`litellm.MidStreamFallbackError` masking the real error** — LiteLLM
   ≤ 1.85.0 crashes coercing Groq's string `status_code`; upgrade LiteLLM or
   patch your proxy to coerce non-numeric status codes before raising.
4. **`repo_browser.search` returns nothing** — `rg` not on PATH.
5. **Validator passes a config OpenCode rejects** — the rule catalog is
   behind; file a bug with the config and the OpenCode error.

## Provenance and license

Extracted from a private rules monorepo where these shims accumulated
session by session against real gpt-oss-120b traffic; the contracts for the
`repo_browser.*` family are *inferred* (the only public characterization is
arXiv:2604.00362) — treat them as best-effort, not spec. Apache-2.0.
