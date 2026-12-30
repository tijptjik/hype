"""Rehearse 0324 and check the accepted ELN revisions on an in-memory copy."""

import csv
import json
from pathlib import Path
import sqlite3
import sys

from hardcover import HERE, MIGRATION, SUPPLIED, reviewed

HOST = "Consulate General of the Netherlands in Hong Kong and Macao"
TOKEN = "eln-direct-hardcover-v1"
DUTCH = {"eln2027Slot07", "elnBook00010"}


def verify(db):
    """Compare all projections with their accepted heads and the evidence file."""
    q = db.execute
    with (HERE / "data/hardcover.csv").open() as source:
        records = {r["featureId"]: r for r in csv.DictReader(source)}
    # Rehearse the historical 0324 state before the supplied pages arrived.
    for fid in SUPPLIED:
        records[fid]["url"] = ""
    links = dict(
        q(
            "SELECT featureId,valueJson FROM featureProperty WHERE propertyId='eln_hardcover'"
        )
    )
    assert set(links) == {fid for fid, r in records.items() if r["url"]}
    assert not list(
        q(
            """SELECT 1 FROM featureProperty WHERE valueJson LIKE '%hardcover.app/search%'"""
        )
    )
    assert not list(
        q("""SELECT 1 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
        WHERE f.projectId='vGBvWfSZNELM' AND r.content LIKE '%hardcover.app/search%'""")
    )
    assert (
        set(
            r[0]
            for r in q("""SELECT featureId FROM featureProperty WHERE
        propertyId='j608565AMXfN' AND propertyValueId='ifnFW4WRxNhD'""")
        )
        == DUTCH
    )
    host_id = "eln-eln2024HostProp-4"
    opt = dict(
        q(
            "SELECT locale,value FROM propertyValueI18n WHERE propertyValueId=?",
            (host_id,),
        )
    )
    assert opt == {
        "en": HOST,
        "zh-hant": "荷蘭駐香港及澳門總領事館",
        "zh-hans": "荷兰驻香港及澳门总领事馆",
    }
    catalog = json.loads(
        q("""SELECT r.content FROM propertyCatalogRevision r JOIN propertyCatalogRevisionHead h
        ON h.currentRevisionId=r.id WHERE h.resourceId='vGBvWfSZNELM' AND h.scope='project'""").fetchone()[
            0
        ]
    )
    choice = catalog["eln2024HostProp"]["values"][host_id]
    assert (
        choice["record"]["value"] == HOST
        and {k: v["value"] for k, v in choice["i18n"].items()} == opt
    )
    rows = list(
        q(
            """SELECT f.id,prev.content,r.content FROM feature f
        JOIN featureRevision r ON r.id=f.currentRevisionId JOIN featureRevision prev ON prev.id=r.previousRevisionId
        WHERE r.changeSetId=?""",
            (TOKEN,),
        )
    )
    assert {r[0] for r in rows} == records.keys()
    for fid, prior, content in rows:
        before, after = json.loads(prior), json.loads(content)
        props = after["properties"]
        if fid in links:
            assert json.loads(links[fid]) == {
                "version": 1,
                "items": [
                    {
                        "id": "hardcover",
                        "url": records[fid]["url"],
                        "label": dict.fromkeys(["en", "zhHant", "zhHans"], "Hardcover"),
                    }
                ],
            }
            assert props["eln_hardcover"]["selection"]["valueJson"] == links[fid]
        else:
            assert "eln_hardcover" not in props
        allowed = ["eln_hardcover"]
        if fid in DUTCH:
            allowed.append("eln2024HostProp")
            assert q(
                "SELECT propertyValueId FROM featureProperty WHERE featureId=? AND propertyId='eln2024HostProp'",
                (fid,),
            ).fetchone() == (host_id,)
            option = props["eln2024HostProp"]["selection"]["definition"][
                "selectedOption"
            ]
            assert option["id"] == host_id and option["value"] == HOST
            assert {k: v["value"] for k, v in option["translations"].items()} == opt
        if fid == "elnBook00010":
            allowed.append("eln_awards")
            awards = dict(
                q(
                    "SELECT locale,value FROM featurePropertyI18n WHERE featureId=? AND propertyId='eln_awards'",
                    (fid,),
                )
            )
            assert awards.keys() == opt.keys()
            for lang, value in awards.items():
                assert (
                    len(value.splitlines()) == 6
                    and props["eln_awards"]["translations"][lang]["value"] == value
                )
        for pid in allowed:
            before["properties"].pop(pid, None)
            props.pop(pid, None)
        assert before == after, fid
    assert not list(q("PRAGMA foreign_key_check"))
    assert q("PRAGMA integrity_check").fetchall() == [("ok",)]
    for table in ("featureRevisionWriteScope", "propertyCatalogRevisionWrite"):
        assert not list(q(f"SELECT * FROM {table} WHERE token=?", (TOKEN,)))
    print(
        len(rows),
        "books,",
        len(links),
        "direct links, 2 Dutch hosts, 6 distinctions in 3 locales",
    )


def rehearse(source):
    """Run twice in memory, then simulate an edited link and ensure it survives."""
    sql = MIGRATION.read_text()
    assert reviewed() in sql
    for edited in (False, True):
        db = sqlite3.connect(":memory:")
        source.backup(db)
        db.execute("PRAGMA foreign_keys=ON")
        if edited:
            db.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_TRIGGER, False)
            db.execute("""UPDATE featureProperty SET valueJson=json_set(valueJson,'$.items[0].label.en','Custom')
              WHERE featureId='eln2024Spot001' AND propertyId='eln_hardcover'""")
            db.commit()
            db.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_TRIGGER, True)
        db.executescript("BEGIN;\n" + sql + "\nCOMMIT;")
        if edited:
            assert (
                db.execute("""SELECT json_extract(valueJson,'$.items[0].label.en') FROM featureProperty
                WHERE featureId='eln2024Spot001' AND propertyId='eln_hardcover'""").fetchone()
                == ("Custom",)
            )
        else:
            verify(db)
        start = db.total_changes
        db.executescript("BEGIN;\n" + sql + "\nCOMMIT;")
        # Only transient staging tables can be written on replay.
        assert db.total_changes - start == 2 * 37 + 3 + 6
        db.close()


if __name__ == "__main__":
    with sqlite3.connect(
        Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True
    ) as source:
        rehearse(source)
