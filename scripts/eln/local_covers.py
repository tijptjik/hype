"""Rehearse on a temporary replica by default. Only --apply-local targets primary local D1."""

import argparse
import hashlib
import json
from pathlib import Path
import secrets
import sqlite3
import subprocess
import tempfile
import uuid
from reading import LAYERS, PROJECT, require

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "scripts/eln/data"
STATE = Path("/home/io/code/hype/.wrangler/state/v3")
TOKEN = "eln-local-covers-v1"


def inventory():
    covers = {c["key"]: c for c in json.loads((DATA / "covers.json").read_text())}
    rows = {}
    for book in json.loads((DATA / "backfill.json").read_text())["books"]:
        if book["edition"] < 2027:
            image = covers[book["coverKey"]]
            rows[book["id"]] = book, image, ROOT / image["file"]
    for item in json.loads((DATA / "2027/manifest.json").read_text())["records"]:
        image = item["images"]["bookCover"]
        path = DATA / "2027" / image["path"]
        require(path.name == "cover.webp", path)
        rows[item["featureId"]] = item["book"], image, path
    require(len(rows) == 26, "Incomplete cover source")
    return rows


def install(db, rows):
    (actor,) = db.execute(
        "SELECT actorId FROM revisionChangeSet WHERE id='eln-2027-books-v1'"
    ).fetchone()
    # Before 0300 only the legacy author field exists.
    author_sql = "(SELECT value FROM featureProperty WHERE featureId=f.id AND propertyId='PLifDO417BbU')"
    if db.execute("SELECT 1 FROM sqlite_master WHERE name='personAppearance'").fetchone():
        author_sql = f"""coalesce((SELECT coalesce(json_extract(a.overrides,'$.name.en'),
            json_extract(p.profile,'$.name.en')) FROM personAppearance a JOIN person p ON p.id=a.personId
            WHERE a.featureId=f.id AND a.role='author'), {author_sql})"""
    count = 0
    for fid, (book, image, path) in rows.items():
        (layer,) = [lid for lid, ids in LAYERS.items() if fid in ids]
        prev, raw, state, version, title, author = db.execute(
            f"""
        SELECT r.id,r.content,r.recordState,f.revisionVersion,
        coalesce((SELECT value FROM featureProperty WHERE featureId=f.id AND propertyId='eln_bookTitle'),i.title),
        {author_sql}
        FROM feature f JOIN featureRevision r ON f.currentRevisionId=r.id AND r.featureId=f.id
        LEFT JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
        WHERE f.id=? AND f.projectId=? AND f.layerId=? AND NOT f.isArchived""",
            (fid, PROJECT, layer),
        ).fetchone()
        require((title, author) == (book["title"], book["author"]), fid)
        content = json.loads(raw)
        digest = image["sha256"]
        key = "h/cgczhk/eln/local/" + digest
        if content["gallery"]["order"]:
            require(
                db.execute(
                    """SELECT 1 FROM featureImage i JOIN featureRevisionImage p ON p.imageId=i.imageId
            JOIN imageRevision r ON r.id=p.imageRevisionId JOIN imageAssetVersion a ON a.id=r.assetVersionId
            WHERE i.featureId=? AND p.featureRevisionId=? AND i.intent='canonical' AND a.contentHash=? AND a.storageKey=?""",
                    (fid, prev, digest, key),
                ).fetchone(),
                fid,
            )
            continue
        require(
            not db.execute(
                "SELECT 1 FROM featureImage WHERE featureId=?", (fid,)
            ).fetchone(),
            fid,
        )
        if not count:
            db.execute(
                "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?,?,'migration','Local ELN book covers',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
                (TOKEN, actor),
            )
        iid, asset, rev = secrets.token_urlsafe(9), str(uuid.uuid4()), str(uuid.uuid4())
        db.execute(
            "INSERT INTO image(id,contributorId,cdn,env,publicId,contentHash,version,presentationMode) VALUES(?,?,'cloudflareR2','local',?,?,1,'contain')",
            (iid, actor, key, digest),
        )
        db.execute(
            "INSERT INTO imageAssetVersion VALUES(?,?,'local',?,?,?,?,?)",
            (asset, iid, key, digest, image["mime"], path.stat().st_size, TOKEN),
        )
        metadata = dict(
            version=1,
            presentationMode="contain",
            originalWidth=image["width"],
            originalHeight=image["height"],
            originalFilename=path.name,
            originalExtension=path.suffix[1:],
            contentHash=digest,
        )
        db.execute(
            "INSERT INTO imageRevision VALUES(?,?,NULL,?,?,?)",
            (rev, iid, asset, TOKEN, json.dumps(metadata)),
        )
        db.execute("INSERT INTO featureRevisionWriteScope VALUES(?,?)", (fid, TOKEN))
        db.execute(
            "INSERT INTO featureImage(featureId,imageId,intent,isPublished,localIsPublished) VALUES(?,?,'canonical',0,0)",
            (fid, iid),
        )
        content["gallery"] = dict(
            entries={
                iid: dict(
                    imageRevisionId=rev,
                    intent="canonical",
                    isPublished=False,
                    caption={},
                    alt={},
                )
            },
            order=[iid],
        )
        rid = TOKEN + "-" + fid
        db.execute(
            "INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence) VALUES(?,?,?,?,?,?,?)",
            (rid, fid, prev, TOKEN, json.dumps(content), state, version + 1),
        )
        require(
            db.execute(
                "UPDATE feature SET currentRevisionId=?,revisionVersion=revisionVersion+1 WHERE id=? AND currentRevisionId=?",
                (rid, fid, prev),
            ).rowcount
            == 1,
            fid,
        )
        db.execute(
            "DELETE FROM featureRevisionWriteScope WHERE featureId=? AND token=?",
            (fid, TOKEN),
        )
        count += 1
    return count


def main(apply):
    (source,) = STATE.glob("d1/*/d308*8f.sqlite")
    rows = inventory()
    files = []
    for _, image, path in rows.values():
        require(
            path.resolve().is_relative_to(DATA)
            and hashlib.sha256(path.read_bytes()).hexdigest() == image["sha256"],
            path,
        )
        image["mime"] = "image/webp" if path.suffix == ".webp" else "image/jpeg"
        files.append(dict(path=str(path), digest=image["sha256"], mime=image["mime"]))
    parent = (
        Path.home() / ".local/state/hype/backups"
        if apply
        else Path(tempfile.gettempdir())
    )
    parent.mkdir(parents=True, exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix="eln-covers-", dir=parent))
    target = folder / "v3" / source.relative_to(STATE)
    target.parent.mkdir(parents=True)
    print("Replica", target, flush=True)
    with sqlite3.connect(source.as_uri() + "?mode=ro", uri=True) as original:
        with sqlite3.connect(target) as backup:
            original.backup(backup)
            require(
                backup.execute("PRAGMA quick_check").fetchall() == [("ok",)], "Backup"
            )
    with sqlite3.connect(source if apply else target) as db:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        require(
            not db.execute("PRAGMA foreign_key_check").fetchone(), "Existing FK errors"
        )
        count = install(db, rows)
        require(count in (0, 26) and install(db, rows) == 0, "Partial import")
        require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Foreign keys")
        subprocess.run(
            [
                "bun",
                "run",
                str(ROOT / "scripts/eln/local-covers.ts"),
                str(STATE if apply else folder / "v3"),
            ],
            input=json.dumps(files),
            text=True,
            check=True,
        )
        print("Verified 26 objects and pins, added", count)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply-local", action="store_true")
    main(parser.parse_args().apply_local)
