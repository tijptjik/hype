# European Literature Night archive · Refs #194

This local content migration is independent of D1 schema rollout. Run
`dev-check python3 scripts/eln/test_history.py SNAPSHOT.sqlite` from the repository
root. The command opens its input read-only and rehearses an in-memory copy, including a
late failure and a second pass. The migration entry point is `history.migrate(db)` on a
dedicated SQLite connection. It records one migration change set, `eln-history-v1`. No
live database is targeted by either CLI. Do not run the old `editions.py` seed first. A
competing annual programme or schedule requires review.

## Schedule evidence

The archive uses the historical sessions below in Asia/Hong_Kong. The old editorial
nine-start convention in [the legacy import](README.md) differs in 2024 and 2026. Each
reading lasts ten minutes by editorial instruction. In 2024 the published half-hour
sessions determine the starts, with twenty minutes left between readings. Programme
opening and closing times remain independent of reading duration. The migration checks
all 332 readings, including the 81 existing 2027 readings, and stops for review if any
duration differs from 600 seconds.

| Edition           | Evidence and decision                                                                                                                                                                                                                                                                                                                                                                                                   | Stops × sessions |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 16 November 2024  | [Italian Cultural Institute](https://iichongkong.esteri.it/en/gli_eventi/calendario/literature-night-hong-kong-2024-free-event/) lists six half-hour sessions, 15:30 to 18:30.                                                                                                                                                                                                                                          | 4 × 6            |
| 17 September 2025 | [Festival](https://www.festival.org.hk/newsdetails/european-literature-night-2025/) and [Bookazine](https://bookazine.com.hk/pages/european-literature-night-2025) give 18:00 to 22:30. [Spanish consulate](https://www.exteriores.gob.es/Consulados/hongkong/en/Comunicacion/Noticias/Paginas/Articulos/20250818_not1.aspx) gives ten minutes plus twenty for travel. Omit the disputed 17:30 start. Last start 22:00. | 13 × 9           |
| 27 February 2026  | [Goethe-Institut](https://www.goethe.de/ins/hon/en/bib/el6.html) as recorded in [the original source notes](README.md). Ten ten-minute readings from 18:00 through 22:30, ending 22:40. The source returned HTTP 403 at recheck.                                                                                                                                                                                        | 11 × 10          |

The programme owns the year layer. Each schedule and concrete reading targets one book
Feature. The public query suppresses the matching virtual start when its concrete
reading exists. Historical addresses stay tied to the published Feature. The 2027
programme and its 81 reading revisions are outside the write set.

## Venue decisions

The provisional 2027 import copied Red Queen's former coordinates. The old single-use
Locations were unlinked on 24 November. Host organisations describe sponsorship and are
not venue assignments. Use the reviewed Feature geometry and spatial cells only when the
current shared Location confirms the same point. Preserve original address text and
credits. A moved pin queues normal division refresh through the database trigger. These
checks do not run the queue.

- 2024 My Stupid Intentions and 2025 Perfection match La Biblioteca. Sad Tiger matches
  La Galerie Paris 1839. The Alaska Sanders Affair matches Wyndham Social.
- 2027 Jacaranda matches Parenthèses. The German reading matches Print Art Contemporary
  at PMQ, using its reviewed correction rather than the raw multi-site source point in
  Shek Kip Mei. Herscht 07769 and Listen match Wyndham Social.
- Wyndham Social is the operational venue, separate from the building at 33 Wyndham
  Street. Social Gallery, Social Hall and Social Studio all have the venue point
  (114.15512617, 22.280439) and no separate placement. Retain The Factory's Gallery
  association. Neither “Social Commons” nor “Exhibition area” proves an Area match.
- No confirmed venue for Ceilings. Land names Bookazine Landmark, which has no verified
  current Location here. Do not substitute Tai Kwun or Lyndhurst Terrace. These two
  still have provisional coordinates. Retain the existing Italian Library, Spanish World
  and Bookazine Social links.
- No confirmed active targets for TASCHEN, Project House, COMMAA, Taste Library or
  Ztoryhome. The 2025 line-up places The End at Taste Library while the current Feature
  links to La Biblioteca. Preserve the current association for review. The 2026
  Parenthèses entry has an unresolved Location. Do not merge identities.
