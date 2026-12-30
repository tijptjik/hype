# ELN Hardcover and Dutch programme · [#195](https://github.com/tijptjik/hype/issues/195)

[Migration 0324](../../migrations/0324_eln_hardcover_dutch.sql) follows the 0323
catalogue. The previous [coverage figures](book-locales.md) describe 0323 only. This
migration compares the exact 0318 link payload against both the live selection and the
accepted revision. Old URLs inside the SQL are comparison values only. Edited links are
skipped. Historical revisions keep their original contents.

## Hardcover evidence

The [37-row register](data/hardcover.csv) records the programme ISBN and the matched
ISBN separately. For each of 35 matches, open the
[BookInfo Hardcover API](https://hardcover.bookinfo.pro/) at `/book/isbn/{matchedISBN}`.
Check the author name, work title, work ID and edition ISBN against the register. The
target comes directly from `Works[].Url`. Nineteen matches use the catalogue ISBN and
sixteen use another edition of the same work. All links go to the work, including the
five previous edition links. No venue, cover or programme ISBN changes. The label is
**Hardcover** in all three locales.

For example, [the Dutch edition](https://hardcover.bookinfo.pro/book/isbn/9789029526227)
identifies [Grand Hotel Europa](https://hardcover.app/books/grand-hotel-europa).
[Attila Bartis’s author record](https://hardcover.bookinfo.pro/author/372952) and
[Hungarian edition](https://hardcover.bookinfo.pro/book/isbn/9789631433456) identify The
End as A vége. [Felix Austria](https://hardcover.bookinfo.pro/book/isbn/9786176790822)
uses its Ukrainian title Фелікс Австрія. Hardcover’s website served a browser challenge,
so verification used catalogue metadata rather than visual page checks.

[Migration 0326](../../migrations/0326_eln_supplied_hardcover.sql) fills the two gaps
left by 0324 with the exact user-supplied work pages for
[The Factory](https://hardcover.app/books/the-factory-2024) and
[(IN)Visible](https://hardcover.app/books/in-visible). This brings coverage to 37 works
and 111 labels. The register leaves the unverified metadata fields blank for these two.
The earlier ISBN checks and author searches did not return usable records.

- The Factory by Ihor Mysiak. Checked 9781961654242 and 9781961654259, plus
  [Завод](https://tempora.com.ua/shop/zavod), 9786175695616.
  [Chytomo](https://chytomo.com/vykhodyt-anhlijskyj-pereklad-romanu-zavod-vijskovoho-ihoria-mysiaka/)
  ties the Ukrainian novel to the
  [English edition](https://www.atthisarts.com/product/the-factory/).
- (IN)Visible by Ivan Baidak. Checked 9781771838528 and 9781771838535, plus
  [(Не)помітні](https://vivat.com.ua/product/nepomitni/), 9789669822673. Compare the
  [author’s description](https://ivanbaidak.com/books/).

Run `dev-check python scripts/eln/hardcover.py` to check the reviewed SQL values. Use
`--write` to regenerate the 0326 block before release. After application use a new
migration for further corrections. Run
`dev-check python scripts/eln/verify_hardcover.py /path/to/0323.sqlite` to rehearse on
disposable copies, including replay and an edited link.

## Dutch programme

The user supplied the name **Consulate General of the Netherlands in Hong Kong and
Macao**. Reuse the existing option for Grand Hotel Europa (2026) and Listen (2027). The
nine recurring Listen readings reference the same feature. The 2024 and 2025 catalogues
have no Dutch entry. The historical import uses the pre-0301 label to keep the original
catalogue migration reproducible. The current label belongs to 0324.

## Grand Hotel Europa

[The author’s book page](https://iljapfeijffer.com/werk/proza/grand-hotel-europa/)
separates honours from nominations. It supplies the Trouw Publieksprijs win and Cutting
Edge Awards nomination. No career awards, bestseller rankings or prizes for La Superba
are assigned to this novel.

- [CPNB](https://cpnb.nl/nieuws/gouden-boek-voor-grand-hotel-europa/) awarded the Gouden
  Boek on 3 November 2020 for sales exceeding 200,000.
- [Tzum’s announcement](https://www.tzum.info/2019/03/nieuws-dit-zijn-de-zes-verwachte-genomineerden-voor-de-libris-literatuur-prijs-2019/)
  lists the six 2019 Libris finalists.
- [CPNB](https://cpnb.nl/nieuws/genomineerden-ns-publieksprijs-2019-bekend/) confirms
  the NS nomination. The [official archive](https://www.nspublieksprijs.nl/eregalerij)
  names Martine Bijl as winner.
- The author uses 2019 for the E. du Perronprijs.
  [The March 2019 announcement](https://www.tzum.info/2019/03/nieuws-withuis-leyers-en-pfeijffer-genomineerd-voor-de-e-du-perronprijs/)
  identifies the 2018 prize cycle.
  [Jan Leyers won](https://www.tzum.info/2019/04/nieuws-e-du-perronprijs-compleet-met-textielobject-naar-jan-leyers/).
- The
  [2019 BookSpot archive](https://www.boekenbonliteratuurprijs.nl/edities/2019-fictie/)
  specifically notes the novel’s absence.
