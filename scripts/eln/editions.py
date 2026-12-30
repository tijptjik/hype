"""ELN annual import. Dry-run by default. Rehearsal writes only to disposable copies."""

import argparse
from datetime import date as local_date, timedelta
import json
import re
from pathlib import Path
import sqlite3
import tempfile

PROJECT = "vGBvWfSZNELM"
DATA = Path(__file__).parent / "data"
# Dates are sourced separately from the confirmed nine starts. Duration is unknown.
EDITIONS = {
    2024: ("lvWu_dCwiVZt", "2024-11-16"),
    2025: ("0bf1RYWdpaAt", "2025-09-17"),
    2026: ("vli8hfmD-XEZ", "2026-02-27"),
    2027: ("zJJawV9ay56p", "2027-02-20"),
}


def clock(minutes):
    return f"{minutes // 60:02}:{minutes % 60:02}"


def counts(db):
    return {
        table: db.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
        for table in (
            "feature",
            "featureLocation",
            "layer",
            "event",
            "eventSchedule",
            "eventRevision",
            "programmeLayer",
        )
    }


def migrate(db, apply=False):
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("BEGIN")
    before = counts(db)
    books = {
        r["id"]: r for r in json.loads((DATA / "backfill.json").read_text())["books"]
    }
    nominations = {
        r["featureId"]: r["country"]
        for r in json.loads((DATA / "2027/manifest.json").read_text())["records"]
    }
    venues = {
        key
        for v in json.loads((DATA / "venue-names.json").read_text())["venues"]
        for key in v["featureIds"]
    }
    assert db.execute("SELECT id FROM project WHERE code='eln'").fetchall() == [
        (PROJECT,)
    ]
    changes = []

    def append(kind, key, content):
        table = "event" if kind == "event" else "eventSchedule"
        row = db.execute(
            f"SELECT revisionId,content FROM {table} WHERE id=? AND projectId=?",
            (key, PROJECT),
        ).fetchone()
        previous = None
        if row:
            previous, raw = row
            prior = json.loads(raw)
            # Only upgrade untouched snapshots produced by the earlier importer.
            if (
                previous != "initial-" + key
                or not db.execute(
                    "SELECT 1 FROM eventRevision WHERE id=? AND changeSetId=?",
                    (previous, "import-" + key),
                ).fetchone()
                or (kind == "event" and prior.get("dateOnly"))
                or (kind == "schedule" and prior.get("programmeId"))
            ):
                print(key, "existing head retained")
                return
            fields = (
                ("dateOnly", "start", "end")
                if kind == "event"
                else ("programmeId", "starts", "exceptions")
            )
            content = {**prior, **{k: content[k] for k in fields}}
        prefix = "upgrade-" if previous else "import-"
        changes.append((key, kind))
        db.execute(
            "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?, 'eln-import','migration','ELN edition import',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
            (prefix + key,),
        )
        db.execute(
            "INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content) VALUES(?,?,?,?,?,?,?)",
            (
                ("linked-" if previous else "initial-") + key,
                PROJECT,
                kind,
                key,
                previous,
                prefix + key,
                json.dumps(content),
            ),
        )

    for year, (layer, date) in EDITIONS.items():
        info = db.execute(
            """SELECT i.name,i.description,l.isPublished,l.isArchived FROM layer l JOIN layerI18n i ON i.layerId=l.id AND i.locale='en'
          WHERE l.projectId=? AND l.id=? AND l.memberType='feature'""",
            (PROJECT, layer),
        ).fetchone()
        if not info or not info[0].startswith(str(year)):
            print(year, "missing or mismatched layer")
            continue
        stops = db.execute(
            """SELECT f.id,i.title,f.isPublished,f.isDraft,f.isArchived,fl.locationId FROM feature f LEFT JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
         LEFT JOIN featureLocation fl ON fl.featureId=f.id WHERE f.layerId=? AND f.projectId=? ORDER BY f.id""",
            (layer, PROJECT),
        ).fetchall()
        print(year, len(stops), "Asia/Hong_Kong", date or "no verified date or times")
        expected = (
            {f"elnBook{i:05}" for i in range(1, 12)}
            if year == 2026
            else set(nominations)
            if year == 2027
            else {k for k in books if k.startswith(f"eln{year}")}
        )
        for key in sorted(expected - {s[0] for s in stops}):
            print(year, key, "missing participant")
        confirmed = []
        for key, title, published, draft, archived, location in stops:
            state = (
                "archived"
                if archived
                else "draft"
                if draft or not published
                else "published"
            )
            if key in ("eln2027Slot01", "eln2027Slot03"):
                label = "withdrawn"
            elif key not in expected:
                label = "unmatched"
            elif year == 2027:
                label = nominations[key] + " participant"
                if title in (
                    "France",
                    "Hungary",
                    "Italy",
                    "Ireland",
                    "The Netherlands",
                    "Spain",
                    "Ukraine",
                ):
                    label += " (placeholder)"
                elif title and not archived:
                    confirmed.append((key, title))
            elif (
                key not in venues
                or not title
                or (key in books and books[key]["title"].casefold() != title.casefold())
            ):
                label = "ambiguous title or venue"
            else:
                label = "confirmed"
                if state == "published":
                    confirmed.append((key, title))
            print(year, key, state, label, location or "no current Location binding")
        if year == 2027:
            print(
                year,
                "Belgium and Finland withdrawn. Preserve any existing overrides and publication states.",
            )
            if len(confirmed) != 9:
                print(year, "awaiting reconciled draft Features")
                continue
        if not date or not confirmed or info[3]:
            continue
        # Match existing editions by layer or year. Never replace unrelated editorial heads.
        programme = f"eln-{year}"
        matches = db.execute(
            """SELECT id FROM event WHERE projectId=? AND type='programme' AND
         (id=? OR substr(start,1,4)=? OR id IN (SELECT programmeId FROM programmeLayer WHERE layerId=?))""",
            (PROJECT, programme, str(year), layer),
        ).fetchall()
        if matches and (
            matches != [(programme,)]
            or not db.execute(
                "SELECT 1 FROM programmeLayer WHERE programmeId=? AND layerId=?",
                (programme, layer),
            ).fetchone()
        ):
            print(year, "ambiguous programme", matches)
            continue
        append(
            "event",
            programme,
            dict(
                type="programme",
                status="published" if info[2] and year != 2027 else "draft",
                featureIds=[],
                programmeLayerIds=[layer],
                locationIds=[],
                layerIds=[],
                permissions={},
                properties={},
                parentId=None,
                exclusive=None,
                capacity=None,
                expectedAmount=None,
                collectedAmount=None,
                source=None,
                translations={
                    "en": {
                        "title": f"European Literature Night {year}",
                        "description": info[1] or "",
                    }
                },
                dateOnly=True,
                start=date + "T00:00",
                end=(local_date.fromisoformat(date) + timedelta(days=1)).isoformat()
                + "T00:00",
            ),
        )
        if db.execute(
            "SELECT displayMode FROM layer WHERE id=?", (layer,)
        ).fetchone() == ("standard",):
            revision = "timed-" + layer
            (old,) = db.execute(
                "SELECT currentRevisionId FROM layerRevisionHead WHERE layerId=?",
                (layer,),
            ).fetchone()
            db.execute(
                "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?,'eln-import','migration','Enable edition timetable',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
                (revision,),
            )
            db.execute(
                "INSERT INTO layerRevisionWrite VALUES(?,?,?,?)",
                (layer, revision, revision, old),
            )
            db.execute("UPDATE layer SET displayMode='time' WHERE id=?", (layer,))
            db.execute(
                """INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
             SELECT ?,layerId,id,?,json_set(content,'$.record.memberType','feature','$.record.displayMode','time') FROM layerRevision WHERE id=?""",
                (revision, revision, old),
            )
            db.execute(
                "UPDATE layerRevisionHead SET currentRevisionId=?, generation=generation+1 WHERE layerId=? AND currentRevisionId=?",
                (revision, layer, old),
            )
            db.execute(
                "DELETE FROM layerRevisionWrite WHERE layerId=? AND token=?",
                (layer, revision),
            )
        starts = [
            dict(
                key=f"reading-{i}", day=date, start=date + "T" + clock(18 * 60 + i * 30)
            )
            for i in range(9)
        ]
        for key, title in confirmed:
            existing = db.execute(
                """SELECT s.id FROM eventSchedule s,json_each(s.content,'$.featureIds') j WHERE s.projectId=? AND j.value=? AND json_extract(s.content,'$.purpose')='event'""",
                (PROJECT, key),
            ).fetchall()
            if existing and existing != [("reading-" + key,)]:
                print(year, key, "ambiguous schedule retained", existing)
                continue
            append(
                "schedule",
                "reading-" + key,
                dict(
                    purpose="event",
                    active=True,
                    publish=year != 2027,
                    exclusive=None,
                    capacity=None,
                    permissions={},
                    translations={"en": {"title": title}},
                    featureIds=[key],
                    rules=[],
                    holidays=[],
                    programmeId=programme,
                    starts=starts,
                    exceptions={},
                ),
            )
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
    assert not db.execute(
        "SELECT programmeId,layerId FROM programmeLayer GROUP BY 1,2 HAVING count(*)>1"
    ).fetchall()
    print("before", before, "after", counts(db), "changes", len(changes))
    if apply:
        db.commit()
    else:
        db.rollback()
    return changes


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("database", type=Path)
    parser.add_argument("--rehearse", action="store_true")
    args = parser.parse_args()
    with (
        sqlite3.connect(
            args.database.resolve().as_uri() + "?mode=ro", uri=True
        ) as source,
        tempfile.TemporaryDirectory() as tmp,
    ):
        db = sqlite3.connect(Path(tmp) / "copy.sqlite")
        source.backup(db)
        original = counts(db)
        saved = db.execute(
            "SELECT id,revisionId,content FROM event WHERE parentId='eln-2027' ORDER BY id"
        ).fetchall()

        # Existing editorial publication may have advanced since the draft import.
        def snapshot_2027():
            return db.execute(
                """SELECT id,revisionId,content FROM event WHERE id='eln-2027'
                   UNION ALL SELECT id,revisionId,content FROM eventSchedule
                   WHERE programmeId='eln-2027' ORDER BY 1"""
            ).fetchall()

        annual = snapshot_2027()
        public_2027 = db.execute(
            "SELECT count(DISTINCT featureId) FROM programmeStop WHERE programmeId='eln-2027'"
        ).fetchone()[0]
        planned = migrate(db)
        assert counts(db) == original
        if args.rehearse:
            first = migrate(db, True)
            second = migrate(db, True)
            assert first == planned
            assert not second
            print(
                "starts",
                db.execute(
                    """SELECT programmeId,sum(json_array_length(s.content,'$.starts')) FROM eventSchedule s WHERE s.id LIKE 'reading-%' GROUP BY 1"""
                ).fetchall(),
            )
            visible = db.execute(
                """SELECT pl.programmeId,count(distinct f.id) FROM programmeLayer pl JOIN eventPublic e ON e.id=pl.programmeId JOIN timedFeature f ON f.layerId=pl.layerId GROUP BY 1 ORDER BY 1"""
            ).fetchall()
            assert (
                saved
                == db.execute(
                    "SELECT id,revisionId,content FROM event WHERE parentId='eln-2027' ORDER BY id"
                ).fetchall()
            )
            if saved:
                assert annual == snapshot_2027()
                assert db.execute(
                    "SELECT count(*) FROM eventSchedule WHERE programmeId='eln-2027' AND json_array_length(content,'$.starts')=9"
                ).fetchone() == (9,)
                print(
                    "Preserved", len(saved), "existing overrides and publication states"
                )
            print("public", visible)
            remote = (
                Path("src/lib/api/event.remote.ts")
                .read_text()
                .split("export const editionTimetables =", 1)[1]
            )
            sql = re.search(r"\.prepare\(`([^`]+)`", remote).group(1)
            stops = db.execute(sql, (PROJECT,)).fetchall()
            assert len(stops) == 28 + public_2027
            assert len({s[4] for s in stops}) == 28 + public_2027
            assert sum(s[0] == "eln-2027" for s in stops) == public_2027
            db.execute("BEGIN")
            db.execute(
                """INSERT INTO layerRevisionWrite SELECT layerId,'hide-test','hide-test',currentRevisionId FROM layerRevisionHead WHERE layerId=?""",
                (EDITIONS[2027][0],),
            )
            db.execute(
                "UPDATE layer SET isPublished=0 WHERE id=?", (EDITIONS[2027][0],)
            )
            assert len(db.execute(sql, (PROJECT,)).fetchall()) == 28
            if saved:
                assert annual == snapshot_2027()
            db.rollback()
            print("PASS edition query, distinct annual stops and hidden drafts")
            assert [r for r in visible if r[0] != "eln-2027"] == [
                ("eln-2024", 4),
                ("eln-2025", 13),
                ("eln-2026", 11),
            ]
            assert db.execute(
                """SELECT count(*) FROM eventSchedule s WHERE s.id LIKE 'reading-%' AND programmeId IN ('eln-2024','eln-2025','eln-2026') AND json_array_length(content,'$.starts')=9 AND substr(json_extract(content,'$.starts[8].start'),12)='22:00' AND json_extract(content,'$.starts[8].end') IS NULL"""
            ).fetchone() == (28,)
            db.execute("BEGIN")
            db.execute("DELETE FROM programmeLayer WHERE programmeId='eln-2025'")
            changed = db.execute(sql, (PROJECT,)).fetchall()
            assert len(changed) == len(stops) and all(
                row[6] is None for row in changed if row[0] == "eln-2025"
            )
            db.rollback()
            print(
                "PASS nine start-only readings per stop, lineup independent of presentation"
            )
            source.backup(db)
            assert (
                counts(db) == original
                and not db.execute("PRAGMA foreign_key_check").fetchall()
            )
            print("PASS rollback and idempotence")
