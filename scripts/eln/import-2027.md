# ELN 2027 local import

Use the organiser's private `data/2027/manifest.json` with the existing backfill.
Keep the source bundle and portraits outside Git. This import creates no media.
The 2027 workbook headers supply the host names, supplemented by Czechia's
existing host classification. The French organiser remains unknown.

After the guarded schema workflow through 0293, run
`dev-check python3 scripts/eln/import_2027.py COPY.sqlite` for a disposable
rehearsal. The CLI copies the database into memory and checks a second pass.
Use `--day YYYY-MM-DD` only with an organiser-confirmed Hong Kong date and
`--minutes N` only with an independently confirmed session duration.
The demonstration date in literatureNight.ts is illustrative.

The local migration entry point is `import_2027.migrate(db, actor, day=None, minutes=None)`.
Use a dedicated SQLite connection with no other writers, the authorised local
operator ID and a verified consistent backup. The import is separate from D1
schema migrations. It removes Belgium and Finland and their dedicated history.
It temporarily drops five deletion guards inside the transaction and restores
their original definitions before commit. Any failed check rolls back the batch.
Restore the backup with writers stopped for recovery.

No date means only the private feature and catalogue import runs. A date adds
the date-only draft programme and nine directly linked start-only schedules.
A confirmed duration additionally creates 81 draft programme slots. These
steps can run successively. Existing editorial heads are never replaced on rerun.
Do not enable publication until venue geometry and location associations have
been reviewed. The supplied addresses are textual and the original provisional
points are retained. Czechia and Italy lack venues. Czechia and Ireland lack
readers. Cover and portrait permissions need separate review.
