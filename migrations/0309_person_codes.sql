-- Stable name-based codes are separate from immutable IDs and profile revision history.
-- Use the same allocator for existing rows, the editor, and future bulk imports.
CREATE TABLE IF NOT EXISTS personCode (
 personId TEXT PRIMARY KEY REFERENCES person(id) ON DELETE CASCADE,
 code TEXT NOT NULL UNIQUE CHECK(length(code)>0)
);
-- SQLite lower() only covers ASCII. Fold Latin diacritics, preserve non-Latin names,
-- skip apostrophes and combining marks, and collapse consecutive separators.
CREATE VIEW IF NOT EXISTS personCodeSeed AS
WITH RECURSIVE
source AS (
 SELECT p.id,substr(coalesce(nullif(trim(json_extract(p.profile,'$.name.en')),''),
 (SELECT trim(value) FROM json_each(p.profile,'$.name') WHERE trim(value)<>'' ORDER BY key LIMIT 1)),1,120) name
 FROM person p WHERE NOT EXISTS(SELECT 1 FROM personCode c WHERE c.personId=p.id)
),
-- Drop titles and the explicit affiliation from the supplied name strings only.
names AS (
 SELECT id,CASE WHEN name='Attila Gönczy, VULGO Theatre' THEN 'Attila Gönczy'
 WHEN lower(substr(name,1,4)) IN ('ms. ','dr. ','mr. ') THEN ltrim(substr(name,5))
 ELSE name END name FROM source
),
letters(base,forms) AS (VALUES
 ('a','ÀÁÂÃÄÅĀĂĄàáâãäåāăą'),('ae','Ææ'),('c','ÇĆČĈĊçćčĉċ'),('d','ÐĎĐðďđ'),
 ('e','ÈÉÊËĒĔĖĘĚèéêëēĕėęě'),('g','ĜĞĠĢĝğġģ'),('h','ĤĦĥħ'),('i','ÌÍÎÏĨĪĬĮİìíîïĩīĭįı'),
 ('j','Ĵĵ'),('k','Ķķ'),('l','ŁĹĻĽłĺļľ'),('n','ÑŃŅŇñńņň'),('o','ÒÓÔÕÖØŌŎŐòóôõöøōŏő'),
 ('oe','Œœ'),('r','ŔŖŘŕŗř'),('s','ŚŜŞŠȘśŝşšș'),('ss','ßẞ'),('t','ŢŤȚţťț'),
 ('u','ÙÚÛÜŨŪŬŮŰŲùúûüũūŭůűų'),('w','Ŵŵ'),('y','ÝŸŶýÿŷ'),('z','ŹŻŽźżž')
),
parts(id,tail,ch,slug) AS (
 SELECT id,substr(name,2),substr(name,1,1),'' FROM names
 UNION ALL
 SELECT id,substr(tail,2),substr(tail,1,1),slug||CASE
 WHEN ch GLOB '[a-zA-Z0-9]' THEN lower(ch)
 WHEN ch IN ('''','’','‘') OR unicode(ch) BETWEEN 768 AND 879 THEN ''
 WHEN base IS NOT NULL THEN base
 WHEN unicode(ch)>191 AND unicode(ch) NOT BETWEEN 8192 AND 8303 AND ch NOT IN ('　','，','。','、') THEN ch
 WHEN slug='' OR substr(slug,-1)='-' THEN '' ELSE '-' END
 FROM parts LEFT JOIN letters ON instr(forms,ch)>0 WHERE ch<>''
)
SELECT id,coalesce(nullif(rtrim(slug,'-'),''),lower(hex((SELECT name FROM names WHERE names.id=parts.id)))) base
FROM parts WHERE ch='';
-- Unique suffixes disambiguate homonyms without merging them or using event metadata.
CREATE VIEW IF NOT EXISTS personCodeAllocation AS
WITH RECURSIVE candidates(id,base,n,code) AS (
 SELECT id,base,1,base FROM personCodeSeed
 UNION ALL SELECT id,base,n+1,base||'-'||(n+1) FROM candidates
 WHERE EXISTS(SELECT 1 FROM personCode c WHERE c.code=candidates.code)
)
SELECT id,code FROM candidates WHERE NOT EXISTS(SELECT 1 FROM personCode c WHERE c.code=candidates.code);
CREATE TRIGGER IF NOT EXISTS person_code_create AFTER INSERT ON person BEGIN
 INSERT INTO personCode SELECT id,code FROM personCodeAllocation WHERE id=NEW.id;
END;
-- Assign one row at a time so a duplicate name observes every previously taken code.
CREATE TABLE _personCodeQueue(id TEXT PRIMARY KEY);
CREATE TRIGGER _personCodeNext AFTER INSERT ON _personCodeQueue BEGIN
 INSERT INTO personCode SELECT id,code FROM personCodeAllocation WHERE id=NEW.id;
END;
INSERT INTO _personCodeQueue SELECT id FROM personCodeSeed ORDER BY id;
DROP TABLE _personCodeQueue;
