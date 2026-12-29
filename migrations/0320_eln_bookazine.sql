-- Refs #195. Verified Hong Kong product pages and edition notes in scripts/eln/bookazine.md.
CREATE TABLE _elnLinks(fid TEXT PRIMARY KEY,url TEXT,en TEXT,hant TEXT,hans TEXT);
INSERT INTO _elnLinks VALUES
('eln2024Spot001','https://bookazine.com.hk/products/kairos-winner-of-the-international-booker-prize','Bookazine — other edition','Bookazine — 其他版本','Bookazine — 其他版本'),
('eln2024Spot002','https://bookazine.com.hk/products/the-lake','Bookazine (sold out)','Bookazine (售罄)','Bookazine (售罄)'),
('eln2024Spot003','https://bookazine.com.hk/products/my-stupid-intentions','Bookazine','Bookazine','Bookazine'),
('eln2024Spot004','https://bookazine.com.hk/products/dear-dickhead-1','Bookazine — other edition','Bookazine — 其他版本','Bookazine — 其他版本'),
('eln2025Book001','https://bookazine.com.hk/products/glorious-people','Bookazine — other edition','Bookazine — 其他版本','Bookazine — 其他版本'),
('eln2025Book002','https://bookazine.com.hk/products/gerta-a-novel','Bookazine','Bookazine','Bookazine'),
('eln2025Book003','https://bookazine.com.hk/products/sad-tiger','Bookazine','Bookazine','Bookazine'),
('eln2025Book004','https://bookazine.com.hk/products/perfection','Bookazine','Bookazine','Bookazine'),
('eln2025Book005','https://bookazine.com.hk/products/the-end','Bookazine','Bookazine','Bookazine'),
('eln2025Book006','https://bookazine.com.hk/products/fishing-for-the-little-pike','Bookazine','Bookazine','Bookazine'),
('eln2025Book007','https://bookazine.com.hk/products/9780241956854','Bookazine — other edition','Bookazine — 其他版本','Bookazine — 其他版本'),
('eln2025Book008','https://bookazine.com.hk/products/the-city-of-mist-the-last-book-by-the-bestselling-author-of-the-shadow-of-the-wind','Bookazine','Bookazine','Bookazine'),
('eln2025Book009','https://bookazine.com.hk/products/first-blood','Bookazine — other edition','Bookazine — 其他版本','Bookazine — 其他版本'),
('eln2025Book010','https://bookazine.com.hk/products/death-at-intervals','Bookazine','Bookazine','Bookazine'),
('eln2025Book011','https://bookazine.com.hk/products/the-alaska-sanders-affair-from-the-master-of-the-plot-twist','Bookazine — other edition','Bookazine — 其他版本','Bookazine — 其他版本'),
('eln2025Book013','https://bookazine.com.hk/products/poems-new-and-collected','Bookazine','Bookazine','Bookazine'),
('eln2027BookCZ','https://bookazine.com.hk/products/ceilings','Bookazine','Bookazine','Bookazine'),
('eln2027Slot04','https://bookazine.com.hk/products/herscht-07769','Bookazine','Bookazine','Bookazine'),
('eln2027Slot08','https://bookazine.com.hk/products/the-family','Bookazine — other edition (pre-order)','Bookazine — 其他版本 (預訂)','Bookazine — 其他版本 (预订)'),
('elnBook00001','https://bookazine.com.hk/products/add-cyanide-to-taste-a-collection-of-dark-tales-with-culinary-twists','Bookazine','Bookazine','Bookazine'),
('elnBook00002','https://bookazine.com.hk/products/a-brief-history-of-living-forever','Bookazine','Bookazine','Bookazine'),
('elnBook00003','https://bookazine.com.hk/products/about-people','Bookazine','Bookazine','Bookazine'),
('elnBook00004','https://bookazine.com.hk/products/red-queen','Bookazine','Bookazine','Bookazine'),
('elnBook00005','https://bookazine.com.hk/products/the-clues-in-the-fjord-the-international-bestselling-award-winning-thriller-you-must-read-this-year','Bookazine','Bookazine','Bookazine'),
('elnBook00007','https://bookazine.com.hk/products/satantango','Bookazine','Bookazine','Bookazine'),
('elnBook00008','https://bookazine.com.hk/products/the-lakes-water-is-never-sweet-a-novel','Bookazine','Bookazine','Bookazine'),
('elnBook00009','https://bookazine.com.hk/products/the-bee-sting','Bookazine','Bookazine','Bookazine'),
('elnBook00010','https://bookazine.com.hk/products/grand-hotel-europa','Bookazine','Bookazine','Bookazine'),
('elnBook00011','https://bookazine.com.hk/products/invisible','Bookazine','Bookazine','Bookazine');
CREATE TABLE _elnRun(token TEXT PRIMARY KEY,project TEXT,actor TEXT);
INSERT INTO _elnRun SELECT 'eln-bookazine','vGBvWfSZNELM',actorId FROM revisionChangeSet
 WHERE id='eln-edition-evidence' AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-bookazine')
 AND NOT EXISTS(SELECT 1 FROM property WHERE projectId='vGBvWfSZNELM' AND key='bookazine');
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN Bookazine links',datetime('now') FROM _elnRun;
INSERT INTO propertyCatalogRevisionWrite SELECT 'project',project,token FROM _elnRun;
INSERT INTO property(id,projectId,scope,type,key,isTranslatable,component,isUserContributable,cardinality,presentation,dataType,audience)
 SELECT 'eln_bookazine',project,'project','specifier','bookazine',0,'LinkField',0,'one','labelledLinks','link','public' FROM _elnRun;
INSERT INTO propertyI18n(propertyId,locale,label,labelGen,placeholder,placeholderGen)
 SELECT 'eln_bookazine',locale,'Bookazine',0,'',0 FROM propertyI18n,_elnRun WHERE propertyId='eln_translator';
INSERT INTO propertyCatalogRevision SELECT token,'project',project,h.currentRevisionId,token,
 json_set(r.content,'$.eln_bookazine',json_set(json_extract(r.content,'$.eln_translator'),
 '$.record.key','bookazine','$.record.component','LinkField','$.record.dataType','link','$.record.presentation','labelledLinks',
 '$.i18n',(SELECT json_group_object(locale,json_object('label',label,'labelGen',json('false'),'placeholder','','placeholderGen',json('false'))) FROM propertyI18n WHERE propertyId='eln_bookazine')))
 FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.scope='project' AND h.resourceId=project JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId;
UPDATE propertyCatalogRevisionHead SET currentRevisionId=token,generation=generation+1 FROM _elnRun WHERE scope='project' AND resourceId=project;
INSERT INTO projectRevisionWrite SELECT project,token,token,currentRevisionId FROM projectRevisionHead,_elnRun WHERE projectId=project;
INSERT INTO projectProperty(projectId,propertyId,rank,isEnabled,isDefaultEnabled)
 SELECT project,'eln_bookazine',(SELECT max(rank)+1 FROM projectProperty WHERE projectId=project),1,0 FROM _elnRun;
INSERT INTO projectRevision(id,projectId,previousRevisionId,changeSetId,content)
 SELECT token,project,r.id,token,json_set(r.content,'$.properties.eln_bookazine',json_object('rank',p.rank,'isEnabled',json('true'),'isDefaultEnabled',json('false')))
 FROM _elnRun JOIN projectRevisionHead h ON h.projectId=project JOIN projectRevision r ON r.id=h.currentRevisionId JOIN projectProperty p ON p.projectId=project AND p.propertyId='eln_bookazine';
UPDATE projectRevisionHead SET currentRevisionId=token,generation=generation+1 FROM _elnRun WHERE projectId=project;
INSERT INTO layerRevisionWrite SELECT h.layerId,token,token||'-'||h.layerId,h.currentRevisionId
 FROM layerRevisionHead h JOIN layer l ON l.id=h.layerId JOIN _elnRun ON project=l.projectId
 WHERE h.layerId IN('lvWu_dCwiVZt','0bf1RYWdpaAt','vli8hfmD-XEZ','zJJawV9ay56p');
INSERT INTO layerProperty(layerId,propertyId,isVisible,isUserContributable)
 SELECT layerId,'eln_bookazine',1,0 FROM layerRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
 SELECT w.revisionId,w.layerId,r.id,w.token,json_set(r.content,'$.properties',(SELECT json_group_object(propertyId,json_object(
 'isVisible',json(CASE isVisible WHEN 1 THEN 'true' ELSE 'false' END),'isUserContributable',json(CASE isUserContributable WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM layerProperty lp WHERE lp.layerId=w.layerId))
 FROM layerRevisionWrite w JOIN layerRevision r ON r.id=w.baselineRevisionId WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE layerRevisionHead SET currentRevisionId=w.revisionId,generation=generation+1 FROM layerRevisionWrite w WHERE w.token IN(SELECT token FROM _elnRun) AND w.layerId=layerRevisionHead.layerId;


CREATE TABLE _elnChanged(fid TEXT PRIMARY KEY,pid TEXT,val TEXT);
INSERT INTO _elnChanged SELECT fid,'eln_bookazine',json_object('version',1,'items',json_array(json_object('id','bookazine','url',url,
 'label',json_object('en',en,'zhHant',hant,'zhHans',hans))))
 FROM _elnLinks JOIN feature f ON f.id=fid JOIN _elnRun ON f.projectId=project
 WHERE NOT f.isPendingReview AND NOT f.isArchived AND NOT f.isDraft
 AND EXISTS(SELECT 1 FROM layerRevisionWrite w WHERE w.layerId=f.layerId AND w.token=_elnRun.token)
 AND EXISTS(SELECT 1 FROM featureProperty WHERE featureId=fid AND propertyId='eln_bookTitle');
INSERT INTO featureRevisionWriteScope SELECT fid,token FROM _elnChanged,_elnRun;
INSERT INTO featureProperty(featureId,propertyId,valueJson) SELECT fid,pid,val FROM _elnChanged;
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
DROP TABLE _elnLinks;
