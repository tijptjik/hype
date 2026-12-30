"""Rehearse #195 on disposable in-memory copies of the 0322 ELN database."""

import json
from pathlib import Path
import sqlite3
import sys

SQL = (
    Path(__file__).resolve().parents[2] / "migrations/0323_eln_book_locales.sql"
).read_text()
LOCALES = {"en", "zh-hant", "zh-hans"}
PROJECT = "vGBvWfSZNELM"
TOKEN = "eln-book-locales-v1"


def fixture(db, case):
    """Model missing local changes or a subsequent edit, only in the memory copy."""
    if case == "preview":
        return
    assert not db.execute("PRAGMA database_list").fetchone()[2]
    # Fixture construction only. Restore all constraints before running the SQL.
    db.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_TRIGGER, False)
    if case == "seed":
        # Remove local-only fields from both the projection and its recorded history.
        fid = "elnBook00011"
        for table in ("featureI18n", "featureDisplayTemplateOutput"):
            db.execute(
                f"DELETE FROM {table} WHERE featureId=? AND locale!='en'", (fid,)
            )
        db.execute(
            """DELETE FROM featureProperty WHERE featureId=?
            AND propertyId IN ('eln_translator','eln2024HostProp')""",
            (fid,),
        )
        db.execute(
            """UPDATE featureI18n SET displayAddress='10 Chancery Lane Gallery, 10 Chancery Ln, Central'
            WHERE featureId=?""",
            (fid,),
        )
        db.execute(
            """UPDATE featureRevision SET content=json_remove(content,
            '$.properties.eln_translator','$.properties.eln2024HostProp',
            '$.translations."zh-hant"','$.translations."zh-hans"') WHERE featureId=?""",
            (fid,),
        )
    elif case == "edited":
        db.execute("""UPDATE featurePropertyI18n SET value='Edited' WHERE
            (featureId='eln2027Slot02' AND locale='en' AND propertyId='eln_awards')
            OR (featureId='elnBook00004' AND locale='zh-hant' AND propertyId='ZkXV20T2Bsa7')""")
        db.execute("""UPDATE featureProperty SET value='Different edition'
            WHERE featureId='elnBook00003' AND propertyId='eln_isbn'""")
        db.execute("""UPDATE featureI18n SET description='Edited'
            WHERE featureId='eln2027Slot05' AND locale='en'""")
    elif case == "absent":
        db.execute("UPDATE project SET code='unrelated' WHERE id=?", (PROJECT,))
    db.commit()
    db.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_TRIGGER, True)


def verify(source, case):
    """Check projected fields, accepted revisions, unrelated records and replay."""
    db = sqlite3.connect(":memory:")
    source.backup(db)
    fixture(db, case)
    q = db.execute
    q("PRAGMA foreign_keys=ON")
    heads = dict(q("SELECT id,currentRevisionId FROM feature"))
    original = list(
        q("SELECT * FROM featureI18n WHERE locale!='en' AND featureId='elnBook00011'")
    )
    first = None
    for attempt in range(2):
        db.executescript("BEGIN;\n" + SQL + "\nCOMMIT;")
        state = list(
            q("SELECT id,currentRevisionId,revisionVersion FROM feature ORDER BY id")
        )
        if attempt:
            assert state == first
        first = state
        assert not list(q("PRAGMA foreign_key_check"))
        assert not list(
            q("SELECT * FROM featureRevisionWriteScope WHERE token=?", (TOKEN,))
        )
        assert not list(q("SELECT name FROM sqlite_master WHERE name GLOB '_eln*'"))
    assert q("PRAGMA integrity_check").fetchone() == ("ok",)
    changed = {fid for fid, rev, _ in state if heads[fid] != rev}
    if case == "absent":
        assert (
            not changed
            and not q("SELECT 1 FROM revisionChangeSet WHERE id=?", (TOKEN,)).fetchone()
        )
        return
    if case == "edited":
        assert "elnBook00003" not in changed
        assert (
            q(
                "SELECT count(*) FROM featurePropertyI18n WHERE value='Edited' AND featureId LIKE 'eln%'"
            ).fetchone()[0]
            == 2
        )
        assert (
            q(
                "SELECT description FROM featureI18n WHERE featureId='eln2027Slot05'"
            ).fetchone()[0]
            == "Edited"
        )
        assert (
            q(
                "SELECT value FROM featurePropertyI18n WHERE featureId='eln2027Slot02' AND locale='zh-hant' AND propertyId='eln_awards'"
            )
            .fetchone()[0]
            .startswith("2024年雷")
        )
        return
    if original:
        assert original == list(
            q(
                "SELECT * FROM featureI18n WHERE locale!='en' AND featureId='elnBook00011'"
            )
        )
    books = dict(
        q(
            """SELECT id,value FROM feature JOIN featureProperty ON featureId=id
        WHERE projectId=? AND propertyId='eln_bookTitle'""",
            (PROJECT,),
        )
    )
    assert len(books) == 37 and changed == set(books)
    counts = {}
    items = links = addresses = 0
    for fid, title in books.items():
        prev, content = q(
            """SELECT previousRevisionId,content FROM featureRevision
            WHERE featureId=? AND changeSetId=?""",
            (fid, TOKEN),
        ).fetchone()
        assert prev == heads[fid]
        doc = json.loads(content)
        assert (
            doc["gallery"]
            == json.loads(
                q("SELECT content FROM featureRevision WHERE id=?", (prev,)).fetchone()[
                    0
                ]
            )["gallery"]
        )
        assert set(doc["translations"]) == LOCALES
        for lang, name, desc, street in q(
            "SELECT locale,title,description,displayAddress FROM featureI18n WHERE featureId=?",
            (fid,),
        ):
            assert (
                title == name
                and desc
                and doc["translations"][lang]["description"]["value"] == desc
            ), fid
            addresses += bool(street)
            assert q(
                "SELECT title FROM featureDisplayTemplateOutput WHERE featureId=? AND locale=? AND templateVersion=4",
                (fid, lang),
            ).fetchone() == (title,)
        for pid, value, option, data in q(
            "SELECT propertyId,value,propertyValueId,valueJson FROM featureProperty WHERE featureId=?",
            (fid,),
        ):
            counts[pid] = counts.get(pid, 0) + 1
            entry = doc["properties"][pid]
            assert (
                entry["selection"]["value"] == value
                and entry["selection"]["propertyValueId"] == option
            ), (fid, pid)
            if option:
                assert {
                    r[0]
                    for r in q(
                        "SELECT locale FROM propertyValueI18n WHERE propertyValueId=? AND trim(value)<>''",
                        (option,),
                    )
                } >= LOCALES
            if pid in ("ZkXV20T2Bsa7", "eln_language", "eln_awards"):
                values = dict(
                    q(
                        "SELECT locale,value FROM featurePropertyI18n WHERE featureId=? AND propertyId=?",
                        (fid, pid),
                    )
                )
                assert values.keys() == LOCALES
                for lang, text in values.items():
                    assert (
                        text.strip() and entry["translations"][lang]["value"] == text
                    ), (fid, pid, lang)
                if pid == "eln_awards":
                    assert len({len(v.splitlines()) for v in values.values()}) == 1
                    items += len(values["en"].splitlines())
            if pid in ("eln_bookazine", "eln_hardcover"):
                for link in json.loads(data)["items"]:
                    assert all(link["label"][key] for key in ("en", "zhHant", "zhHans"))
                    links += 1
    assert all(
        counts[k] == 37
        for k in (
            "eln_isbn",
            "eln_publisher",
            "eln_language",
            "ZkXV20T2Bsa7",
            "ROKJk1yKoRyh",
            "j608565AMXfN",
        )
    )
    assert counts["eln_translator"] == 31 and counts["eln_awards"] == 30
    assert q(
        "SELECT value FROM featureProperty WHERE featureId='elnBook00011' AND propertyId='eln_translator'"
    ).fetchone() == ("Hanna Leliv and Isaac Stackhouse Wheeler",)
    assert q(
        "SELECT propertyValueId FROM featureProperty WHERE featureId='elnBook00011' AND propertyId='eln2024HostProp'"
    ).fetchone() == ("eln-eln2024HostProp-5",)
    assert (items, links, addresses) == (60, 66, 105)
    assert dict(
        q("""SELECT locale,value FROM featurePropertyI18n
        WHERE featureId='eln2027Slot02' AND propertyId='eln_language'""")
    ) == {"en": "French", "zh-hant": "法文", "zh-hans": "法文"}
    print(case, counts, items, links, addresses)


if __name__ == "__main__":
    with sqlite3.connect(
        Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True
    ) as source:
        for case in ("seed", "preview", "edited", "absent"):
            verify(source, case)
            print(case, "passed")
