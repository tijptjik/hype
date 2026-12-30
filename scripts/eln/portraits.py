"""Attach verified People portraits only after byte verification in the chosen storage namespace."""

import json
import hashlib
import secrets
import uuid
from pathlib import Path
from reading import PROJECT, require

ROOT = Path(__file__).parent
TOKEN = "eln-profile-portraits-v1"


def inventory(folder):
    rows = []
    for item in json.loads((ROOT / "portraits.json").read_text()):
        path = folder / item["isbn"]
        rows.append(
            dict(
                item,
                path=str(path),
                digest=item["sha256"],
                name=item["author"],
                role="author",
            )
        )
    for row in json.loads((ROOT / "data/2027/manifest.json").read_text())["records"]:
        image = row["images"].get("speakerPhoto")
        if not image:
            continue
        path = ROOT / "data/2027" / image["path"]
        require(
            path.name == "speaker.webp"
            and path.resolve().is_relative_to((ROOT / "data/2027").resolve()),
            path,
        )
        rows.append(
            dict(
                path=str(path),
                digest=image["sha256"],
                width=image["width"],
                height=image["height"],
                mime="image/webp",
                name=row["speaker"]["name"],
                featureId=row["featureId"],
                role="performer",
                source="ELN 2027 supplied portrait",
            )
        )
    for row in rows:
        require(
            hashlib.sha256(Path(row["path"]).read_bytes()).hexdigest() == row["digest"],
            row["featureId"],
        )
    return rows


def associate(db, rows, actor, namespace, verified):
    """Use an uploader's readback receipts. No implicit publication or overwriting curated portraits."""
    require(
        db.in_transaction and namespace in ("local", "preview", "production"),
        "Transaction and explicit namespace required",
    )
    for row in rows:
        digest = row["digest"]
        key = verified[digest]
        require(key and key.endswith(digest), "Missing verification")
        pid, raw, version, overrides, origin = db.execute(
            """SELECT p.id,p.profile,p.version,a.overrides,p.projectId FROM personAppearance a
        JOIN person p ON p.id=a.personId
        WHERE a.projectId=? AND a.featureId=? AND a.role=?""",
            (PROJECT, row["featureId"], row["role"]),
        ).fetchone()
        # A global credit does not authorize this project import to change its source.
        if origin != PROJECT:
            continue
        profile = json.loads(raw)
        names = json.loads(overrides).get("name", profile["name"])
        require(names and names.get("en") == row["name"], row["featureId"])
        if profile.get("portrait"):
            continue
        db.execute(
            "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) SELECT ?,?,'migration','ELN private profile images',strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id=?)",
            (TOKEN, actor, TOKEN),
        )
        iid, asset, rev = secrets.token_urlsafe(9), str(uuid.uuid4()), str(uuid.uuid4())
        db.execute(
            "INSERT INTO image(id,contributorId,cdn,env,publicId,contentHash,version,presentationMode) VALUES(?,?,'cloudflareR2',?,?,?,1,'contain')",
            (iid, actor, namespace, key, digest),
        )
        db.execute(
            "INSERT INTO imageAssetVersion VALUES(?,?,?,?,?,?,?,?)",
            (
                asset,
                iid,
                namespace,
                key,
                digest,
                row["mime"],
                Path(row["path"]).stat().st_size,
                TOKEN,
            ),
        )
        ext = row["mime"].split("/")[1]
        metadata = dict(
            version=1,
            presentationMode="contain",
            originalWidth=row["width"],
            originalHeight=row["height"],
            originalFilename="portrait." + ext,
            originalExtension=ext,
            contentHash=digest,
        )
        db.execute(
            "INSERT INTO imageRevision VALUES(?,?,NULL,?,?,?)",
            (rev, iid, asset, TOKEN, json.dumps(metadata)),
        )
        db.execute(
            "INSERT INTO personImage VALUES(?,?,?,?)",
            (PROJECT, pid, rev, row["source"]),
        )
        db.execute(
            "UPDATE person SET profile=json_set(profile,'$.portrait',?),version=version+1,actorId=? WHERE projectId=? AND id=? AND version=?",
            (rev, actor, PROJECT, pid, version),
        )
