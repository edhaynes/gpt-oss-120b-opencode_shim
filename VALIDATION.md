# OpenCode Configuration Validation Errors

This document enumerates the most common validation failures for
**opencode.json** (or **opencode.jsonc**) based on the official JSON schema.
For each configurable key we show:

* **Path** – JSON pointer to the property.
* **Rule** – What the schema requires (type, enum, pattern, range, etc.).
* **Invalid example** – Minimal JSON that triggers the error.
* **Typical error message** – What OpenCode reports when the validation fails.

The shipped validator `validate.py` (next to this file) catches the offline-
checkable subset and emits findings whose `ref:` field links back to the
section here. Run it manually with:

```bash
python3 validate.py path/to/opencode.json
```

Or wire it into a project's pre-commit via `../hooks/validate_opencode_config.sh`.

---

## Top‑level keys

| JSON Path | Validation rule | Invalid example | Typical error message |
|-----------|----------------|----------------|----------------------|
| `logLevel` | Must be one of `"DEBUG"`, `"INFO"`, `"WARN"`, `"ERROR"` (string) | `{ "logLevel": "VERBOSE" }` | **Invalid enum value** – `logLevel` must be one of `DEBUG, INFO, WARN, ERROR` |
| `server.port` | Integer > 0 (exclusive minimum 0) | `{ "server": { "port": -1 } }` | **Invalid type / range** – `port` must be a positive integer |
| `server.hostname` | String | `{ "server": { "hostname": 123 } }` | **Invalid type** – `hostname` must be a string |
| `server.mdns` | Boolean | `{ "server": { "mdns": "yes" } }` | **Invalid type** – `mdns` must be a boolean |
| `model` | String that matches a known model ID (see `models.dev/model-schema.json`) | `{ "model": "unknown/provider" }` | **Invalid model format** – model ID is not in the allowed list |
| `small_model` | Same rules as `model` | `{ "small_model": "ollama/unknown" }` | **Invalid model format** – model ID not recognized |
| `default_agent` | String (must refer to a primary agent) | `{ "default_agent": "nonexistent" }` | **Invalid value** – default agent does not exist or is not primary |
| `share` | Enum `"manual"`, `"auto"`, `"disabled"` | `{ "share": "all" }` | **Invalid enum value** – `share` must be one of `manual, auto, disabled` |
| `autoupdate` | Boolean or string `"notify"` | `{ "autoupdate": "yes" }` | **Invalid type / enum** – `autoupdate` must be true/false or "notify" |
| `disabled_providers` / `enabled_providers` | Array of strings (provider IDs) | `{ "disabled_providers": [123] }` | **Invalid type** – array items must be strings |

---

## Provider configuration (`provider` object)

| JSON Path | Validation rule | Invalid example | Typical error message |
|-----------|----------------|----------------|----------------------|
| `provider.<id>.api` | String | `{ "provider": { "myprov": { "api": 42 } } }` | **Invalid type** – `api` must be a string |
| `provider.<id>.npm` | String | `{ "provider": { "myprov": { "npm": true } } }` | **Invalid type** – `npm` must be a string |
| `provider.<id>.options.timeout` | Integer > 0 **or** boolean `false` | `{ "provider": { "myprov": { "options": { "timeout": -5 } } } }` | **Invalid type / range** – `timeout` must be a positive integer or `false` |
| `provider.<id>.options.baseURL` | String (URL) | `{ "provider": { "myprov": { "options": { "baseURL": 123 } } } }` | **Invalid type** – `baseURL` must be a string |
| `provider.<id>.models.<model>.name` | String (optional) | `{ "provider": { "myprov": { "models": { "mymodel": { "name": 1 } } } } }` | **Invalid type** – `name` must be a string |
| `provider.<id>.models.<model>.interleaved` | Boolean **or** object with `field` enum `"reasoning_content"`/`"reasoning_details"` | `{ "provider": { "myprov": { "models": { "mymodel": { "interleaved": { "field": "unknown" } } } } } }` | **Invalid enum value** – `field` must be `reasoning_content` or `reasoning_details` |

---

## Agent configuration (`agent` object)

| JSON Path | Validation rule | Invalid example | Typical error message |
|-----------|----------------|----------------|----------------------|
| `agent.<name>.model` | String matching a known model ID | `{ "agent": { "code-reviewer": { "model": "bad/model" } } }` | **Invalid model format** – model ID not recognized |
| `agent.<name>.temperature` | Number | `{ "agent": { "code-reviewer": { "temperature": "high" } } }` | **Invalid type** – `temperature` must be a number |
| `agent.<name>.mode` | Enum `"subagent"`, `"primary"`, `"all"` | `{ "agent": { "myagent": { "mode": "extra" } } }` | **Invalid enum value** – `mode` must be one of `subagent, primary, all` |
| `agent.<name>.color` | Hex color `#RRGGBB` **or** one of the theme keywords | `{ "agent": { "myagent": { "color": "redish" } } }` | **Invalid pattern / enum** – `color` must be a hex code or a predefined keyword |
| `agent.<name>.steps` | Integer > 0 | `{ "agent": { "myagent": { "steps": 0 } } }` | **Invalid range** – `steps` must be > 0 |
| `agent.<name>.permission` | Permission config (see Permission schema) – must be `"ask"`, `"allow"`, `"deny"` or object with those keys | `{ "agent": { "myagent": { "permission": { "read": "maybe" } } } }` | **Invalid enum value** – permission actions must be `ask`, `allow`, or `deny` |

---

## Command configuration (`command` object)

| JSON Path | Validation rule | Invalid example | Typical error message |
|-----------|----------------|----------------|----------------------|
| `command.<name>.template` | **Required** string | `{ "command": { "test": {} } }` | **Missing required property** – `template` is required for a command |
| `command.<name>.model` | Same model validation as top‑level `model` | `{ "command": { "test": { "template": "…", "model": "bad" } } }` | **Invalid model format** – model ID not recognized |
| `command.<name>.subtask` | Boolean | `{ "command": { "test": { "template": "…", "subtask": "yes" } } }` | **Invalid type** – `subtask` must be a boolean |

---

## Permission configuration (`permission` object)

| JSON Path | Validation rule | Invalid example | Typical error message |
|-----------|----------------|----------------|----------------------|
| `permission.read` | Enum `"ask"`, `"allow"`, `"deny"` **or** object mapping actions to those enums | `{ "permission": { "read": "maybe" } }` | **Invalid enum value** – permission actions must be `ask`, `allow`, or `deny` |
| `permission.edit` | Same as above | `{ "permission": { "edit": { "foo": "bar" } } }` | **Invalid property** – additional properties not allowed in permission object |

---

## Tools configuration (`tools` object)

| JSON Path | Validation rule | Invalid example | Typical error message |
|-----------|----------------|----------------|----------------------|
| `tools.write` | Boolean | `{ "tools": { "write": "yes" } }` | **Invalid type** – tool flags must be booleans |
| `tools.bash` | Boolean | `{ "tools": { "bash": 1 } }` | **Invalid type** – tool flags must be booleans |

---

## Layout (deprecated) – still validated

| JSON Path | Validation rule | Invalid example | Typical error message |
|-----------|----------------|----------------|----------------------|
| `layout` | Object (no specific fields – any additional properties are ignored) | `{ "layout": 123 }` | **Invalid type** – `layout` must be an object |

---

## How to use this document

* When you receive a **"validation failed"** error from OpenCode, locate the JSON path reported.
* Compare the offending value to the **Invalid example** column above to understand why it violates the schema.
* Adjust your `opencode.json` (or `opencode.jsonc`) accordingly and re-run the command.
* If you need a list of all supported model IDs, run `opencode list models` on the target server or consult `https://models.dev/model-schema.json`.

---

## What `validate.py` checks (and what it skips)

**Checked offline (default):**

* All top-level enum/type/range rules above.
* Provider object shape, `options.timeout` / `options.baseURL` types, `models.<m>.name` and `models.<m>.interleaved`.
* Agent `mode`, `temperature`, `steps`, `color` pattern, `model` shape, nested `permission`.
* Command `template` required-ness, `model` shape, `subtask` type.
* Top-level `permission` enum/object structure.
* `tools.<name>` boolean.
* `layout` is an object.

**Skipped offline (use `--online` to enable):**

* Cross-check of `model` / `small_model` / `agent.<n>.model` / `command.<n>.model` against the live model list at `https://models.dev/model-schema.json`. Pre-commit hooks should not make network calls — the live check is opt-in.
* `default_agent` existence check (would require fully resolving the agent registry, which depends on the user's installed plugins).

---

**Generated**: 2026-05-23
