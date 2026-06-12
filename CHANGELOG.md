# Changelog

All notable changes to this project will be documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning follows [SemVer](https://semver.org/).

## [1.0.0] - 2026-06-12

### Added

- Initial public release, extracted from a private rules monorepo.
- 30 OpenCode tool shims for names hallucinated by `gpt-oss-120b`:
  read-only implementations (`repo_browser.*`, `browser.*`, `python`,
  `fetch`/`webfetch`, `ls`, `apply_patch`, tolerant `read`), schema-sharing
  aliases, and no-mutation guards for destructive names.
- `validate.py` + `VALIDATION.md`: stdlib-only `opencode.json(c)` validator
  with pre-commit hook (`hooks/validate_opencode_config.sh`).
- `missing_tools.txt`: dated registry of observed hallucinated tool names.
- `sync.sh` installer (copy, not symlink — Bun loader breaks on symlinks).
- `templates/opencode.minimal.jsonc` known-good local-Ollama config.
- `groq_logging.ts` optional request logger.
