---
name: apply-patch
description: Apply patch(es), test, push, open PR, merge
---
Respond in Spanish.
1. Preflight: run `gh --version` and `gh auth status`; stop and report if missing.
2. Find patches in $ARGUMENTS or else in ~/Downloads; show filename and modified date.
3. Confirm the patch is the intended version (not a stale draft).
4. `git apply --check`, then apply on a new branch.
5. If migrations changed, run `alembic heads` and report multiple heads.
6. Run the tests and report the counts.
7. Push, `gh pr create`, and merge only after the user confirms.
8. Summarize what was done and what was skipped.
