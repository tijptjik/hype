"""Upgrade an imported ELN catalogue and role credits. CLI always works in memory."""

import argparse
import json
import re
import sqlite3
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

PROJECT = "vGBvWfSZNELM"
TOKEN = "eln-catalogue-v2"
HOST = "eln2024HostProp"
ROOT = Path(__file__).resolve().parents[2]
# Reviewed identifiers and corroborating biography text live in 0301. Never join names.
# Keep ensembles as display credits. A confirmed alias is handled in 0302.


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


def apply_file(db, number):
    """Execute one forward migration without executescript's implicit transaction commit."""
    statement = ""
    for line in (
        next((ROOT / "migrations").glob(number + "_*.sql")).read_text().splitlines(True)
    ):
        statement += line
        if sqlite3.complete_statement(statement):
            db.execute(statement)
            statement = ""
    require(not statement.strip(), "Incomplete migration " + number)


def upgrade(db, actor, inventory=None):
    """Use the portable migration, attributing credits to the original source importer."""
    require(
        db.in_transaction and actor.strip() and not inventory,
        "Transaction and original source required",
    )
    if db.execute("SELECT 1 FROM revisionChangeSet WHERE id=?", (TOKEN,)).fetchone():
        return
    # Each credit belongs to one stop and covers all recurring slots.
    apply_file(db, "0301")
    require(
        db.execute("SELECT 1 FROM revisionChangeSet WHERE id=?", (TOKEN,)).fetchone(),
        "Import and publish the programme before transfer",
    )
    apply_file(db, "0302")


def rehearse(path, actor):
    """Exercise the real migration sequence and replay, on a disposable SQLite backup."""
    source = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    db = sqlite3.connect(":memory:")
    source.backup(db)
    source.close()
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("BEGIN IMMEDIATE")
    before = list(db.execute("SELECT * FROM featureLocation"))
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
        if not db.execute(check).fetchone()[0]:
            apply_file(db, number)
    upgrade(db, actor)
    for n in range(2):
        for number in ["0301", "0302", "0303", "0304", "0305", "0306", "0307", "0308", "0309", "0310", "0311", "0312", "0313", "0314", "0315", "0316", "0317", "0318", "0319", "0320", "0321"]:
            apply_file(db, number)
        stats = [
            db.execute(query).fetchall()
            for query in [
                "SELECT role,count(*),count(personId) FROM personAppearance WHERE projectId='vGBvWfSZNELM' GROUP BY role",
                "SELECT locale,sum(1+length(value)-length(replace(value,char(10),''))) FROM featurePropertyI18n WHERE propertyId='eln_awards' AND featureId GLOB 'eln*' GROUP BY locale",
                "SELECT locale,count(*) FROM featurePropertyI18n WHERE propertyId='eln_language' AND featureId GLOB 'eln*' GROUP BY locale",
                "SELECT count(*) FROM propertyValue WHERE propertyId='eln2024HostProp'",
                "SELECT count(*) FROM featureProperty WHERE propertyId='eln2024HostProp' AND propertyValueId IS NOT NULL",
                "SELECT count(*) FROM featureProperty WHERE propertyId='ROKJk1yKoRyh' AND propertyValueId IS NOT NULL",
                "SELECT count(*) FROM featureImage WHERE featureId GLOB 'eln*' AND isPublished",
                "SELECT count(*) FROM personImagePublication WHERE projectId='vGBvWfSZNELM'",
                "SELECT count(*) FROM featureRevision",
                "SELECT count(*) FROM personHistory",
            ]
        ]
        if n:
            require(stats == baseline, "Migration replay changed accepted data")
        baseline = stats
    require(
        before == list(db.execute("SELECT * FROM featureLocation")), "Location changes"
    )
    require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Foreign keys")
    require(stats[0][0] == ("author", 37, 37), "Author credits")
    require(
        db.execute(
            "SELECT component,dataType,cardinality,isTranslatable FROM property WHERE id='eln_awards'"
        ).fetchone()
        == ("ListField", "list", "many", 1),
        "List definition",
    )
    print(
        "Credits, awards, languages, Host options and assignments, genres, covers, portraits, revisions, people history",
        stats,
    )
    db.commit()
    return db


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("--actor", required=True)
    args = parser.parse_args()
    rehearse(args.database, args.actor).close()
