"""Upgrade an imported ELN catalogue and role credits. CLI always works in memory."""

import argparse
import json
import re
import sqlite3
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

PROJECT = "vGBvWfSZNELM"
TOKEN = "eln-credits-v1"
HOST = "eln2024HostProp"
AUTHOR = "PLifDO417BbU"
READER = "Wvsnoy64ilyJ"
AUTHOR_BIO = "w7L3$qPA41ij"
READER_BIO = "K0ceBm5NQFlF"
AWARDS = "eln_awards"
DATE = "eln_publicationDate"
LINKS = "eln_editionSources"
RETIRED = {
    "eln_nominationStatus",
    "eln_otherEditions",
    "eln_editionDate",
    "eln_hostName",
}
ROOT = Path(__file__).resolve().parents[2]
# Reviewed identifiers paired with corroborating biography text. Never join names.
EVIDENCE = [
    ("author", "Gyula", ["eln2027Slot04", "elnBook00007"]),
    (
        "reader",
        "Psycho in Paradise",
        ["eln2027Slot02", "eln2025Book003", "elnBook00006"],
    ),
    ("reader", "CUHK", ["eln2027Slot05", "eln2025Book004", "elnBook00008"]),
    ("reader", "synthetic lifeform", ["eln2027Slot07", "elnBook00010"]),
    ("reader", "VULGO", ["eln2027Slot04", "eln2025Book005"]),
]
# Do not turn ensembles or a mismatched biography into a person.
REVIEW = {"elnBook00007", "elnBook00011", "eln2025Book013"}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def precise(old, candidate):
    """Prefer independently supplied precision only when it agrees."""

    def valid(value):
        if not value:
            return
        require(re.fullmatch(r"[1-9]\d{3}(-\d\d(-\d\d)?)?", value), value)
        date.fromisoformat(value + {4: "-01-01", 7: "-01", 10: ""}[len(value)])

    valid(old)
    valid(candidate)
    if old and candidate:
        require(
            old.startswith(candidate) or candidate.startswith(old),
            "Conflicting publication dates",
        )
    return max([old or "", candidate or ""], key=len) or None


def awards(raw):
    """Only split explicit source bullets, lines and reviewed semicolon delimiters."""
    return (
        "\n".join(
            line.strip().removeprefix("•").strip()
            for line in re.split(r"[\r\n]+|; +", raw or "")
            if line.strip().removeprefix("•").strip()
        )
        or None
    )


def links(raw):
    """Retain ordered URLs and supplied labels. Bare links use their host as label."""
    items = []
    for line in (raw or "").splitlines():
        line = line.strip()
        if not line:
            continue
        label, sep, url = line.partition(" | ")
        if not sep:
            url, label = line, ""
        parsed = urlsplit(url)
        require(
            parsed.hostname
            and parsed.scheme in ("http", "https")
            and parsed.username is None
            and not re.search(r"[\x00-\x20\x7f]", url)
            and len(url) <= 2048
            and len(label) <= 256,
            "Review source link",
        )
        items.append(
            dict(
                id="source-" + str(len(items) + 1),
                url=url,
                label=dict(en=label or parsed.hostname),
            )
        )
    require(len(items) <= 16, "Too many links")
    return json.dumps(dict(version=1, items=items)) if items else None


def head(db, table, owner, key):
    scope = " AND h.scope='project'" if table == "propertyCatalog" else ""
    old, raw = db.execute(
        f"""SELECT r.id,r.content FROM {table}RevisionHead h
        JOIN {table}Revision r ON r.id=h.currentRevisionId WHERE h.{owner}=?{scope}""",
        (key,),
    ).fetchone()
    return old, json.loads(raw)


def configure(db, table, key, retired):
    owner = table + "Id"
    old, data = head(db, table, owner, key)
    ids = retired.intersection(data["properties"])
    if not ids:
        return
    revision = TOKEN + "-" + key
    db.execute(
        f"INSERT INTO {table}RevisionWrite VALUES(?,?,?,?)", (key, TOKEN, revision, old)
    )
    for pid in ids:
        if table == "layer":
            del data["properties"][pid]
            db.execute(
                "DELETE FROM layerProperty WHERE layerId=? AND propertyId=?", (key, pid)
            )
        else:
            data["properties"][pid].update(isEnabled=False, isDefaultEnabled=False)
            db.execute(
                "UPDATE projectProperty SET isEnabled=0,isDefaultEnabled=0 WHERE projectId=? AND propertyId=?",
                (key, pid),
            )
    db.execute(
        f"INSERT INTO {table}Revision(id,{owner},previousRevisionId,changeSetId,content) VALUES(?,?,?,?,?)",
        (revision, key, old, TOKEN, json.dumps(data)),
    )
    db.execute(
        f"UPDATE {table}RevisionHead SET currentRevisionId=?,generation=generation+1 WHERE {owner}=?",
        (revision, key),
    )
    db.execute(
        f"DELETE FROM {table}RevisionWrite WHERE {owner}=? AND token=?", (key, TOKEN)
    )


def host_option(db, catalog, label):
    options = catalog[HOST]["values"]
    matching = [
        key
        for key, v in options.items()
        if v["i18n"].get("en", {}).get("value") == label
    ]
    require(len(matching) <= 1, "Ambiguous host")
    if matching:
        return matching[0]
    rank = max(v["record"]["rank"] for v in options.values()) + 1
    key = f"elnHostV{rank:04}"
    db.execute(
        "INSERT INTO propertyValue(id,propertyId,rank,value) VALUES(?,?,?,?)",
        (key, HOST, rank, label),
    )
    db.execute(
        "INSERT INTO propertyValueI18n(propertyValueId,locale,value,valueGen) VALUES(?,'en',?,0)",
        (key, label),
    )
    options[key] = dict(
        record=dict(rank=rank, value=label),
        i18n=dict(en=dict(value=label, valueGen=False)),
    )
    return key


def set_host(db, catalog, props, label):
    option = host_option(db, catalog, label)
    existing = props.get(HOST, {}).get("selection", {})
    if existing.get("propertyValueId") == option:
        return
    require(
        not any(existing.get(k) for k in ["propertyValueId", "value", "valueJson"]),
        "Distinct Host and Organiser require review",
    )
    entry = catalog[HOST]
    value = entry["values"][option]
    definition = {
        k: v
        for k, v in entry["record"].items()
        if k
        not in [
            "projectId",
            "organisationId",
            "hubId",
            "scope",
            "isUserContributable",
            "isDefaultEnabled",
        ]
    }
    definition.update(
        labels={
            k: dict(value=v["label"], generated=v["labelGen"])
            for k, v in entry["i18n"].items()
        },
        selectedOption=dict(
            id=option,
            value=value["record"]["value"],
            translations={
                k: dict(value=v["value"], generated=v["valueGen"])
                for k, v in value["i18n"].items()
            },
        ),
    )
    props[HOST] = dict(
        selection=dict(
            propertyValueId=option, value=None, valueJson=None, definition=definition
        ),
        translations={},
    )


def text_map(entry):
    values = {
        k: v["value"]
        for k, v in entry.get("translations", {}).items()
        if v.get("value")
    }
    scalar = entry.get("selection", {}).get("value")
    if scalar:
        require(values.get("en", scalar) == scalar, "Conflicting translations")
        values["en"] = scalar
    return values


def credit(db, fid, edition, role, names, bios, actor):
    # A credit is attached once to the stop, including all its recurring slots.
    key = fid
    for kind, evidence, group in EVIDENCE:
        if (
            kind == role
            and fid in group
            and evidence.casefold() in bios.get("en", "").casefold()
        ):
            key = group[0]
    person = "eln-" + role + "-" + key
    row = db.execute(
        "SELECT profile FROM person WHERE id=? AND projectId=?", (person, PROJECT)
    ).fetchone()
    profile = dict(name=names, bio=bios, portrait="", socials={}, published=True)
    overrides = dict(socials={}, published=True)
    if row:
        previous = json.loads(row[0])
        for field in ["name", "bio"]:
            if profile[field] != previous[field]:
                overrides[field] = profile[field] or None
    else:
        db.execute(
            "INSERT INTO person VALUES(?,?,1,?,?)",
            (person, PROJECT, json.dumps(profile), actor),
        )
    db.execute(
        "INSERT INTO personAppearance VALUES(?,?,?,?,?,1,?,?)",
        (PROJECT, edition, fid, role, person, json.dumps(overrides), actor),
    )


def upgrade(db, actor, inventory=None):
    """Run inside a caller-owned transaction. Fail closed on drift or incompatible inputs."""
    require(db.in_transaction and actor.strip(), "Transaction and actor required")
    if db.execute("SELECT 1 FROM revisionChangeSet WHERE id=?", (TOKEN,)).fetchone():
        return
    require(
        db.execute("SELECT id FROM project WHERE code='eln'").fetchall()
        == [(PROJECT,)],
        "Wrong project",
    )
    require(
        db.execute("SELECT 1 FROM eventPublic WHERE id='eln-2027'").fetchone(),
        "Publish the imported programme before transfer",
    )
    require(
        not db.execute(
            "SELECT 1 FROM person WHERE id GLOB 'eln-author-*' OR id GLOB 'eln-reader-*'"
        ).fetchone(),
        "Reserved ELN identity collision",
    )
    old, catalog = head(db, "propertyCatalog", "resourceId", PROJECT)
    changes = {
        AWARDS: dict(dataType="list", component="ListField", cardinality="many"),
        LINKS: dict(
            dataType="link",
            component="LinkField",
            cardinality="many",
            presentation="labelledLinks",
        ),
        DATE: dict(
            dataType="date",
            component="InputField",
            dateResolution="year",
            min=None,
            max=None,
        ),
    }
    db.execute(
        "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?,?,'migration','ELN books and People',datetime('now'))",
        (TOKEN, actor),
    )
    db.execute(
        "INSERT INTO propertyCatalogRevisionWrite VALUES('project',?,?)",
        (PROJECT, TOKEN),
    )
    for pid, patch in changes.items():
        record = catalog[pid]["record"]
        require(
            record["projectId"] == PROJECT
            and record["type"] == "specifier"
            and not record["isTranslatable"],
            pid,
        )
        require(
            not db.execute(
                "SELECT 1 FROM eventProperty WHERE propertyId=?", (pid,)
            ).fetchone(),
            "Event values require review",
        )
        record.update(patch)
        db.execute(
            "UPDATE property SET "
            + ",".join(k + "=?" for k in patch)
            + " WHERE id=? AND projectId=?",
            (*patch.values(), pid, PROJECT),
        )
    historical = {
        b["id"]: b
        for b in json.loads((ROOT / "scripts/eln/data/backfill.json").read_text())[
            "books"
        ]
        if b["edition"] < 2027
    }
    unresolved = set()
    rows = db.execute(
        """SELECT f.id,f.currentRevisionId,r.content,r.recordState,f.revisionVersion,f.layerId,
        f.isPublished AND NOT f.isArchived AND NOT f.isDraft AND l.isPublished AND NOT l.isArchived
        FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
        JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId WHERE f.projectId=? ORDER BY f.id""",
        (PROJECT,),
    ).fetchall()
    require(
        len(rows)
        == db.execute(
            "SELECT count(*) FROM feature WHERE projectId=?", (PROJECT,)
        ).fetchone()[0],
        "Missing accepted head",
    )
    for fid, previous, raw, state, seq, layer, published in rows:
        if not re.fullmatch(
            r"eln(?:(?:2024Spot|2025Book|Book|2027Slot)[0-9]+|2027Book(?:CZ|DE))", fid
        ):
            require(
                not any(
                    text_map(entry)
                    for pid, entry in json.loads(raw)["properties"].items()
                    if pid
                    in changes.keys()
                    | RETIRED
                    | {AUTHOR_BIO, READER_BIO, "eln_readerBio"}
                ),
                "Unreviewed ELN record",
            )
            continue
        content = json.loads(raw)
        props = content["properties"]
        source = (inventory or {}).get(fid, {})

        def scalar(pid):
            return props.get(pid, {}).get("selection", {}).get("value")

        touched = set()
        for pid, patch in changes.items():
            if pid not in props:
                continue
            item = props[pid]["selection"]
            require(
                not item["propertyValueId"]
                and not item["valueJson"]
                and not props[pid]["translations"],
                pid,
            )
            item["definition"].update(patch)
            if pid == DATE:
                candidate = source.get("publicationDate") or scalar("eln_editionDate")
                book = historical.get(fid)
                if (
                    book
                    and book.get("author") == scalar(AUTHOR)
                    and book.get("isbn")
                    and book["isbn"] == scalar("eln_isbn")
                ):
                    candidate = precise(candidate, book.get("publicationDate"))
                item["value"] = precise(item["value"], candidate)
            if pid == AWARDS:
                item["value"] = awards(item["value"])
            if pid == LINKS:
                item["valueJson"] = links(item["value"])
                item["value"] = None
            touched.add(pid)
        label = source.get("host") or scalar("eln_hostName")
        require(
            not scalar("eln_hostName") or label == scalar("eln_hostName"),
            "Conflicting organiser sources",
        )
        if label:
            set_host(db, catalog, props, label)
            touched.add(HOST)
        for role, name_id, bio_id in [
            ("author", AUTHOR, AUTHOR_BIO),
            ("reader", READER, READER_BIO),
        ]:
            if role == "reader" and scalar("eln_readerName"):
                name_id, bio_id = "eln_readerName", "eln_readerBio"
            names = text_map(props.get(name_id, {}))
            bios = text_map(props.get(bio_id, {}))
            if not names and not bios:
                continue
            visible = {
                r[0]
                for r in db.execute(
                    """SELECT p.id FROM property p JOIN layerProperty l ON p.id=l.propertyId
                JOIN projectProperty pp ON pp.propertyId=p.id AND pp.projectId=p.projectId
                WHERE p.audience='public' AND pp.isEnabled AND l.layerId=? AND l.isVisible""",
                    (layer,),
                )
            }
            if (
                not published
                or not names
                or name_id not in visible
                or (bios and bio_id not in visible)
                or (role == "reader" and fid in REVIEW)
            ):
                if bios:
                    unresolved.add((layer, bio_id))
                print("Review credit", fid, role)
                continue
            edition = db.execute(
                "SELECT programmeId FROM programmeLayer WHERE layerId=?", (layer,)
            ).fetchall()
            require(len(edition) <= 1, "Review ambiguous programme")
            credit(
                db,
                fid,
                edition[0][0] if edition else "layer-" + layer,
                role,
                names,
                bios,
                actor,
            )
        if not touched:
            continue
        db.execute("INSERT INTO featureRevisionWriteScope VALUES(?,?)", (fid, TOKEN))
        for pid in touched:
            s = props[pid]["selection"]
            db.execute(
                """INSERT INTO featureProperty(featureId,propertyId,value,propertyValueId,valueJson)
            VALUES(?,?,?,?,?) ON CONFLICT(featureId,propertyId) DO UPDATE SET
            value=excluded.value,propertyValueId=excluded.propertyValueId,valueJson=excluded.valueJson""",
                (fid, pid, s["value"], s["propertyValueId"], s["valueJson"]),
            )
        rev = TOKEN + "-" + fid
        db.execute(
            "INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence) VALUES(?,?,?,?,?,?,?)",
            (rev, fid, previous, TOKEN, json.dumps(content), state, seq + 1),
        )
        db.execute(
            "INSERT INTO featureRevisionImage SELECT ?,imageId,imageRevisionId,position,intent FROM featureRevisionImage WHERE featureRevisionId=?",
            (rev, previous),
        )
        db.execute(
            "UPDATE feature SET currentRevisionId=?,revisionVersion=revisionVersion+1 WHERE id=? AND currentRevisionId=?",
            (rev, fid, previous),
        )
        db.execute(
            "DELETE FROM featureRevisionWriteScope WHERE featureId=? AND token=?",
            (fid, TOKEN),
        )
    db.execute(
        "INSERT INTO propertyCatalogRevision VALUES(?,'project',?,?,?,?)",
        (TOKEN, PROJECT, old, TOKEN, json.dumps(catalog)),
    )
    db.execute(
        "UPDATE propertyCatalogRevisionHead SET currentRevisionId=?,generation=generation+1 WHERE scope='project' AND resourceId=?",
        (TOKEN, PROJECT),
    )
    db.execute("DELETE FROM propertyCatalogRevisionWrite WHERE token=?", (TOKEN,))
    retired = (
        RETIRED
        | {"gPropGrade01", "eln_room", "eln_venueName", "eln_venueAddress"}
        | {AUTHOR_BIO, READER_BIO, "eln_readerBio"}
    )
    for (layer,) in db.execute(
        "SELECT id FROM layer WHERE projectId=?", (PROJECT,)
    ).fetchall():
        configure(
            db,
            "layer",
            layer,
            retired - {pid for lid, pid in unresolved if lid == layer},
        )
    configure(db, "project", PROJECT, retired - {pid for _, pid in unresolved})
    require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Foreign keys")


def rehearse(path, actor):
    """Rehearse only in RAM. Preserve all original revisions and location links."""
    source = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    db = sqlite3.connect(":memory:")
    try:
        source.backup(db)
    finally:
        source.close()
    db.execute("PRAGMA foreign_keys=ON")

    def scalar(sql):
        return db.execute(sql).fetchone()[0]

    def locations():
        return sorted(db.execute("SELECT * FROM featureLocation"))

    original = locations()
    before = scalar("SELECT count(*) FROM featureRevision")
    for number, check in [
        (
            "0297",
            "SELECT NOT EXISTS(SELECT 1 FROM layerProperty WHERE propertyId='eln_room')",
        ),
        (
            "0299",
            "SELECT instr(sql,'''list''') FROM sqlite_master WHERE name='property'",
        ),
        ("0300", "SELECT count(*) FROM sqlite_master WHERE name='person'"),
    ]:
        if not scalar(check):
            db.executescript(
                next((ROOT / "migrations").glob(number + "_*")).read_text()
            )
    db.execute("BEGIN IMMEDIATE")
    upgrade(db, actor)
    n = db.total_changes
    upgrade(db, actor)
    require(db.total_changes == n, "Non-idempotent upgrade")
    require(locations() == original, "Location edits")
    require(scalar("SELECT count(*) FROM featureRevision") >= before, "Missing history")
    require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Foreign keys")
    db.commit()
    for row in db.execute(
        "SELECT role,count(*),count(distinct personId) FROM personAppearance WHERE projectId=? GROUP BY role",
        (PROJECT,),
    ):
        print(*row)
    for name, expr, pid in [
        ("Awards", "sum(1+length(value)-length(replace(value,char(10),'')))", AWARDS),
        ("Edition links", "sum(json_array_length(valueJson,'$.items'))", LINKS),
        ("Hosts", "count(propertyValueId)", HOST),
    ]:
        print(
            name,
            db.execute(
                f"SELECT {expr} FROM featureProperty WHERE propertyId=? AND (value!='' OR valueJson IS NOT NULL OR propertyValueId IS NOT NULL)",
                (pid,),
            ).fetchone()[0],
        )
    print(
        "Date precision",
        db.execute(
            "SELECT length(value),count(*) FROM featureProperty WHERE propertyId=? AND value!='' GROUP BY 1",
            (DATE,),
        ).fetchall(),
    )
    return db


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("--actor", required=True)
    args = parser.parse_args()
    rehearse(args.database, args.actor).close()
