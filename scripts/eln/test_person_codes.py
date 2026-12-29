"""Exercise the same SQLite allocator used for imports and editor writes."""

from pathlib import Path
import json
import sqlite3
import unittest


class PersonCodeTests(unittest.TestCase):
    def test_backfill_and_insert(self):
        db = sqlite3.connect(":memory:")
        db.execute("CREATE TABLE person(id TEXT PRIMARY KEY,profile TEXT NOT NULL)")
        migration = next((Path(__file__).resolve().parents[2] / "migrations").glob("0309_person_codes.sql")).read_text()

        def add(key, **names):
            db.execute("INSERT INTO person VALUES(?,?)", (key, json.dumps({"name": names})))

        add("1", en="Gaël Faye")
        add("2", en="  GAe\u0308L    Faye ")
        db.executescript(migration)
        add("3", en="Gaël Faye")
        add("4", en="Wisława Szymborska")
        add("5", **{"zh-hant": "莫家欣"})
        add("6", en="Maggie O’Farrell")
        db.execute("UPDATE person SET profile=json_set(profile,'$.name.en','Edited') WHERE id='1'")
        db.executescript(migration)
        self.assertEqual(
            [row[0] for row in db.execute("SELECT code FROM personCode ORDER BY personId")],
            ["gael-faye", "gael-faye-2", "gael-faye-3", "wislawa-szymborska", "莫家欣", "maggie-ofarrell"],
        )
        db.close()
