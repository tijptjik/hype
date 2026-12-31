"""Rehearse the ELN migration on disposable copies of a supplied local snapshot."""

import sqlite3
import sys
from pathlib import Path
from history import CHANGE, LINKS, PROJECT, migrate, require


def snapshot(db):
    return [
        db.execute(query).fetchall()
        for query in (
            "SELECT id,content,revisionId FROM event WHERE id='eln-2027' OR parentId='eln-2027' ORDER BY id",
            "SELECT id,content,revisionId FROM eventSchedule WHERE programmeId='eln-2027' ORDER BY id",
            "SELECT * FROM featureVenueArea ORDER BY featureId,areaId",
            "SELECT * FROM featureI18n WHERE featureId LIKE 'eln%' ORDER BY featureId,locale",
            "SELECT * FROM featureLocation WHERE featureId LIKE 'eln%' ORDER BY featureId",
            """SELECT f.id,p.imageId,p.imageRevisionId,p.position,p.intent FROM feature f JOIN featureRevisionImage p
            ON p.featureRevisionId=f.currentRevisionId WHERE f.projectId='vGBvWfSZNELM' ORDER BY f.id,p.position""",
        )
    ]


def verify(db):
    before = snapshot(db)
    require(migrate(db), "Expected an unmigrated copy")
    after = snapshot(db)
    require(set(before[4]) <= set(after[4]), "Existing links changed")
    require(
        before[:4] + before[5:] == after[:4] + after[5:],
        "Programme, Area, translation or gallery changed",
    )
    for year, stops, slots in [
        (2024, 4, 6),
        (2025, 13, 9),
        (2026, 11, 10),
        (2027, 9, 9),
    ]:
        key = f"eln-{year}"
        bounds = {
            2024: ("2024-11-16T15:30", "2024-11-16T18:30"),
            2025: ("2025-09-17T18:00", "2025-09-17T22:30"),
            2026: ("2026-02-27T18:00", "2026-02-27T22:40"),
            2027: ("2027-02-20T18:00", "2027-02-20T22:10"),
        }[year]
        require(
            db.execute("SELECT start,end FROM event WHERE id=?", (key,)).fetchone()
            == bounds,
            "Programme span changed: " + key,
        )
        starts = db.execute(
            "SELECT DISTINCT unixepoch(start)-unixepoch(?) FROM event WHERE parentId=? ORDER BY 1",
            (bounds[0], key),
        ).fetchall()
        require(
            starts == [(i * 1800,) for i in range(slots)], "Unexpected starts: " + key
        )
        result = db.execute(
            """SELECT count(*),count(DISTINCT s.featureId),count(DISTINCT e.start)
            FROM programmeStop s JOIN timedFeature f ON f.id=s.featureId
            JOIN event e ON e.scheduleId=s.scheduleId AND e.parentId=s.programmeId
            JOIN eventFeature ef ON ef.eventId=e.id AND ef.featureId=f.id
            JOIN eventPublic p ON p.id=e.id JOIN eventInstant i ON i.id=e.id
            WHERE s.programmeId=? AND e.projectId=? AND i.startUtc=unixepoch(e.start||'+08:00')
            AND i.endUtc=unixepoch(e.end||'+08:00') AND i.endUtc-i.startUtc=600""",
            (key, PROJECT),
        ).fetchone()
        require(result == (stops * slots, stops, slots), f"{key}: {result}")
        print(key, result)
    for fid, (_, venue, _) in LINKS.items():
        require(
            db.execute(
                """SELECT 1 FROM feature f JOIN featureLocation l ON f.id=l.featureId
            JOIN featureRevision r ON r.id=f.currentRevisionId
            JOIN featureSpatial s ON s.featureId=f.id
            JOIN featureLocationHistory h ON h.featureId=f.id AND h.version=l.version
            WHERE f.id=? AND l.locationId=? AND r.changeSetId=? AND h.geometry=f.geometry
            AND json_extract(r.content,'$.placement.location.associationVersion')=l.version
            AND f.localLocationBrands IS NULL AND json_type(r.content,'$.detachedBrands')='null'
            AND json_extract(r.content,'$.placement.geometry')=f.geometry
            AND s.longitude=json_extract(f.geometry,'$.coordinates[0]')
            AND s.latitude=json_extract(f.geometry,'$.coordinates[1]')""",
                (fid, venue, CHANGE),
            ).fetchone(),
            fid,
        )
    changes = db.total_changes
    require(not migrate(db) and db.total_changes == changes, "Replay changed rows")
    require(
        db.execute("PRAGMA integrity_check").fetchall() == [("ok",)],
        "Integrity failure",
    )
    require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Invalid references")
    print("Integrity, preservation and replay passed")


if __name__ == "__main__":
    db = sqlite3.connect(":memory:")
    with sqlite3.connect(
        Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True
    ) as source:
        source.backup(db)
    db.execute("""CREATE TEMP TRIGGER reject_last BEFORE INSERT ON featureLocation
        WHEN new.featureId='eln2027Slot07' BEGIN SELECT raise(ABORT,'rollback probe'); END""")
    before = snapshot(db)
    try:
        migrate(db)
    except sqlite3.IntegrityError as exc:
        require(str(exc) == "rollback probe", exc)
    else:
        raise ValueError("Missing rollback probe")
    require(
        before == snapshot(db)
        and not db.execute("SELECT 1 FROM event WHERE id='eln-2024'").fetchone(),
        "Incomplete rollback",
    )
    db.execute("DROP TRIGGER reject_last")
    verify(db)
