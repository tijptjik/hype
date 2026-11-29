"""Replay pending D1 migrations on a schema-only database and guard table drops."""

import re
import sqlite3
import sys
from contextlib import closing
from pathlib import Path


def schema_statements(sql: str) -> str:
    """Keep whole schema statements, including trigger bodies, for the empty replay."""
    statements = []
    start = 0
    for end in (match.end() for match in re.finditer(";", sql)):
        statement = sql[start:end]
        if not sqlite3.complete_statement(statement):
            continue
        start = end
        head = re.match(r"(?:\s+|--[^\n]*(?:\n|$)|/\*[\s\S]*?\*/)*(\w+)", statement)
        # Data guards and backfills require live rows and run during the real D1 apply.
        if head and head[1].upper() in {"INSERT", "UPDATE", "DELETE", "REPLACE", "WITH"}:
            continue
        statements.append(statement)

    # SQLite accepts a final statement without a semicolon.
    tail = sql[start:]
    if tail.strip():
        if sqlite3.complete_statement(tail + "\n;"):
            return "\n".join([*statements, schema_statements(tail + "\n;")])
        raise ValueError("Incomplete SQL statement")
    return "\n".join(statements)


def check(schema: Path, migrations: list[Path]) -> None:
    """Carry the schema forward in Wrangler order, stopping before a destructive drop."""
    with closing(sqlite3.connect(":memory:", cached_statements=0)) as db:
        db.executescript(schema.read_text(encoding="utf-8"))
        db.execute("PRAGMA foreign_keys = ON")

        for migration in migrations:
            blocked = []

            def authorize(action, table, _column, _database, _source):
                if action != sqlite3.SQLITE_DROP_TABLE:
                    return sqlite3.SQLITE_OK

                # SQLite invokes the authorizer before the parent or its references are removed.
                blocked.extend(
                    (table, child, on_delete)
                    for child, on_delete in db.execute(
                        """
                        SELECT child.name, fk.on_delete
                        FROM sqlite_schema AS child, pragma_foreign_key_list(child.name) AS fk
                        WHERE child.type = 'table'
                          AND child.name != ? COLLATE NOCASE
                          AND fk."table" = ? COLLATE NOCASE
                          AND fk.on_delete IN ('CASCADE', 'SET NULL', 'SET DEFAULT')
                        """,
                        (table, table),
                    )
                )
                return sqlite3.SQLITE_DENY if blocked else sqlite3.SQLITE_OK

            print(f"Checking {migration.name}", flush=True)
            db.set_authorizer(authorize)
            try:
                sql = schema_statements(migration.read_text(encoding="utf-8"))
                db.executescript(f"BEGIN;\n{sql}\n;\nCOMMIT;")
            except sqlite3.Error as error:
                if blocked:
                    parent, child, action = blocked[0]
                    raise ValueError(
                        f"{migration.name}: dropping {parent} triggers ON DELETE "
                        f"{action} on {child}"
                    ) from error
                raise ValueError(f"{migration.name}: {error}") from error
            except ValueError as error:
                raise ValueError(f"{migration.name}: {error}") from error
            finally:
                db.set_authorizer(None)


if __name__ == "__main__":
    try:
        check(Path(sys.argv[1]), [Path(name) for name in sys.argv[2:]])
    except (ValueError, OSError, sqlite3.Error) as error:
        sys.exit(str(error))
