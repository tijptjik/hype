# ELN 2027 local import

Use the organiser's private `data/2027/manifest.json` with the existing backfill. Keep
the source bundle and portraits outside Git. This import creates no media. The 2027
workbook headers supply the host names, supplemented by Czechia's existing host
classification. The user confirmed Alliance Française for France. Penguin credits Sarah
Ardizzone for
[the English edition of Jacaranda](https://www.penguin.co.uk/books/470149/jacaranda-by-faye-gael/9781784746063)
(ISBN 9781784746063). Keep the original edition metadata separate.

After the guarded schema workflow through 0293, run
`dev-check python3 scripts/eln/import_2027.py COPY.sqlite` for a disposable rehearsal.
The CLI copies the database into memory and checks a second pass. The organiser
confirmed 20 February 2027 in Asia/Hong_Kong and nine ten-minute readings at each stop.
Starts run from 18:00 through 22:00 at half-hour intervals. The final reading ends at
22:10.

The local migration entry point is `import_2027.migrate(db, actor)`. Use a dedicated
SQLite connection with no other writers, the authorised local operator ID and a verified
consistent backup. The import is separate from D1 schema migrations. It removes Belgium
and Finland and their dedicated history. It temporarily drops five deletion guards
inside the transaction and restores their original definitions before commit. Any failed
check rolls back the batch. Restore the backup with writers stopped for recovery.

The import adds the draft programme, nine directly linked schedules and 81 draft
programme slots. Existing editorial heads are never replaced on rerun. Do not enable
publication until venue geometry and location associations have been reviewed. The
supplied addresses are textual and the original provisional points are retained. Czechia
and Italy lack venues. Ireland lacks a reader. Czechia’s confirmed performer is supplied
in `data/2027-speaker-additions.json` for older private manifests. Migration 0311 adds
the same credit to migrated programmes. Cover and portrait permissions need separate
review.

## Catalogue and media replay

For the existing 0294 source snapshot, run the source import before 0295–0305. 0296
publishes the programme when its prerequisites match. 0297 removes the obsolete venue
fields from layers. 0299 and 0300 supply List and People. 0301 migrates the credits,
Host, Awards and localized catalogue, and retires legacy fields. 0302 resolves Mocha.
Once 0301 has run the importer checks the nine author credits and returns without
recreating legacy definitions. Never use a fresh source import to replace manual
location associations.

0303 and 0304 publish existing ELN image links. 0305 restores the 26 missing cover and
13 portrait associations from verified object receipts on the source snapshot with 11
existing covers. The local path segment in object keys is literal in both storage
environments. SQL cannot upload bytes. Verify originals against the SHA-256 receipts in
the raw bucket and generated sizes in the delivery bucket before applying. Publication
leaves rights metadata unchanged. Rehearse on a migrated copy with
`dev-check python scripts/eln/catalogue.py COPY.sqlite --actor OPERATOR`. This checks
replay, foreign keys and unchanged location links in memory.

The
[Czech consulate report](https://mzv.gov.cz/hongkong/en/archive_of_news_and_events/evropska_noc_literatury.html)
supplies two 2025 portraits. The
[Spanish consulate programme](https://www.exteriores.gob.es/Consulados/hongkong/en/Comunicacion/Noticias/Paginas/Articulos/20250818_not1.aspx)
credits Nancy Chui & friends collectively. Keep ensemble credits intact. Hardcover genre
evidence uses ISBN matches via hardcover.bookinfo.pro and only the first explicit genre
for the single-select field. Missing matches remain unassigned. Portrait source URLs and
digests are recorded in 0305.

Apply through 0320 after the original source import. Revision three of the 2027 reading
template uses Book title alone. Migration 0317 aligns the four editions, 0318 adds
Hardcover, 0319 adds [reviewed metadata](edition-evidence.md) and 0320 adds
[verified Bookazine links](bookazine.md). Refresh stock labels when rechecking the
retailer. They reflect the dated review.

## Global People references

Migration 0330 records the original project's organisation for each new identity,
including bulk inserts. Existing IDs, profile history and image grants stay intact.

For confirmed cross-project translators, pass `--person-map PATH` to
`scripts/eln/translator_people.py`. Supply a local JSON object mapping credited names to
reviewed person IDs. The importer accepts published global profiles and the project's
own private profiles. It never equates two projects' people by name alone. Existing
lineups are left intact on replay. The portrait importer skips other projects' profiles
because a credit does not grant permission to edit the person.
