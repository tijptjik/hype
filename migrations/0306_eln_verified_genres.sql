-- Refs #195. Verified classifications and exact sources in scripts/eln/genres.md.
-- Match the work and its author. Skip edited selections and preserve prior revisions.
CREATE TABLE _elnEvidence(fid TEXT PRIMARY KEY,title TEXT,author TEXT,genre TEXT,hant TEXT,hans TEXT);
INSERT INTO _elnEvidence VALUES
('eln2024Spot002', 'The Lake', 'Bianca Bellová', 'Fiction', '小說', '小说'),
('eln2024Spot003', 'My Stupid Intentions', 'Bernardo Zannoni', 'Fiction', '小說', '小说'),
('eln2024Spot004', 'Dear Dickhead', 'Virginie Despentes', 'Contemporary Fiction', '當代小說', '当代小说'),
('eln2025Book007', 'Dubliners', 'James Joyce', 'Short Stories', '短篇小說', '短篇小说'),
('eln2025Book008', 'The City of Mist', 'Carlos Ruiz Zafón', 'Historical Fiction', '歷史小說', '历史小说'),
('eln2025Book009', 'First Blood', 'Amélie Nothomb', 'Biographical Fiction', '傳記小說', '传记小说'),
('eln2025Book011', 'The Alaska Sanders Affair', 'Joël Dicker', 'Crime', '犯罪小說', '犯罪小说'),
('eln2025Book012', 'The Factory', 'Ihor Mysiak', 'Fantasy', '奇幻小說', '奇幻小说'),
('eln2025Book013', 'Poems New and Collected', 'Wisława Szymborska', 'Poetry', '詩歌', '诗歌'),
('eln2027BookCZ', 'Ceilings', 'Zuzana Brabcová', 'Fiction', '小說', '小说'),
('eln2027Slot05', 'The Letter Carrier', 'Francesca Giannone', 'Historical Fiction', '歷史小說', '历史小说'),
('eln2027Slot07', 'Listen', 'Sacha Bronwasser', 'Crime', '犯罪小說', '犯罪小说');
DELETE FROM _elnEvidence WHERE NOT EXISTS (
 SELECT 1 FROM feature f JOIN personAppearance a ON a.featureId=f.id AND a.role='author'
 JOIN person p ON p.id=a.personId AND p.projectId=f.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 LEFT JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle'
 LEFT JOIN featureProperty g ON g.featureId=f.id AND g.propertyId='ROKJk1yKoRyh'
 WHERE f.id=_elnEvidence.fid AND f.projectId='vGBvWfSZNELM' AND NOT f.isArchived
 AND coalesce(b.value,i.title)=_elnEvidence.title
 AND coalesce(json_extract(a.overrides,'$.name.en'),json_extract(p.profile,'$.name.en'))=_elnEvidence.author
 AND g.propertyValueId IS NULL AND coalesce(g.value,'')='' AND g.valueJson IS NULL);
CREATE TABLE _elnRun(project TEXT PRIMARY KEY,actor TEXT,token TEXT);
INSERT INTO _elnRun SELECT 'vGBvWfSZNELM',actorId,'eln-genres-v3' FROM revisionChangeSet
 WHERE id='eln-catalogue-v2' AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-genres-v3')
 AND EXISTS(SELECT 1 FROM _elnEvidence);
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN book genres from publisher and catalogue records',datetime('now') FROM _elnRun;
INSERT INTO propertyCatalogRevisionWrite SELECT 'project',project,token FROM _elnRun;
INSERT INTO featureRevisionWriteScope SELECT fid,token FROM _elnEvidence,_elnRun;

-- Extend the project dropdown without renumbering existing options.
WITH missing AS (SELECT DISTINCT genre FROM _elnEvidence,_elnRun WHERE NOT EXISTS(
 SELECT 1 FROM propertyValue WHERE propertyId='ROKJk1yKoRyh' AND lower(trim(value))=lower(genre)))
INSERT INTO propertyValue(id,propertyId,rank,value)
 SELECT 'eln-genre-'||replace(lower(genre),' ','-'),'ROKJk1yKoRyh',
 (SELECT max(rank) FROM propertyValue WHERE propertyId='ROKJk1yKoRyh')+row_number() OVER(ORDER BY genre),genre FROM missing;
INSERT OR IGNORE INTO propertyValueI18n(propertyValueId,locale,value,valueGen)
 SELECT v.id,j.value,CASE j.value WHEN 'en' THEN e.genre WHEN 'zh-hant' THEN e.hant ELSE e.hans END,0
 FROM _elnEvidence e JOIN propertyValue v ON v.propertyId='ROKJk1yKoRyh' AND lower(trim(v.value))=lower(e.genre),
 json_each('["en","zh-hant","zh-hans"]') j,_elnRun;
INSERT INTO featureProperty(featureId,propertyId,propertyValueId)
 SELECT e.fid,v.propertyId,min(v.id) FROM _elnEvidence e JOIN propertyValue v
 ON v.propertyId='ROKJk1yKoRyh' AND lower(trim(v.value))=lower(e.genre),_elnRun GROUP BY e.fid
 ON CONFLICT(featureId,propertyId) DO UPDATE SET propertyValueId=excluded.propertyValueId;

-- Change only the Genre option map on the accepted catalogue.
CREATE TABLE _elnDefinition(pid TEXT PRIMARY KEY,entry TEXT);
INSERT INTO _elnDefinition SELECT 'ROKJk1yKoRyh',json_set(json_extract(r.content,'$.ROKJk1yKoRyh'),
 '$.values',(SELECT json_group_object(v.id,json_object('record',json_object('rank',v.rank,'value',v.value),'i18n',
 (SELECT json_group_object(locale,json_object('value',t.value,'valueGen',json(CASE t.valueGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM propertyValueI18n t WHERE t.propertyValueId=v.id)))
 FROM propertyValue v WHERE v.propertyId='ROKJk1yKoRyh'))
 FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.scope='project' AND h.resourceId=project
 JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId;
INSERT INTO propertyCatalogRevision SELECT token,'project',project,r.id,token,json_set(r.content,'$.ROKJk1yKoRyh',json(entry))
 FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.scope='project' AND h.resourceId=project
 JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId,_elnDefinition;
UPDATE propertyCatalogRevisionHead SET currentRevisionId=token,generation=generation+1 FROM _elnRun WHERE scope='project' AND resourceId=project;

-- Append feature revisions, keeping publication, placement and pinned galleries intact.
CREATE TABLE _elnFields(fid TEXT PRIMARY KEY,pid TEXT,entry TEXT);
INSERT INTO _elnFields
 SELECT fp.featureId,pid,json_object('selection',json_object('value',fp.value,'valueJson',fp.valueJson,'propertyValueId',fp.propertyValueId,
 'definition',json_set(json_remove(json_extract(d.entry,'$.record'),'$.projectId','$.organisationId','$.hubId','$.scope','$.isUserContributable','$.isDefaultEnabled'),
 '$.labels',(SELECT json_group_object(locale,json_object('value',label,'generated',json(CASE labelGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM propertyI18n WHERE propertyId=pid),
 '$.selectedOption',json((SELECT json_object('id',v.id,'value',v.value,'translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM propertyValueI18n t WHERE t.propertyValueId=v.id)) FROM propertyValue v WHERE v.id=fp.propertyValueId)))),
 'translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM featurePropertyI18n t WHERE t.featureId=fp.featureId AND t.propertyId=pid))
 FROM featureProperty fp JOIN _elnDefinition d ON d.pid=fp.propertyId WHERE fp.featureId IN(SELECT fid FROM _elnEvidence);
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.properties.ROKJk1yKoRyh',json(entry)),r.recordState,f.revisionVersion+1
 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId JOIN _elnFields ON fid=f.id,_elnRun;
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1 FROM featureRevisionWriteScope w WHERE w.featureId=feature.id AND w.token IN(SELECT token FROM _elnRun);
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun);
DELETE FROM propertyCatalogRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
DROP TABLE _elnFields;
DROP TABLE _elnDefinition;
DROP TABLE _elnRun;
DROP TABLE _elnEvidence;
