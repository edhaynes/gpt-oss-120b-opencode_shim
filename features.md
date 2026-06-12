# Features

| ID | Date | Status | Description |
|---|---|---|---|
| F1 | 2026-06-12 | Open | Automated test suite. The shims and `validate.py` shipped from the private monorepo without tests; the house rule is contract-first tests with 100% line+branch coverage. Plan: pytest suite for `validate.py` (rule catalog fixtures, exit codes), and a Bun test harness invoking each tool shim with hallucinated-shaped args (incl. guard tools asserting no disk mutation). Clarify: is Bun an acceptable dev dependency for CI, or should shim tests drive OpenCode end-to-end? |
| F2 | 2026-06-12 | Open | CI (GitHub Actions): macOS + Linux, run validator smoke (`validate.py templates/opencode.minimal.jsonc`) + future test suite + gitleaks. |
| F3 | 2026-06-12 | Open | Windows support for `sync.sh` (PowerShell or Python rewrite per cross-platform rule — bash is a shell-ism). |
