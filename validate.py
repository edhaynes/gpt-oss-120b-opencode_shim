#!/usr/bin/env python3
"""OpenCode config validator — stdlib only.

Validates an opencode.json or opencode.jsonc file against the rules cataloged
in VALIDATION.md (next to this file). Emits one finding per violation with the
JSON pointer, the rule that was broken, and a link back to VALIDATION.md.

Exit codes:
    0  no findings
    1  one or more findings
    2  could not parse the file (missing, unreadable, syntactically invalid)

Usage:
    validate.py path/to/opencode.json [--quiet] [--online]

The --online flag is reserved for the model-ID-against-models.dev check; it is
currently a no-op stub. Offline checks always run.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

VALIDATION_DOC = "VALIDATION.md"

LOG_LEVELS = {"DEBUG", "INFO", "WARN", "ERROR"}
SHARE_MODES = {"manual", "auto", "disabled"}
AGENT_MODES = {"subagent", "primary", "all"}
PERMISSION_ACTIONS = {"ask", "allow", "deny"}
INTERLEAVED_FIELDS = {"reasoning_content", "reasoning_details"}

MODEL_ID_RE = re.compile(r"^[A-Za-z0-9_-]+/[A-Za-z0-9._:-]+$")
HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
KEYWORD_COLOR_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_-]*$")


@dataclass
class Finding:
    path: str
    rule: str
    value: Any
    message: str
    ref: str

    def format(self) -> str:
        value_repr = json.dumps(self.value, ensure_ascii=False)
        if len(value_repr) > 80:
            value_repr = value_repr[:77] + "..."
        return (
            f"  {self.path}\n"
            f"    rule:    {self.rule}\n"
            f"    value:   {value_repr}\n"
            f"    message: {self.message}\n"
            f"    ref:     {self.ref}"
        )


def strip_jsonc(text: str) -> str:
    """Remove // line comments and /* */ block comments outside of strings."""
    out: list[str] = []
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c == '"':
            j = i + 1
            while j < n:
                if text[j] == "\\":
                    j += 2
                    continue
                if text[j] == '"':
                    break
                j += 1
            out.append(text[i : j + 1])
            i = j + 1
            continue
        if c == "/" and i + 1 < n and text[i + 1] == "/":
            while i < n and text[i] != "\n":
                i += 1
            continue
        if c == "/" and i + 1 < n and text[i + 1] == "*":
            i += 2
            while i + 1 < n and not (text[i] == "*" and text[i + 1] == "/"):
                i += 1
            i += 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


def is_positive_int(v: Any) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and v > 0


def is_number(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


class Validator:
    def __init__(self, doc: dict) -> None:
        self.doc = doc
        self.findings: list[Finding] = []

    def _report(self, path: str, rule: str, value: Any, message: str, ref: str) -> None:
        self.findings.append(Finding(path=path, rule=rule, value=value, message=message, ref=ref))

    def validate(self) -> list[Finding]:
        self._top_level()
        self._server()
        self._providers()
        self._agents()
        self._commands()
        self._permission(self.doc.get("permission"), "permission")
        self._tools()
        self._layout()
        return self.findings

    # ----- top level -----

    def _top_level(self) -> None:
        d = self.doc
        ref = f"{VALIDATION_DOC}#top-level-keys"

        if "logLevel" in d and d["logLevel"] not in LOG_LEVELS:
            self._report(
                "logLevel", f"enum {sorted(LOG_LEVELS)}", d["logLevel"],
                "logLevel must be one of DEBUG, INFO, WARN, ERROR", ref,
            )

        for key in ("model", "small_model"):
            if key in d and not self._is_model_id(d[key]):
                self._report(
                    key, "string matching '<provider>/<model>'", d[key],
                    f"{key} must look like 'provider/model'", ref,
                )

        if "default_agent" in d and not isinstance(d["default_agent"], str):
            self._report(
                "default_agent", "string", d["default_agent"],
                "default_agent must be a string", ref,
            )

        if "share" in d and d["share"] not in SHARE_MODES:
            self._report(
                "share", f"enum {sorted(SHARE_MODES)}", d["share"],
                "share must be one of manual, auto, disabled", ref,
            )

        if "autoupdate" in d:
            v = d["autoupdate"]
            if not (isinstance(v, bool) or v == "notify"):
                self._report(
                    "autoupdate", "boolean or 'notify'", v,
                    "autoupdate must be true, false, or 'notify'", ref,
                )

        for key in ("disabled_providers", "enabled_providers"):
            if key in d:
                v = d[key]
                if not isinstance(v, list) or any(not isinstance(x, str) for x in v):
                    self._report(
                        key, "array of strings", v,
                        f"{key} must be an array of provider-ID strings", ref,
                    )

    # ----- server -----

    def _server(self) -> None:
        server = self.doc.get("server")
        if server is None:
            return
        ref = f"{VALIDATION_DOC}#top-level-keys"
        if not isinstance(server, dict):
            self._report("server", "object", server, "server must be an object", ref)
            return
        if "port" in server and not is_positive_int(server["port"]):
            self._report(
                "server.port", "integer > 0", server["port"],
                "port must be a positive integer", ref,
            )
        if "hostname" in server and not isinstance(server["hostname"], str):
            self._report(
                "server.hostname", "string", server["hostname"],
                "hostname must be a string", ref,
            )
        if "mdns" in server and not isinstance(server["mdns"], bool):
            self._report(
                "server.mdns", "boolean", server["mdns"],
                "mdns must be a boolean", ref,
            )

    # ----- providers -----

    def _providers(self) -> None:
        providers = self.doc.get("provider")
        if providers is None:
            return
        ref = f"{VALIDATION_DOC}#provider-configuration-provider-object"
        if not isinstance(providers, dict):
            self._report("provider", "object", providers, "provider must be an object", ref)
            return
        for pid, pconf in providers.items():
            if not isinstance(pconf, dict):
                self._report(
                    f"provider.{pid}", "object", pconf,
                    f"provider.{pid} must be an object", ref,
                )
                continue
            self._provider_one(pid, pconf, ref)

    def _provider_one(self, pid: str, pconf: dict, ref: str) -> None:
        for key in ("api", "npm"):
            if key in pconf and not isinstance(pconf[key], str):
                self._report(
                    f"provider.{pid}.{key}", "string", pconf[key],
                    f"{key} must be a string", ref,
                )
        opts = pconf.get("options")
        if isinstance(opts, dict):
            if "timeout" in opts:
                t = opts["timeout"]
                if not (is_positive_int(t) or t is False):
                    self._report(
                        f"provider.{pid}.options.timeout",
                        "positive integer or false", t,
                        "timeout must be a positive integer or false", ref,
                    )
            if "baseURL" in opts and not isinstance(opts["baseURL"], str):
                self._report(
                    f"provider.{pid}.options.baseURL", "string (URL)", opts["baseURL"],
                    "baseURL must be a string", ref,
                )
        models = pconf.get("models")
        if isinstance(models, dict):
            for mname, mconf in models.items():
                if not isinstance(mconf, dict):
                    continue
                if "name" in mconf and not isinstance(mconf["name"], str):
                    self._report(
                        f"provider.{pid}.models.{mname}.name", "string", mconf["name"],
                        "model name must be a string", ref,
                    )
                if "interleaved" in mconf:
                    iv = mconf["interleaved"]
                    if isinstance(iv, dict):
                        field = iv.get("field")
                        if field not in INTERLEAVED_FIELDS:
                            self._report(
                                f"provider.{pid}.models.{mname}.interleaved.field",
                                f"enum {sorted(INTERLEAVED_FIELDS)}", field,
                                "interleaved.field must be reasoning_content or reasoning_details",
                                ref,
                            )
                    elif not isinstance(iv, bool):
                        self._report(
                            f"provider.{pid}.models.{mname}.interleaved",
                            "boolean or object with 'field'", iv,
                            "interleaved must be a boolean or an object with 'field'", ref,
                        )

    # ----- agents -----

    def _agents(self) -> None:
        agents = self.doc.get("agent")
        if agents is None:
            return
        ref = f"{VALIDATION_DOC}#agent-configuration-agent-object"
        if not isinstance(agents, dict):
            self._report("agent", "object", agents, "agent must be an object", ref)
            return
        for name, conf in agents.items():
            if not isinstance(conf, dict):
                self._report(
                    f"agent.{name}", "object", conf,
                    f"agent.{name} must be an object", ref,
                )
                continue
            if "model" in conf and not self._is_model_id(conf["model"]):
                self._report(
                    f"agent.{name}.model", "string matching '<provider>/<model>'",
                    conf["model"], "agent model must look like 'provider/model'", ref,
                )
            if "temperature" in conf and not is_number(conf["temperature"]):
                self._report(
                    f"agent.{name}.temperature", "number", conf["temperature"],
                    "temperature must be a number", ref,
                )
            if "mode" in conf and conf["mode"] not in AGENT_MODES:
                self._report(
                    f"agent.{name}.mode", f"enum {sorted(AGENT_MODES)}", conf["mode"],
                    "mode must be one of subagent, primary, all", ref,
                )
            if "color" in conf:
                c = conf["color"]
                if not (isinstance(c, str) and (HEX_COLOR_RE.match(c) or KEYWORD_COLOR_RE.match(c))):
                    self._report(
                        f"agent.{name}.color", "'#RRGGBB' or theme keyword", c,
                        "color must be a hex code or a keyword", ref,
                    )
            if "steps" in conf and not is_positive_int(conf["steps"]):
                self._report(
                    f"agent.{name}.steps", "integer > 0", conf["steps"],
                    "steps must be > 0", ref,
                )
            if "permission" in conf:
                self._permission(conf["permission"], f"agent.{name}.permission")

    # ----- commands -----

    def _commands(self) -> None:
        commands = self.doc.get("command")
        if commands is None:
            return
        ref = f"{VALIDATION_DOC}#command-configuration-command-object"
        if not isinstance(commands, dict):
            self._report("command", "object", commands, "command must be an object", ref)
            return
        for name, conf in commands.items():
            if not isinstance(conf, dict):
                self._report(
                    f"command.{name}", "object", conf,
                    f"command.{name} must be an object", ref,
                )
                continue
            if "template" not in conf:
                self._report(
                    f"command.{name}.template", "required string", None,
                    "template is required for a command", ref,
                )
            elif not isinstance(conf["template"], str):
                self._report(
                    f"command.{name}.template", "string", conf["template"],
                    "template must be a string", ref,
                )
            if "model" in conf and not self._is_model_id(conf["model"]):
                self._report(
                    f"command.{name}.model", "string matching '<provider>/<model>'",
                    conf["model"], "command model must look like 'provider/model'", ref,
                )
            if "subtask" in conf and not isinstance(conf["subtask"], bool):
                self._report(
                    f"command.{name}.subtask", "boolean", conf["subtask"],
                    "subtask must be a boolean", ref,
                )

    # ----- permission (top-level or nested under agent) -----

    def _permission(self, perm: Any, base: str) -> None:
        if perm is None:
            return
        ref = f"{VALIDATION_DOC}#permission-configuration-permission-object"
        if not isinstance(perm, dict):
            self._report(base, "object", perm, f"{base} must be an object", ref)
            return
        for key, val in perm.items():
            if isinstance(val, str):
                if val not in PERMISSION_ACTIONS:
                    self._report(
                        f"{base}.{key}", f"enum {sorted(PERMISSION_ACTIONS)}", val,
                        "permission actions must be ask, allow, or deny", ref,
                    )
            elif isinstance(val, dict):
                for subkey, subval in val.items():
                    if subval not in PERMISSION_ACTIONS:
                        self._report(
                            f"{base}.{key}.{subkey}",
                            f"enum {sorted(PERMISSION_ACTIONS)}", subval,
                            "permission actions must be ask, allow, or deny", ref,
                        )
            else:
                self._report(
                    f"{base}.{key}", "enum or object", val,
                    "permission value must be an action string or an object mapping patterns to actions",
                    ref,
                )

    # ----- tools -----

    def _tools(self) -> None:
        tools = self.doc.get("tools")
        if tools is None:
            return
        ref = f"{VALIDATION_DOC}#tools-configuration-tools-object"
        if not isinstance(tools, dict):
            self._report("tools", "object", tools, "tools must be an object", ref)
            return
        for name, val in tools.items():
            if not isinstance(val, bool):
                self._report(
                    f"tools.{name}", "boolean", val,
                    "tool flags must be booleans", ref,
                )

    # ----- layout (deprecated) -----

    def _layout(self) -> None:
        if "layout" not in self.doc:
            return
        v = self.doc["layout"]
        if not isinstance(v, dict):
            ref = f"{VALIDATION_DOC}#layout-deprecated--still-validated"
            self._report("layout", "object", v, "layout must be an object", ref)

    # ----- helpers -----

    @staticmethod
    def _is_model_id(v: Any) -> bool:
        return isinstance(v, str) and bool(MODEL_ID_RE.match(v))


def parse_file(path: Path) -> dict:
    if not path.exists():
        print(f"validate.py: file not found: {path}", file=sys.stderr)
        sys.exit(2)
    raw = path.read_text(encoding="utf-8")
    stripped = strip_jsonc(raw) if path.suffix == ".jsonc" else raw
    try:
        data = json.loads(stripped)
    except json.JSONDecodeError as exc:
        print(f"validate.py: {path}: JSON parse error at line {exc.lineno} col {exc.colno}: {exc.msg}",
              file=sys.stderr)
        sys.exit(2)
    if not isinstance(data, dict):
        print(f"validate.py: {path}: top-level value must be an object", file=sys.stderr)
        sys.exit(2)
    return data


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate an OpenCode config file.")
    parser.add_argument("config", type=Path, help="Path to opencode.json or opencode.jsonc")
    parser.add_argument("--quiet", action="store_true", help="Suppress 'OK' line on success")
    parser.add_argument("--online", action="store_true",
                        help="Reserved: cross-check model IDs against models.dev (not yet implemented)")
    args = parser.parse_args(argv)

    if args.online:
        print("validate.py: --online check is not yet implemented; running offline checks only",
              file=sys.stderr)

    doc = parse_file(args.config)
    findings = Validator(doc).validate()

    if not findings:
        if not args.quiet:
            print(f"validate.py: {args.config}: OK")
        return 0

    print(f"validate.py: {args.config}: {len(findings)} finding(s)", file=sys.stderr)
    for f in findings:
        print(f.format(), file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
