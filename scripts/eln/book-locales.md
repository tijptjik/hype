# ELN book locales and editions · [#195](https://github.com/tijptjik/hype/issues/195)

[Migration 0323](../../migrations/0323_eln_book_locales.sql) follows
[0322](../../migrations/0322_eln_book_title_names.sql) on an installation with the
[ELN catalogue](import-2027.md). It contains its own copy and source guards. It needs no
spreadsheet, network, local operator or history specific to the development database. An
installation without the catalogue and version 4 naming rule skips the update. The
migration does not provision missing editions or media.

## Scope and rehearsal

The 37 book records comprise four in 2024, thirteen in 2025, eleven in 2026 and nine in 2027.
The other project feature is outside the allowlist. Each book has a title, publisher,
ISBN, country, genre, edition language, synopsis and description. Country, genre and
host use translated options. Book title, ISBN, publisher and translator are single
canonical values. The title rule continues to display the book title in each locale.
People and their biographies belong to separate records.

The English synopsis supplies seven missing English descriptions. The shorter Chinese
synopses from 0301 expand only on a source match. New descriptions retain the extra
publication credit for Ceilings. Existing Chinese descriptions for (IN)Visible remain
untouched. The address follows the corresponding English venue text. Ceilings and The
Letter Carrier have no venue in the [programme](data/2027/books.csv). All 66 existing
link labels already cover the three languages, including stock and edition qualifiers.
[Bookazine](bookazine.md) has 29 listings and Hardcover has 37 links, including search
links. The book migration leaves retailer stock and links unchanged.

Run from the Git root with Python 3.12 or later and the 0322 preview database.

```sh
dev-check python scripts/eln/verify_book_locales.py /path/to/0322.sqlite
```

The [rehearsal](verify_book_locales.py) opens the source read-only and applies the SQL
twice per memory copy with triggers and foreign keys enabled. It checks the preview, a
simulated seed without the local Ukrainian credits or Chinese rows, later edits and a
project mismatch. The full cases check revision parents, galleries, selections,
translations, title outputs, link labels, list lengths, scope cleanup and integrity. The
seed simulation is not a production export. Compare coverage after applying to a release
copy. A skipped field can indicate a newer edit or a different source edition.

## Edition decisions

- [World Editions](https://www.worldeditions.org/product/about-people/) pairs About
  People with Alta L. Price and US ISBN 9781642861334.
- [The Book of Mother](https://books.google.com/books?vid=ISBN9781982108793&hl=en)
  supplies a documented 2022 Simon & Schuster English reference edition translated by
  Leslie Camhi. The physical copy used at the reading is unknown.
- [The Lake’s Water Is Never Sweet](https://books.google.com/books?vid=ISBN9781954118669&hl=en)
  credits Hope Campbell Gustafson and identifies the Campiello win and Strega final.
- [Guernica’s 2022 edition](https://books.google.com/books?vid=ISBN9781771838528&hl=en)
  credits Hanna Leliv and Isaac Stackhouse Wheeler for Ivan Baidak’s (IN)Visible. The
  Ukrainian Society of Hong Kong reproduces the local host correction. It follows the
  country and 2027 host, with no independent confirmation for 2026. The migration
  requires the Ukraine selection and that exact host option.
- [Grasset](https://www.grasset.fr/livre/jacaranda-9782246831457/) confirms the
  organiser’s French Jacaranda. Correct the blanket English default from 0301 for that
  ISBN only. The existing translator credit refers to Sarah Ardizzone’s
  [Chatto & Windus edition](https://www.penguin.co.uk/books/470149/jacaranda-by-faye-gael/9781784746063),
  ISBN 9781784746063. The schema has one ISBN per reading. Keep the supplied French one.
- The 31 translator credits leave five English originals (Dubliners, Land, The Bee
  Sting, A Brief History of Living Forever and Add Cyanide to Taste) and one unresolved
  translation.
  [The City of Mist](https://www.weidenfeldandnicolson.co.uk/titles/carlos-ruiz-zafon/the-city-of-mist/9781474623131/)
  has no translator credit on the UK publisher page.
  [Google Books](https://books.google.com/books?vid=ISBN9781474623131&hl=en) repeats the
  author as translator. That alone does not establish self-translation.

## Distinctions

The 30 populated lists contain 60 aligned entries per locale, including nominations,
editorial selections and explicitly attributed author honours. These are not 60 wins.
See [earlier evidence](edition-evidence.md) and the
[2027 programme](data/2027/books.csv) for inherited lists.

- [Franceinfo](https://www.francetvinfo.fr/culture/livres/prix-litteraires/prix-medicis-les-femmes-dont-virginie-despentes-grandes-favorites-a-l-issue-de-la-seconde-selection_5411038.html)
  places Dear Dickhead in the 2022 Médicis second selection.
  [The German Book Prize archive](https://www.deutscher-buchpreis.de/archiv/jahr/2021)
  lists Glorious People under its German title Im Menschen muss alles herrlich sein on
  the longlist. [Gerta](https://books.google.com/books?vid=ISBN9781542043144&hl=en)
  identifies the Magnesia Litera win.
- [Karmen Špiljak](https://www.karmenspiljak.com/add-cyanide-to-taste/) identifies the
  IndieReader short story win.
  [About People](https://books.google.com/books?vid=ISBN9781642861334) identifies the
  World Literature Today selection. The
  [German novel entry](https://de.wikipedia.org/wiki/%C3%9Cber_Menschen#Auszeichnungen)
  records the Bayern 2 audience award.
- The Book of Mother record above distinguishes the Sagan and Marie Claire wins, the
  2022 International Booker longlist and two editorial selections.
  [New Directions](https://www.ndbooks.com/book/satantango/) records the 2013 Best
  Translated Book Award for Satantango. The
  [2025 Nobel](https://www.nobelprize.org/prizes/literature/2025/summary/) belongs to
  Krasznahorkai.
- [Sara Mesa’s bibliography](https://es.wikipedia.org/wiki/Sara_Mesa) and the
  [Cálamo list](https://es.wikipedia.org/wiki/Premios_C%C3%A1lamo) identify The Family.
  Penguin confirms Jacaranda’s Renaudot and Choix Goncourt in 28 countries. Listen
  separates the two editorial selections. For Felix Austria the programme and
  [author chronology](https://en.wikipedia.org/wiki/Sofia_Andrukhovych) disagree on the
  Visegrad year, so omit that year and label the author distinctions.
- No sufficiently established list was added for The End, Dubliners, The City of Mist,
  The Alaska Sanders Affair, A Brief History of Living Forever, Grand Hotel Europa or
  (IN)Visible. For example, the
  [author note for The End](https://books.google.com/books?vid=ISBN9781953861429&hl=en)
  credits Tranquility. The
  [2025 programme](https://www.exteriores.gob.es/Consulados/hongkong/en/Comunicacion/Noticias/Paginas/Articulos/20250818_not1.aspx)
  groups organisers and identifies readers and venues. It does not establish each
  individual host. Leave the other 23 host selections open.
