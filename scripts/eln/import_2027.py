"""One-shot ELN import after 0293. CLI rehearses exclusively in memory.

Supply an accountable user ID for registry attribution. Only use an organiser-confirmed
date. The organiser confirmed ten minutes per reading.
"""

import argparse
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import json
from pathlib import Path
import sqlite3

if __package__:
    from .catalogue import HOST, host_option, set_host
else:
    from catalogue import HOST, host_option, set_host

DATA = Path(__file__).parent / "data"
PROJECT, LAYER = "vGBvWfSZNELM", "zJJawV9ay56p"
PROGRAMME = "eln-2027"
# Organiser confirmation, in Asia/Hong_Kong wall time.
EDITION_DAY = "2027-02-20"
READING_MINUTES = 10
TOKEN = "eln-2027-books-v1"
COUNTRY = "j608565AMXfN"
RULE = dict(base="feature", conditions=[], registry=dict(id=TOKEN, version=1))
FIELDS = {
    "bookTitle": "Book title",
    "publisher": "Publisher",
    "translator": "Translator",
    "language": "Edition language",
}
HOSTS = {
    "FR": "Alliance Francaise",  # Existing option before the 0317 spelling correction.
    "CZ": "Consulate General of Czechia",
    "DE": "Goethe-Institut Hongkong",
    "HU": "Consulate General of Hungary in Hong Kong",
    "IE": "Consulate General of Ireland in Hong Kong",
    "IT": "Italian Cultural Institute of Hong Kong",
    "NL": "Consulate General of the Netherlands in Hong Kong",
    "ES": "Consulate General of Spain in Hong Kong and Macao",
    "UA": "The Ukrainian Society of Hong Kong",
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def head(db, table, owner, key):
    old, raw = db.execute(
        f"SELECT r.id,r.content FROM {table}RevisionHead h JOIN {table}Revision r "
        f"ON r.id=h.currentRevisionId WHERE h.{owner}=?",
        (key,),
    ).fetchone()
    return old, json.loads(raw)


def catalogue(db):
    """Append catalogue and owner revisions together with their projections."""
    catalog_id, catalog = head(db, "propertyCatalog", "resourceId", PROJECT)
    project_id, project = head(db, "project", "projectId", PROJECT)
    layer_id, layer = head(db, "layer", "layerId", LAYER)
    db.execute(
        "INSERT INTO propertyCatalogRevisionWrite VALUES('project',?,?)",
        (PROJECT, TOKEN),
    )
    for table, key, old in (
        ("project", PROJECT, project_id),
        ("layer", LAYER, layer_id),
    ):
        db.execute(
            f"INSERT INTO {table}RevisionWrite VALUES(?,?,?,?)",
            (key, TOKEN, TOKEN, old),
        )
    # The legacy numeric year cannot carry source precision. Leave publication
    # dates and edition URLs in the source workbook, outside the active catalogue.
    for label in HOSTS.values():
        host_option(db, catalog, label)
    rank = max(p["rank"] for p in project["properties"].values())
    for name, label in FIELDS.items():
        pid = "eln_" + name
        component = "InputField"
        record = dict(
            catalog["eln_awards"]["record"],
            key=name,
            component=component,
            isDefaultEnabled=False,
            isUserContributable=False,
        )
        require(not any(v["record"]["key"] == name for v in catalog.values()), name)
        db.execute(
            f"INSERT INTO property(id,{','.join(record)}) VALUES(?{',?' * len(record)})",
            (pid, *record.values()),
        )
        db.execute(
            "INSERT INTO propertyI18n(propertyId,locale,label,labelGen,placeholder,placeholderGen) VALUES(?,'en',?,0,'',0)",
            (pid, label),
        )
        catalog[pid] = dict(
            record=record,
            values={},
            i18n=dict(
                en=dict(
                    label=label, labelGen=False, placeholder="", placeholderGen=False
                )
            ),
        )
        rank += 1
        db.execute(
            "INSERT INTO projectProperty VALUES(?,?,?,1,0)", (PROJECT, pid, rank)
        )
        project["properties"][pid] = dict(
            rank=rank, isEnabled=True, isDefaultEnabled=False
        )
        db.execute("INSERT INTO layerProperty VALUES(?,?,1,0)", (LAYER, pid))
        layer["properties"][pid] = dict(isVisible=True, isUserContributable=False)
    db.execute(
        "INSERT INTO propertyCatalogRevision VALUES(?,'project',?,?,?,?)",
        (TOKEN, PROJECT, catalog_id, TOKEN, json.dumps(catalog)),
    )
    db.execute(
        "UPDATE propertyCatalogRevisionHead SET currentRevisionId=?,generation=generation+1 WHERE scope='project' AND resourceId=?",
        (TOKEN, PROJECT),
    )
    db.execute("DELETE FROM propertyCatalogRevisionWrite WHERE token=?", (TOKEN,))
    mode = "time"
    layer["record"].update(memberType="feature", displayMode=mode)
    db.execute("UPDATE layer SET displayMode=? WHERE id=?", (mode, LAYER))
    for table, key, old, data in (
        ("project", PROJECT, project_id, project),
        ("layer", LAYER, layer_id, layer),
    ):
        db.execute(
            f"INSERT INTO {table}Revision(id,{table}Id,previousRevisionId,changeSetId,content) VALUES(?,?,?,?,?)",
            (TOKEN, key, old, TOKEN, json.dumps(data)),
        )
        db.execute(
            f"UPDATE {table}RevisionHead SET currentRevisionId=?,generation=generation+1 WHERE {table}Id=?",
            (TOKEN, key),
        )
        db.execute(f"DELETE FROM {table}RevisionWrite WHERE token=?", (TOKEN,))
    return {v["record"]["key"]: (pid, v) for pid, v in catalog.items()}


def naming(db, actor, org):
    definition = json.loads(Path(__file__).with_name("reading-name.json").read_text())
    db.execute("INSERT INTO displayTemplate VALUES(?,?,?,1)", (TOKEN, org, TOKEN))
    db.execute(
        "INSERT INTO displayTemplateRevision VALUES(?,1,?,?,datetime('now'))",
        (TOKEN, json.dumps(definition), actor),
    )
    rules = json.dumps(dict(object=RULE, place=RULE))
    db.execute(
        "INSERT INTO featureIntentPolicy(scopeType,scopeId,actorId,namingRules) VALUES('layer',?,?,?)",
        (LAYER, actor, rules),
    )
    db.execute(
        "INSERT INTO featureIntentPolicyRevision(id,scopeType,scopeId,actorId,namingRules,version) VALUES(?,'layer',?,?,?,1)",
        (TOKEN, LAYER, actor, rules),
    )


def stop(db, row, fields, prior):
    fid, book, speaker, venue = (
        row[k] for k in ("featureId", "book", "speaker", "venue")
    )
    old, raw, state, seq = db.execute(
        """
        SELECT r.id,r.content,r.recordState,f.revisionVersion FROM feature f
        JOIN featureRevision r ON r.id=f.currentRevisionId
        WHERE f.id=? AND f.projectId=? AND f.layerId=? AND NOT f.isPublished
        AND NOT coalesce(f.localIsPublished,0) AND NOT f.isArchived AND NOT f.isPendingReview
        AND f.nameTemplate IS NULL""",
        (fid, PROJECT, LAYER),
    ).fetchone()
    content = json.loads(raw)
    props = content["properties"]
    country = props[COUNTRY]["selection"]["definition"]["selectedOption"]
    require(country["translations"]["en"]["value"] == row["country"], fid)
    db.execute("INSERT INTO featureRevisionWriteScope VALUES(?,?)", (fid, TOKEN))
    label = HOSTS.get(row["countryCode"])
    if label:
        set_host(db, {HOST: fields["host"][1]}, props, label)
        db.execute(
            "INSERT INTO featureProperty(featureId,propertyId,propertyValueId) VALUES(?,?,?) ON CONFLICT(featureId,propertyId) DO UPDATE SET propertyValueId=excluded.propertyValueId WHERE featureProperty.propertyValueId IS NULL",
            (fid, HOST, props[HOST]["selection"]["propertyValueId"]),
        )
    values = dict(
        bookTitle=book["title"],
        language="English",
        # Pre-0301 only. Use the original credits, never create duplicate reader definitions.
        performer=speaker["name"],
        performerBio=speaker["bio"],
    )
    for key in (
        "author",
        "authorBio",
        "synopsis",
        "publisher",
        "translator",
        "isbn",
        "awards",
    ):
        values[key] = book.get(key)
    if row["countryCode"] == "FR" and book["title"] == "Jacaranda":
        for edition in book.get("otherEditions", []):
            if edition.get("isbn") == "9781784746063" and edition.get("language") == "en":
                values["translator"] = edition["translator"]
    for key, value in values.items():
        if not value:
            continue
        pid, entry = fields[key]
        record = entry["record"]
        translated = record["isTranslatable"]
        existing = props.get(pid)
        if existing:
            current = (
                existing["translations"].get("en", {}).get("value")
                if translated
                else existing["selection"]["value"]
            )
            baseline = prior.get(key)
            if current == value or current != baseline:
                continue
        definition = {
            k: v
            for k, v in record.items()
            if k
            not in (
                "scope",
                "organisationId",
                "hubId",
                "projectId",
                "isUserContributable",
                "isDefaultEnabled",
            )
        }
        definition.update(
            labels={
                k: dict(value=v["label"], generated=v["labelGen"])
                for k, v in entry["i18n"].items()
            },
            selectedOption=None,
        )
        scalar = None if translated else value
        props[pid] = dict(
            selection=dict(
                propertyValueId=None,
                value=scalar,
                valueJson=None,
                definition=definition,
            ),
            translations=existing["translations"] if existing else {},
        )
        db.execute(
            "INSERT INTO featureProperty(featureId,propertyId,value) VALUES(?,?,?) ON CONFLICT(featureId,propertyId) DO UPDATE SET value=excluded.value",
            (fid, pid, scalar),
        )
        if translated:
            props[pid]["translations"]["en"] = dict(value=value, generated=False)
            db.execute(
                "INSERT INTO featurePropertyI18n(featureId,propertyId,locale,value,valueGen) VALUES(?,?,'en',?,0) ON CONFLICT(featureId,propertyId,locale) DO UPDATE SET value=excluded.value,valueGen=0",
                (fid, pid, value),
            )
    # Replace only the old unresolved backfill address. Preserve the legacy
    # evidence, geometry and any manually linked Location for separate review.
    address = content["translations"]["en"]["address"]
    meta = content["placement"]["addressMeta"]
    source = (meta or {}).get("address", {}).get("source", {})
    if (
        address["value"] == "Wyndham Social, G/F, 33 Wyndham Street, Central"
        and not content["placement"]["location"]
        and source.get("status") == "unresolved"
        and source.get("fallbackDisplay", {}).get("en")
        == "Wyndham Social, 33 Wyndham St, Central"
    ):
        display = (
            ", ".join(filter(None, (venue["name"], venue["room"], venue["address"])))
            or None
        )
        address.update(value=display, generated=False)
        if display:
            source["fallbackDisplay"]["en"] = display
        else:
            del source["fallbackDisplay"]["en"]
        db.execute(
            "UPDATE feature SET addressMeta=? WHERE id=?", (json.dumps(meta), fid)
        )
        db.execute(
            "UPDATE featureI18n SET displayAddress=?,displayAddressGen=0 WHERE featureId=? AND locale='en'",
            (display, fid),
        )
    template = dict(rule=RULE)
    content["profile"]["nameTemplate"] = template
    db.execute(
        "UPDATE feature SET nameTemplate=? WHERE id=?", (json.dumps(template), fid)
    )
    for locale in content["translations"]:
        rendered = book["title"]
        db.execute(
            "INSERT INTO featureDisplayTemplateOutput VALUES(?,?,?,1,?)",
            (fid, locale, TOKEN, rendered),
        )
    revision = TOKEN + "-" + fid
    db.execute(
        "INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence) VALUES(?,?,?,?,?,?,?)",
        (revision, fid, old, TOKEN, json.dumps(content), state, seq + 1),
    )
    db.execute(
        "INSERT INTO featureRevisionImage SELECT ?,imageId,imageRevisionId,position,intent FROM featureRevisionImage WHERE featureRevisionId=?",
        (revision, old),
    )
    db.execute(
        "UPDATE feature SET currentRevisionId=?,revisionVersion=revisionVersion+1 WHERE id=?",
        (revision, fid),
    )
    db.execute("DELETE FROM featureRevisionWriteScope WHERE featureId=?", (fid,))
    return db.execute(
        "SELECT title FROM featureI18n WHERE featureId=? AND locale='en'", (fid,)
    ).fetchone()[0]


def withdraw(db, fid, country):
    """Purge only the two mistaken imports and exclusively owned history."""
    require(
        (fid, country) in (("eln2027Slot01", "Belgium"), ("eln2027Slot03", "Finland")),
        fid,
    )
    raw, seq = db.execute(
        """
        SELECT r.content,f.revisionVersion FROM feature f
        JOIN featureRevision r ON r.id=f.currentRevisionId
        JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
        WHERE f.id=? AND f.layerId=? AND f.projectId=? AND i.title=?
        AND NOT f.isPublished AND NOT f.isArchived AND NOT f.isPendingReview
        AND NOT coalesce(f.localIsPublished,0) AND NOT f.isDraft
        AND NOT EXISTS(SELECT 1 FROM featureLocation WHERE featureId=f.id)
        AND NOT EXISTS(SELECT 1 FROM eventFeature WHERE featureId=f.id)
        """,
        (fid, LAYER, PROJECT, country),
    ).fetchone()
    content = json.loads(raw)
    props = content["properties"]
    require(
        set(props) in ({COUNTRY}, {COUNTRY, "eln_nominationStatus"})
        and not content["gallery"]["order"]
        and props[COUNTRY]["selection"]["definition"]["selectedOption"]["translations"][
            "en"
        ]["value"]
        == country
        and (
            "eln_nominationStatus" not in props
            or props["eln_nominationStatus"]["selection"]["value"]
            == "Book and performer to be confirmed; Wyndham Social is provisional."
        ),
        fid,
    )
    require(
        not content["translations"]["en"]["description"]["value"]
        and not content["profile"].get("nameTemplate"),
        fid,
    )
    require(seq == 2, "Unexpected placeholder history")
    for table in (
        "task",
        "userFeature",
        "featureImage",
        "featureDisplayTemplateOutput",
    ):
        require(
            not db.execute(
                f"SELECT 1 FROM {table} WHERE featureId=?", (fid,)
            ).fetchone(),
            table,
        )
    require(
        not db.execute(
            "SELECT 1 FROM eventSchedule,json_each(content,'$.featureIds') j WHERE j.value=?",
            (fid,),
        ).fetchone(),
        "Schedule exists",
    )
    history = db.execute(
        """SELECT r.changeSetId,c.origin,c.reason FROM featureRevision r
        JOIN revisionChangeSet c ON c.id=r.changeSetId WHERE r.featureId=?""",
        (fid,),
    ).fetchall()
    allowed = {
        "Verified legacy baseline; recorded contribution/review attribution retained separately; earlier edit-by-edit history is unavailable",
        "Retained legacy unpublished content",
        "Consolidate accepted history and preserve legacy lifecycle evidence",
        "Operator removed low-quality City Recorder/EUNIC Location; retain Feature content",
    }
    require(
        len(history) == 5 and {r[2] for r in history} == allowed, "Unexpected edits"
    )
    require(
        db.execute(
            "SELECT action FROM featureLocationHistory WHERE featureId=? ORDER BY id",
            (fid,),
        ).fetchall()
        == [("link",), ("unlink",)],
        "Location edits",
    )
    require(
        db.execute(
            "SELECT status FROM featureRevisionProposal WHERE featureId=?", (fid,)
        ).fetchall()
        == [("draft",)],
        "Proposal changed",
    )
    require(
        db.execute(
            "SELECT count(*) FROM featureRevisionReview WHERE featureId=?", (fid,)
        ).fetchone()
        == (1,),
        "Review changed",
    )

    # The owner pointer and accepted history form a cycle. Defer constraints
    # only inside this transaction and check them explicitly before commit.
    db.execute("PRAGMA defer_foreign_keys=ON")
    guards = (
        "feature_review_no_delete",
        "feature_proposal_keep_history",
        "feature_revision_no_delete",
        "feature_location_history_no_delete",
        "revisionChangeSet_immutable_delete",
    )
    definitions = {}
    for name in guards:
        (definitions[name],) = db.execute(
            "SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?", (name,)
        ).fetchone()
        db.execute(f'DROP TRIGGER "{name}"')
    # No other writer can enter this IMMEDIATE transaction. DDL rolls back
    # with the deletes on any exception. Never use executescript here.
    db.execute("INSERT INTO featureRevisionWriteScope VALUES(?,?)", (fid, TOKEN))
    db.execute("DELETE FROM featureI18n WHERE featureId=?", (fid,))
    db.execute("DELETE FROM featureRevisionWriteScope WHERE featureId=?", (fid,))
    for table in (
        "featureRevisionReview",
        "featureRevisionProposal",
        "featureLocationHistory",
        "featureOrigin",
        "featureRevision",
    ):
        db.execute(f"DELETE FROM {table} WHERE featureId=?", (fid,))
    db.execute(
        "DELETE FROM feature WHERE id=? AND layerId=? AND projectId=?",
        (fid, LAYER, PROJECT),
    )
    # Inspect every change set owner, including non-Feature revision domains.
    refs = db.execute("""SELECT m.name,f.[from] FROM sqlite_master m,pragma_foreign_key_list(m.name) f
                         WHERE m.type='table' AND f.[table]='revisionChangeSet'""").fetchall()
    for change in {
        row[0]
        for row in history
        if not row[2].startswith("Consolidate accepted history")
    }:
        if not any(
            db.execute(
                f'SELECT 1 FROM "{table}" WHERE "{column}"=? LIMIT 1', (change,)
            ).fetchone()
            for table, column in refs
        ):
            db.execute("DELETE FROM revisionChangeSet WHERE id=?", (change,))
    for sql in definitions.values():
        db.execute(sql)
    for name, sql in definitions.items():
        require(
            db.execute("SELECT sql FROM sqlite_master WHERE name=?", (name,)).fetchone()
            == (sql,),
            name,
        )
    for table in (
        "featureRevision",
        "featureRevisionReview",
        "featureRevisionProposal",
        "featureLocationHistory",
        "featureOrigin",
        "featureI18n",
        "featureProperty",
        "featureSpatial",
    ):
        require(
            not db.execute(
                f"SELECT 1 FROM {table} WHERE featureId=?", (fid,)
            ).fetchone(),
            table,
        )


def timetable(db, actor, rows, day):
    """Materialise nine draft programme slots per stop in project wall time."""
    require(
        day == EDITION_DAY,
        "Invalid 2027 session",
    )
    token = "eln-2027-timetable"
    existing = db.execute(
        "SELECT 1 FROM revisionChangeSet WHERE id=?", (token,)
    ).fetchone()
    if existing:
        require(
            db.execute(
                "SELECT start,end FROM event WHERE id=?", (PROGRAMME,)
            ).fetchone()
            == (day + "T18:00", day + "T22:10"),
            "Review existing timetable",
        )
    else:
        require(
            not db.execute(
                "SELECT 1 FROM event WHERE projectId=? AND type='programme' AND (start LIKE '2027%' OR id IN (SELECT programmeId FROM programmeLayer WHERE layerId=?))",
                (PROJECT, LAYER),
            ).fetchone(),
            "Existing programme",
        )
        db.execute(
            "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?,?,'migration','ELN 2027 readings',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
            (token, actor),
        )
    slots = token + "-slots"
    if db.execute("SELECT 1 FROM revisionChangeSet WHERE id=?", (slots,)).fetchone():
        require(
            db.execute(
                "SELECT count(*) FROM event WHERE parentId=? AND unixepoch(end)-unixepoch(start)=?",
                (PROGRAMME, 60 * READING_MINUTES),
            ).fetchone()
            == (81,),
            "Review existing durations",
        )
        return
    db.execute(
        "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?,?,'migration','ELN 2027 durations',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
        (slots, actor),
    )

    def append(key, content, kind="event"):
        if kind == "event":
            clock = {k: content[k] for k in ("start", "end")}
            clock.update(
                {
                    k + "Utc": int(
                        datetime.fromisoformat(v)
                        .replace(tzinfo=ZoneInfo("Asia/Hong_Kong"))
                        .timestamp()
                    )
                    for k, v in clock.items()
                }
            )
            content["clock"] = clock
        db.execute(
            "INSERT INTO eventRevision(id,projectId,kind,resourceId,changeSetId,content) VALUES(?,?,?,?,?,?)",
            (
                "initial-" + key,
                PROJECT,
                kind,
                key,
                slots if content.get("parentId") else token,
                json.dumps(content),
            ),
        )

    # Imports preceding publication 0296 still use the original projection.
    split_types = db.execute(
        "SELECT 1 FROM pragma_table_xinfo('event') WHERE name='purpose'"
    ).fetchone()
    base = dict(
        timeZone="Asia/Hong_Kong",
        status="draft",
        locationIds=[],
        layerIds=[],
        properties={},
        permissions={},
        exclusive=None,
        capacity=None,
        expectedAmount=None,
        collectedAmount=None,
    )
    if not existing:
        append(
            PROGRAMME,
            dict(
                base,
                type="programme",
                parentId=None,
                programmeLayerIds=[LAYER],
                featureIds=[],
                source=None,
                translations={"en": {"title": "European Literature Night 2027"}},
                start=day + "T18:00",
                end=day + "T22:10",
            ),
        )
    starts = [
        dict(
            key=f"reading-{i}",
            day=day,
            start=day + f"T{18 + i // 2:02}:{i % 2 * 30:02}",
        )
        for i in range(9)
    ]
    for row in rows:
        fid = row["featureId"]
        (title,) = db.execute(
            "SELECT i.title FROM feature f JOIN featureI18n i ON i.featureId=f.id AND i.locale='en' WHERE f.id=? AND f.layerId=? AND f.projectId=? AND NOT f.isArchived AND NOT f.isPublished",
            (fid, LAYER, PROJECT),
        ).fetchone()
        require(
            existing
            or not db.execute(
                "SELECT 1 FROM eventSchedule s,json_each(s.content,'$.featureIds') j WHERE s.projectId=? AND j.value=?",
                (PROJECT, fid),
            ).fetchone(),
            fid,
        )
        schedule = "reading-" + fid
        common = dict(
            featureIds=[fid],
            translations={"en": {"title": title}},
            exclusive=None,
            capacity=None,
            permissions={},
        )
        if not existing:
            append(
                schedule,
                dict(
                    common,
                    programmeId=PROGRAMME,
                    purpose="event",
                    active=True,
                    publish=False,
                    rules=[],
                    holidays=[],
                    starts=starts,
                    exceptions={},
                ),
                "schedule",
            )
        require(
            db.execute(
                "SELECT revisionId FROM eventSchedule WHERE id=? AND programmeId=?",
                (schedule, PROGRAMME),
            ).fetchone()
            == ("initial-" + schedule,),
            "Schedule edited",
        )
        for w in starts:
            source = dict(
                scheduleId=schedule,
                revisionId="initial-" + schedule,
                day=day,
                key=w["key"],
            )
            data = dict(base, **common)
            data.update(
                type="event" if split_types else "programmeSlot",
                parentId=PROGRAMME,
                programmeLayerIds=[],
                source=source,
                start=w["start"],
                end=(
                    datetime.fromisoformat(w["start"])
                    + timedelta(minutes=READING_MINUTES)
                ).isoformat(timespec="minutes"),
            )
            append(fid + "-" + w["key"], data)


def legacy_records():
    """Reproduce the source snapshot required by 0301. Later credits enter People directly."""
    rows = json.loads((DATA / "2027/manifest.json").read_text())["records"]
    additions = json.loads((DATA / "2027-speaker-additions.json").read_text())
    for row in rows:
        speaker = additions.get(row["featureId"])
        if speaker:
            require(row["book"]["title"] == "Ceilings", "Unexpected Czechia title")
            require(
                row["speaker"] == speaker or not any(row["speaker"].values()),
                "Review changed Czechia credit before applying 0311",
            )
            # Never stage the later 0311 credit in obsolete feature properties.
            row["speaker"] = {"name": None, "bio": None}
    return rows


def migrate(db, actor, day=EDITION_DAY):
    """Use a dedicated migrated connection. Commit only complete, guarded imports."""
    # A replay after the People migration must not touch accepted profiles or reintroduce fields.
    if db.execute(
        "SELECT 1 FROM revisionChangeSet WHERE id='eln-catalogue-v2'"
    ).fetchone():
        require(
            db.execute(
                "SELECT count(*) FROM personAppearance WHERE projectId=? AND role='author' AND edition=?",
                (PROJECT, PROGRAMME),
            ).fetchone()
            == (9,),
            "Review migrated author credits",
        )
        return
    rows = legacy_records()
    prior = {
        r["id"]: r for r in json.loads((DATA / "backfill.json").read_text())["books"]
    }
    require(
        len(rows) == 9 and {r["countryCode"] for r in rows} == set(HOSTS) | {"FR"},
        "Unexpected participants",
    )
    db.execute("PRAGMA foreign_keys=ON")
    require(not db.in_transaction, "Dedicated connection required")
    with db:
        db.execute("BEGIN IMMEDIATE")
        before = untouched(db)
        (org,) = db.execute(
            """SELECT p.organisationId FROM project p JOIN layer l ON l.projectId=p.id
            WHERE p.code='eln' AND p.timeZone='Asia/Hong_Kong' AND p.id=? AND l.id=? AND NOT l.isPublished AND NOT l.isArchived
            AND NOT coalesce(l.localIsPublished,0) AND l.memberType='feature'""",
            (PROJECT, LAYER),
        ).fetchone()
        if not db.execute(
            "SELECT 1 FROM revisionChangeSet WHERE id=?", (TOKEN,)
        ).fetchone():
            db.execute(
                "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?,?,'migration','ELN 2027 source reconciliation',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
                (TOKEN, actor),
            )
            fields = catalogue(db)
            naming(db, actor, org)
            for row in rows:
                print(stop(db, row, fields, prior.get(row["featureId"], {})))
            withdraw(db, "eln2027Slot01", "Belgium")
            withdraw(db, "eln2027Slot03", "Finland")
        timetable(db, actor, rows, day)
        verify(db, before, day)
        require(
            not db.execute("PRAGMA foreign_key_check").fetchone(),
            "Foreign key violation",
        )


def untouched(db):
    """Fingerprint prior editions and the separate Bookazine Social record."""
    return db.execute(
        "SELECT * FROM feature WHERE projectId=? AND (layerId<>? OR id='13RxOcsxjHLi') ORDER BY id",
        (PROJECT, LAYER),
    ).fetchall()


def verify(db, before, day):
    require(before == untouched(db), "Unrelated feature changed")
    require(
        not db.execute(
            "SELECT id FROM feature WHERE id IN ('eln2027Slot01','eln2027Slot03')"
        ).fetchone(),
        "Withdrawals",
    )
    rows = legacy_records()
    for row in rows:
        fid = row["featureId"]
        expected = row["book"]["title"]
        require(
            db.execute(
                "SELECT title FROM featureComputedName WHERE featureId=? AND locale='en'",
                (fid,),
            ).fetchone()
            == (expected,),
            fid,
        )
        for pid, value in (
            ("Wvsnoy64ilyJ", row["speaker"]["name"]),
            ("K0ceBm5NQFlF", row["speaker"]["bio"]),
        ):
            saved = db.execute(
                """SELECT coalesce(t.value,v.value) FROM featureProperty v
                LEFT JOIN featurePropertyI18n t ON t.featureId=v.featureId AND t.propertyId=v.propertyId AND t.locale='en'
                WHERE v.featureId=? AND v.propertyId=?""",
                (fid, pid),
            ).fetchall()
            require(saved == ([(value,)] if value else []), pid)
        schedule = "reading-" + fid
        (raw,) = db.execute(
            "SELECT content FROM eventSchedule WHERE id=? AND programmeId=?",
            (schedule, PROGRAMME),
        ).fetchone()
        plan = json.loads(raw)
        require(plan["featureIds"] == [fid] and not plan["publish"], "Stop linkage")
        expected = [
            day + "T" + t
            for t in "18:00 18:30 19:00 19:30 20:00 20:30 21:00 21:30 22:00".split()
        ]
        require([s["start"] for s in plan["starts"]] == expected, "Starts")
        actual = db.execute(
            """SELECT start,end FROM event e JOIN eventFeature f ON e.id=f.eventId
            WHERE parentId=? AND scheduleId=? AND featureId=? AND status='draft' AND unixepoch(end)-unixepoch(start)=? ORDER BY start""",
            (PROGRAMME, schedule, fid, 600),
        ).fetchall()
        require(
            [r[0] for r in actual] == expected and actual[-1][1] == day + "T22:10",
            "Slots",
        )
    require(
        db.execute(
            "SELECT layerId FROM programmeLayer WHERE programmeId=?", (PROGRAMME,)
        ).fetchall()
        == [(LAYER,)],
        "Layer",
    )
    require(
        not db.execute(
            "SELECT 1 FROM eventPublic JOIN event USING(id) WHERE id=? OR parentId=?",
            (PROGRAMME, PROGRAMME),
        ).fetchone(),
        "Public event",
    )
    require(
        db.execute(
            """
        SELECT count(*),count(DISTINCT e.scheduleId),count(DISTINCT e.start)
        FROM event e JOIN eventSchedule s ON s.id=e.scheduleId
        JOIN eventInstant i ON i.id=e.id
        WHERE e.parentId=? AND s.programmeId=e.parentId AND e.type IN ('event','programmeSlot') AND json_extract(e.content,'$.purpose') IS NULL
        AND e.serviceDay=? AND e.projectId=? AND e.status='draft'
        AND json_extract(e.content,'$.timeZone')='Asia/Hong_Kong'
        AND json_extract(e.content,'$.source.revisionId')=s.revisionId
        AND i.startUtc=unixepoch(e.start||'+08:00') AND i.endUtc=i.startUtc+600
        AND EXISTS(SELECT 1 FROM json_each(s.content,'$.starts') j
                   WHERE json_extract(j.value,'$.key')=e.slotKey
                   AND json_extract(j.value,'$.start')=e.start)
        """,
            (PROGRAMME, day, PROJECT),
        ).fetchone()
        == (81, 9, 9),
        "Reading source or clock mismatch",
    )
    require(
        db.execute(
            "SELECT count(*) FROM event WHERE parentId=?", (PROGRAMME,)
        ).fetchone()
        == (81,),
        "Unexpected slots",
    )
    require(
        db.execute(
            "SELECT count(*) FROM eventSchedule WHERE programmeId=?", (PROGRAMME,)
        ).fetchone()
        == (9,),
        "Unexpected schedules",
    )
    print(
        "Verified nine stops, seven original readers (Czechia follows in 0311), two withdrawals, preserved earlier editions and Bookazine Social"
    )
    print("Verified nine schedules and 81 draft readings on", day)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("--schema", type=Path, default=Path("migrations"))
    parser.add_argument("--day", default=EDITION_DAY, choices=[EDITION_DAY])
    args = parser.parse_args()
    db = sqlite3.connect(":memory:")
    sqlite3.connect(args.database.resolve().as_uri() + "?mode=ro", uri=True).backup(db)
    db.execute("PRAGMA foreign_keys=ON")
    applied = {r[0] for r in db.execute("SELECT name FROM d1_migrations")}
    for path in sorted(args.schema.glob("02[89][0-9]_*.sql")):
        if path.name not in applied and "0286" <= path.name < "0296":
            print("Rehearsing", path.name)
            db.executescript(path.read_text())
    (actor,) = db.execute("SELECT id FROM user LIMIT 1").fetchone()
    migrate(db, actor, args.day)
    baseline = db.total_changes
    migrate(db, actor, args.day)
    require(baseline == db.total_changes, "Rerun wrote data")
    print("Rerun unchanged")
