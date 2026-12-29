-- Refs #195. User selected historical for Felix Austria. Reuse the localized Historical Fiction option.
CREATE TABLE _elnEvidence(fid TEXT PRIMARY KEY,title TEXT,author TEXT,genre TEXT);
INSERT INTO _elnEvidence VALUES ('eln2027Slot09','Felix Austria','Sophia Andrukhovych','Historical Fiction');
DELETE FROM _elnEvidence WHERE NOT EXISTS (
 SELECT 1 FROM feature f JOIN personAppearance a ON a.featureId=f.id AND a.role='author'
 JOIN person p ON p.id=a.personId AND p.projectId=f.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 LEFT JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle'
 LEFT JOIN featureProperty g ON g.featureId=f.id AND g.propertyId='ROKJk1yKoRyh'
 WHERE EXISTS(SELECT 1 FROM propertyValue v WHERE v.propertyId='ROKJk1yKoRyh' AND v.value=_elnEvidence.genre)
 AND f.layerId='zJJawV9ay56p' AND a.edition='eln-2027'
 AND EXISTS(SELECT 1 FROM featureProperty isbn WHERE isbn.featureId=f.id AND isbn.propertyId='eln_isbn' AND isbn.value='9780674291393')
 AND EXISTS(SELECT 1 FROM featureProperty c JOIN propertyValue v ON v.id=c.propertyValueId AND v.propertyId=c.propertyId
   WHERE c.featureId=f.id AND c.propertyId='j608565AMXfN' AND v.value='Ukraine')
 AND f.id=_elnEvidence.fid AND f.projectId='vGBvWfSZNELM' AND NOT f.isArchived
 AND coalesce(b.value,i.title)=_elnEvidence.title
 AND coalesce(json_extract(a.overrides,'$.name.en'),json_extract(p.profile,'$.name.en'))=_elnEvidence.author
 AND g.propertyValueId IS NULL AND coalesce(g.value,'')='' AND g.valueJson IS NULL);
CREATE TABLE _elnRun(project TEXT PRIMARY KEY,actor TEXT,token TEXT);
INSERT INTO _elnRun SELECT 'vGBvWfSZNELM',actorId,'eln-felix-genre-v1' FROM revisionChangeSet
 WHERE id='eln-catalogue-v2' AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-felix-genre-v1')
 AND EXISTS(SELECT 1 FROM _elnEvidence);
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','User classification of Felix Austria as Historical Fiction',datetime('now') FROM _elnRun;

INSERT INTO featureRevisionWriteScope SELECT fid,token FROM _elnEvidence,_elnRun;
INSERT INTO featureProperty(featureId,propertyId,propertyValueId)
 SELECT e.fid,v.propertyId,min(v.id) FROM _elnEvidence e JOIN propertyValue v
 ON v.propertyId='ROKJk1yKoRyh' AND lower(trim(v.value))=lower(e.genre),_elnRun GROUP BY e.fid
 ON CONFLICT(featureId,propertyId) DO UPDATE SET propertyValueId=excluded.propertyValueId;


-- Reuse the accepted project definition without changing its head.
CREATE TABLE _elnDefinition(pid TEXT PRIMARY KEY,entry TEXT);
INSERT INTO _elnDefinition SELECT 'ROKJk1yKoRyh',json_extract(r.content,'$.ROKJk1yKoRyh')
 FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.scope='project' AND h.resourceId=project
 JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId;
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

DROP TABLE _elnFields;
DROP TABLE _elnDefinition;
DROP TABLE _elnRun;
DROP TABLE _elnEvidence;
