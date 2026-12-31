"""Verify the Book Readings style migration on an in-memory local ELN snapshot."""
import json
import sqlite3
import sys
from pathlib import Path
from history import PROJECT, migrate, require

SQL = Path("migrations/0333_book_readings.sql").read_text()


def check(source):
    """Rehearse the programme migration, exact style change and idempotent replay."""
    db = sqlite3.connect(":memory:")
    with sqlite3.connect(Path(source).resolve().as_uri() + "?mode=ro", uri=True) as original:
        original.backup(db)
    migrate(db)
    # The public read-only archive must agree with the concrete programme before rollout.
    for edition in json.loads(Path("src/lib/server/eventSite/legacy.json").read_text()):
        if edition["project"] != PROJECT:
            continue
        times = db.execute("""SELECT DISTINCT datetime(i.startUtc,'unixepoch','+8 hours')
            FROM eventInstant i JOIN eventPublic p ON p.id=i.id JOIN eventFeature ef ON ef.eventId=i.id
            JOIN feature f ON f.id=ef.featureId WHERE f.layerId=? ORDER BY 1""", (edition["layer"],))
        require([row[0] for row in times] == [
            f"{edition['date']} {start}:00" for start in edition["times"]
        ], edition["layer"])
    others = "SELECT * FROM project WHERE id!=? ORDER BY id"
    before = db.execute(others, (PROJECT,)).fetchall()
    previous = db.execute("SELECT currentRevisionId FROM projectRevisionHead WHERE projectId=?", (PROJECT,)).fetchone()[0]
    db.executescript("BEGIN IMMEDIATE;" + SQL + "COMMIT;")
    require(db.execute(others, (PROJECT,)).fetchall() == before, "Unrelated project changed")
    row = db.execute("""SELECT p.cardStyleCode,r.previousRevisionId,json_extract(r.content,'$.record.cardStyleCode')
        FROM project p JOIN projectRevisionHead h ON h.projectId=p.id
        JOIN projectRevision r ON r.id=h.currentRevisionId WHERE p.id=?""", (PROJECT,)).fetchone()
    if previous == "eln-book-readings-v1":
        require(row[0] == row[2] == "book-readings" and row[1] != previous, row)
    else:
        require(row == ("book-readings", previous, "book-readings"), row)
    counts = db.execute("""SELECT count(DISTINCT f.id),count(*) FROM feature f JOIN eventFeature ef ON ef.featureId=f.id
        JOIN eventPublic pub ON pub.id=ef.eventId JOIN eventInstant i ON i.id=ef.eventId
        JOIN layer l ON f.layerId=l.id WHERE f.projectId=? AND f.featureType='reading'
        AND json_extract(l.metadata,'$.cardStyleCode') IS NULL AND i.endUtc-i.startUtc=600""",(PROJECT,)).fetchone()
    require(counts == (37,332), counts)
    changes = db.total_changes
    db.executescript("BEGIN IMMEDIATE;" + SQL + "COMMIT;")
    require(db.total_changes == changes, "Replay changed data")
    require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Broken foreign keys")
    print("Verified 37 readings, 332 public slots, parent revision, isolated change and replay")


if __name__ == "__main__":
    check(sys.argv[1])
