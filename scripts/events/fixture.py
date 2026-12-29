"""Prepare a disposable, private Event persona from the read-only local Hype mirror."""

from pathlib import Path
import sqlite3
import tempfile

root = Path(tempfile.mkdtemp(prefix="hype-event-")) / "v3"
state = Path(".wrangler/state/v3")
sources = list(state.glob("d1/*/" + "?" * 64 + ".sqlite"))
if len(sources) != 1:
    raise RuntimeError("Expected one local Hype D1 database")
for source in [sources[0], sources[0].with_name("metadata.sqlite")]:
    target = root / source.relative_to(state)
    target.parent.mkdir(parents=True, exist_ok=True)
    with (
        sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as db,
        sqlite3.connect(target) as copy,
    ):
        db.backup(copy)
        if source.name != "metadata.sqlite":
            copy.execute("PRAGMA foreign_keys=ON")
            if not copy.execute(
                "SELECT 1 FROM sqlite_schema WHERE name='eventRevision'"
            ).fetchone():
                copy.executescript(
                    Path("migrations/0285_project_events.sql").read_text()
                )
            checks = {
                286: "SELECT 1 FROM sqlite_schema WHERE name='eventLayer'",
                287: "SELECT 1 FROM project WHERE id='hypeIndex001'",
                288: "SELECT 1 FROM sqlite_schema WHERE name='eventPlacement'",
                289: "SELECT 1 FROM sqlite_schema WHERE name='programmeLayer'",
                290: "SELECT 1 FROM revisionChangeSet WHERE id='breadline-donor-time-v1'",
            }
            checks[291] = (
                "SELECT 1 FROM sqlite_schema WHERE name='index_revision_owner'"
            )
            checks[292] = "SELECT 1 FROM sqlite_schema WHERE name='eventInstant'"
            checks[293] = "SELECT 1 FROM sqlite_schema WHERE name='programmeStop'"
            checks[294] = (
                "SELECT 1 FROM sqlite_schema WHERE name='registrationPromotion'"
            )
            checks[295] = (
                "SELECT 1 FROM sqlite_schema WHERE name='registration_schedule_scope'"
            )
            checks[298] = "SELECT 1 FROM sqlite_schema WHERE name='event_identity_guard'"
            for number, check in checks.items():
                if not copy.execute(check).fetchone():
                    migration = next(Path("migrations").glob(f"{number:04}_*.sql"))
                    copy.executescript(migration.read_text())
            print(
                "venues",
                copy.execute("SELECT count(*) FROM eventVenue").fetchone(),
                "FK",
                copy.execute("PRAGMA foreign_key_check").fetchmany(3),
            )
            copy.execute("SELECT * FROM eventClaimable LIMIT 1").fetchall()
print(root)
