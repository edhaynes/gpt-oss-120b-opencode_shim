# Bugs

| ID | Date | Status | Description |
|---|---|---|---|
| B1 | 2026-06-12 | Open | `validate.py --online` is a documented no-op stub — the model-ID check against `models.dev/model-schema.json` is reserved but unimplemented. Clarify: should it land as opt-in dev command, CI step, or both? |
