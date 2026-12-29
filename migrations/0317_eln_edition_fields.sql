-- Refs #195. Expose the same reading fields across ELN editions without inventing missing data.
CREATE TABLE _elnRun(token TEXT PRIMARY KEY,project TEXT,actor TEXT);
INSERT INTO _elnRun SELECT 'eln-edition-fields','vGBvWfSZNELM',actorId FROM revisionChangeSet
 WHERE id='eln-catalogue-v2' AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-edition-fields')
 AND EXISTS(SELECT 1 FROM propertyValue WHERE id='eln2024Host004' AND propertyId='eln2024HostProp' AND value IN('Alliance Francaise','Alliance Française'));
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN common reading fields and Jacaranda credits',datetime('now') FROM _elnRun;
INSERT INTO propertyCatalogRevisionWrite SELECT 'project',project,token FROM _elnRun;
UPDATE propertyValue SET value='Alliance Française' WHERE id='eln2024Host004' AND EXISTS(SELECT 1 FROM _elnRun);
UPDATE propertyValueI18n SET value='Alliance Française' WHERE propertyValueId='eln2024Host004' AND locale='en'
 AND value='Alliance Francaise' AND EXISTS(SELECT 1 FROM _elnRun);
INSERT INTO propertyCatalogRevision SELECT token,'project',project,h.currentRevisionId,token,
 json_set(r.content,'$.eln2024HostProp.values.eln2024Host004.record.value','Alliance Française',
 '$.eln2024HostProp.values.eln2024Host004.i18n.en.value',(SELECT value FROM propertyValueI18n WHERE propertyValueId='eln2024Host004' AND locale='en'))
 FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.scope='project' AND h.resourceId=project JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId;
UPDATE propertyCatalogRevisionHead SET currentRevisionId=token,generation=generation+1 FROM _elnRun WHERE scope='project' AND resourceId=project;

INSERT INTO layerRevisionWrite SELECT h.layerId,token,token||'-'||h.layerId,h.currentRevisionId
 FROM layerRevisionHead h JOIN layer l ON l.id=h.layerId JOIN _elnRun ON project=l.projectId
 WHERE h.layerId IN('lvWu_dCwiVZt','0bf1RYWdpaAt','vli8hfmD-XEZ');
INSERT INTO layerProperty(layerId,propertyId,isVisible,isUserContributable)
 SELECT w.layerId,p.propertyId,p.isVisible,p.isUserContributable FROM layerRevisionWrite w JOIN _elnRun u ON u.token=w.token
 JOIN layerProperty p ON p.layerId='zJJawV9ay56p'
 WHERE p.propertyId IN('j608565AMXfN','ROKJk1yKoRyh','eln2024HostProp','ZkXV20T2Bsa7','eln_awards','eln_language','eln_bookTitle','eln_translator','eln_publisher','eln_isbn')
 ON CONFLICT(layerId,propertyId) DO NOTHING;
INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
 SELECT w.revisionId,w.layerId,r.id,w.token,json_set(r.content,'$.properties',(SELECT json_group_object(propertyId,json_object(
 'isVisible',json(CASE isVisible WHEN 1 THEN 'true' ELSE 'false' END),'isUserContributable',json(CASE isUserContributable WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM layerProperty lp WHERE lp.layerId=w.layerId))
 FROM layerRevisionWrite w JOIN layerRevision r ON r.id=w.baselineRevisionId WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE layerRevisionHead SET currentRevisionId=w.revisionId,generation=generation+1 FROM layerRevisionWrite w WHERE w.token IN(SELECT token FROM _elnRun) AND w.layerId=layerRevisionHead.layerId;

-- Preserve manual selections and the historical display names.
CREATE TABLE _elnChanged(fid TEXT,pid TEXT,val TEXT,opt TEXT,PRIMARY KEY(fid,pid));
INSERT INTO _elnChanged
 SELECT f.id,'eln_bookTitle',i.title,NULL FROM feature f JOIN _elnRun ON f.projectId=project
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 WHERE ((f.layerId='lvWu_dCwiVZt' AND f.id GLOB 'eln2024Spot00[1-4]')
 OR (f.layerId='0bf1RYWdpaAt' AND f.id BETWEEN 'eln2025Book001' AND 'eln2025Book013')
 OR (f.layerId='vli8hfmD-XEZ' AND f.id BETWEEN 'elnBook00001' AND 'elnBook00011'))
 AND trim(i.title)<>'' AND NOT EXISTS(SELECT 1 FROM featureProperty WHERE featureId=f.id AND propertyId='eln_bookTitle');
-- User-confirmed host. English translation credited by Penguin, ISBN 9781784746063.
INSERT INTO _elnChanged
 SELECT featureId,'eln2024HostProp',NULL,'eln2024Host004' FROM featureProperty,_elnRun
 WHERE featureId='eln2027Slot02' AND propertyId='eln_bookTitle' AND value='Jacaranda'
 AND NOT EXISTS(SELECT 1 FROM featureProperty WHERE featureId='eln2027Slot02' AND propertyId='eln2024HostProp');
INSERT INTO _elnChanged
 SELECT featureId,'eln_translator','Sarah Ardizzone',NULL FROM featureProperty,_elnRun
 WHERE featureId='eln2027Slot02' AND propertyId='eln_bookTitle' AND value='Jacaranda'
 AND NOT EXISTS(SELECT 1 FROM featureProperty WHERE featureId='eln2027Slot02' AND propertyId='eln_translator');
INSERT INTO _elnChanged SELECT featureId,propertyId,NULL,propertyValueId FROM featureProperty,_elnRun
 WHERE featureId IN ('eln2024Spot004','eln2027Slot02') AND propertyValueId='eln2024Host004';
DELETE FROM _elnChanged WHERE fid NOT IN(SELECT id FROM feature,_elnRun WHERE projectId=project AND NOT isPendingReview AND NOT isArchived AND NOT isDraft);
INSERT INTO featureRevisionWriteScope SELECT DISTINCT fid,token FROM _elnChanged,_elnRun;
INSERT INTO featureProperty(featureId,propertyId,value,propertyValueId)
 SELECT fid,pid,val,opt FROM _elnChanged WHERE true ON CONFLICT(featureId,propertyId) DO NOTHING;

-- Refresh only changed selections in the accepted snapshots.
CREATE TABLE _elnDefinition(pid TEXT PRIMARY KEY,entry TEXT);
INSERT INTO _elnDefinition SELECT j.key,j.value FROM _elnRun JOIN propertyCatalogRevision r ON r.id=token,json_each(r.content) j;
CREATE TABLE _elnFields(fid TEXT,pid TEXT,entry TEXT,PRIMARY KEY(fid,pid));
INSERT INTO _elnFields
 SELECT f.id,j.key,j.value FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId,json_each(r.content,'$.properties') j
 WHERE f.id IN(SELECT featureId FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun))
 AND NOT EXISTS(SELECT 1 FROM _elnChanged WHERE fid=f.id AND pid=j.key);
INSERT INTO _elnFields
 SELECT fp.featureId,pid,json_object('selection',json_object('value',fp.value,'valueJson',fp.valueJson,'propertyValueId',fp.propertyValueId,
 'definition',json_set(json_remove(json_extract(d.entry,'$.record'),'$.projectId','$.organisationId','$.hubId','$.scope','$.isUserContributable','$.isDefaultEnabled'),
 '$.labels',(SELECT json_group_object(locale,json_object('value',label,'generated',json(CASE labelGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM propertyI18n WHERE propertyId=pid),
 '$.selectedOption',json((SELECT json_object('id',v.id,'value',v.value,'translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM propertyValueI18n t WHERE t.propertyValueId=v.id)) FROM propertyValue v WHERE v.id=fp.propertyValueId)))),
 'translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM featurePropertyI18n t WHERE t.featureId=fp.featureId AND t.propertyId=pid))
 FROM featureProperty fp JOIN _elnDefinition d ON d.pid=fp.propertyId WHERE EXISTS(SELECT 1 FROM _elnChanged c WHERE c.fid=fp.featureId AND c.pid=fp.propertyId);
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.properties',(SELECT json_group_object(pid,json(entry)) FROM _elnFields WHERE fid=f.id),
 '$.profile.nameTemplate',json(f.nameTemplate)),r.recordState,f.revisionVersion+1 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN featureRevisionWriteScope w ON w.featureId=f.id WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1 FROM featureRevisionWriteScope w WHERE w.featureId=feature.id AND w.token IN(SELECT token FROM _elnRun);
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun);
DELETE FROM propertyCatalogRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
DELETE FROM projectRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
DELETE FROM layerRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
DROP TABLE _elnChanged;
DROP TABLE _elnDefinition;
DROP TABLE _elnFields;
DROP TABLE _elnRun;
