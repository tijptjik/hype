-- Refs #195. Source records from the 2027 workbook and scripts/eln/genres.md.
-- Use title + author searches for unmatched works so internal ISBNs stay private.
CREATE TABLE _elnLinks(fid TEXT PRIMARY KEY,url TEXT);
INSERT INTO _elnLinks VALUES
('eln2024Spot001','https://hardcover.app/search?q=Kairos%20Jenny%20Erpenbeck&type=Books'),
('eln2024Spot002','https://hardcover.app/books/the-lake-2016'),
('eln2024Spot003','https://hardcover.app/search?q=My%20Stupid%20Intentions%20Bernardo%20Zannoni&type=Books'),
('eln2024Spot004','https://hardcover.app/search?q=Dear%20Dickhead%20Virginie%20Despentes&type=Books'),
('eln2025Book001','https://hardcover.app/search?q=Glorious%20People%20Sasha%20Salzmann&type=Books'),
('eln2025Book002','https://hardcover.app/search?q=Gerta%20Kate%C5%99ina%20Tu%C4%8Dkov%C3%A1&type=Books'),
('eln2025Book003','https://hardcover.app/search?q=Sad%20Tiger%20Neige%20Sinno&type=Books'),
('eln2025Book004','https://hardcover.app/search?q=Perfection%20Vincenzo%20Latronico&type=Books'),
('eln2025Book005','https://hardcover.app/search?q=The%20End%20Attila%20Bartis&type=Books'),
('eln2025Book006','https://hardcover.app/search?q=Fishing%20for%20the%20Little%20Pike%20Juhani%20Karila&type=Books'),
('eln2025Book007','https://hardcover.app/search?q=Dubliners%20James%20Joyce&type=Books'),
('eln2025Book008','https://hardcover.app/search?q=The%20City%20of%20Mist%20Carlos%20Ruiz%20Zaf%C3%B3n&type=Books'),
('eln2025Book009','https://hardcover.app/books/first-blood-nothomb'),
('eln2025Book010','https://hardcover.app/search?q=Death%20at%20Intervals%20Jos%C3%A9%20Saramago&type=Books'),
('eln2025Book011','https://hardcover.app/search?q=The%20Alaska%20Sanders%20Affair%20Jo%C3%ABl%20Dicker&type=Books'),
('eln2025Book012','https://hardcover.app/search?q=The%20Factory%20Ihor%20Mysiak&type=Books'),
('eln2025Book013','https://hardcover.app/books/poems-new-and-collected'),
('eln2027BookCZ','https://hardcover.app/books/ceilings/editions/32365006'),
('eln2027BookDE','https://hardcover.app/search?q=Hey%2C%20Good%20Morning%2C%20How%20Are%20You%3F%20Martina%20Hefter&type=Books'),
('eln2027Slot02','https://hardcover.app/books/jacaranda-2024/editions/31721165'),
('eln2027Slot04','https://hardcover.app/books/herscht-07769/editions/31821220'),
('eln2027Slot05','https://hardcover.app/search?q=The%20Letter%20Carrier%20Francesca%20Giannone&type=Books'),
('eln2027Slot06','https://hardcover.app/books/land-a-novel-2026/editions/32446261'),
('eln2027Slot07','https://hardcover.app/books/listen-a-novel-2023/editions/32411753'),
('eln2027Slot08','https://hardcover.app/search?q=The%20Family%20Sara%20Mesa&type=Books'),
('eln2027Slot09','https://hardcover.app/search?q=Felix%20Austria%20Sophia%20Andrukhovych&type=Books'),
('elnBook00001','https://hardcover.app/search?q=Add%20cyanide%20to%20taste%20Karmen%20%C5%A0piljak&type=Books'),
('elnBook00002','https://hardcover.app/search?q=A%20Brief%20History%20of%20Living%20Forever%20Jaroslav%20Kalfa%C5%99&type=Books'),
('elnBook00003','https://hardcover.app/search?q=About%20People%20Juli%20Zeh&type=Books'),
('elnBook00004','https://hardcover.app/search?q=Red%20Queen%20Juan%20G%C3%B3mez-Jurado&type=Books'),
('elnBook00005','https://hardcover.app/search?q=The%20Clues%20in%20the%20Fjord%20Satu%20R%C3%A4m%C3%B6&type=Books'),
('elnBook00006','https://hardcover.app/search?q=The%20Book%20of%20Mother%20Violaine%20Huisman&type=Books'),
('elnBook00007','https://hardcover.app/search?q=Satantango%20L%C3%A1szl%C3%B3%20Krasznahorkai&type=Books'),
('elnBook00008','https://hardcover.app/search?q=The%20Lake%27s%20Water%20Is%20Never%20Sweet%20Giulia%20Caminito&type=Books'),
('elnBook00009','https://hardcover.app/search?q=The%20Bee%20Sting%20Paul%20Murray&type=Books'),
('elnBook00010','https://hardcover.app/search?q=Grand%20Hotel%20Europa%20Ilja%20Leonard%20Pfeijffer&type=Books'),
('elnBook00011','https://hardcover.app/search?q=%28IN%29Visible%20Ivan%20Baidak&type=Books');
CREATE TABLE _elnRun(token TEXT PRIMARY KEY,project TEXT,actor TEXT);
INSERT INTO _elnRun SELECT 'eln-hardcover','vGBvWfSZNELM',actorId FROM revisionChangeSet
 WHERE id='eln-edition-fields' AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-hardcover')
 AND NOT EXISTS(SELECT 1 FROM property WHERE projectId='vGBvWfSZNELM' AND key='hardcover');
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN Hardcover links',datetime('now') FROM _elnRun;
INSERT INTO propertyCatalogRevisionWrite SELECT 'project',project,token FROM _elnRun;
INSERT INTO property(id,projectId,scope,type,key,isTranslatable,component,isUserContributable,cardinality,presentation,dataType,audience)
 SELECT 'eln_hardcover',project,'project','specifier','hardcover',0,'LinkField',0,'one','labelledLinks','link','public' FROM _elnRun;
INSERT INTO propertyI18n(propertyId,locale,label,labelGen,placeholder,placeholderGen)
 SELECT 'eln_hardcover',locale,'Hardcover',0,'',0 FROM propertyI18n,_elnRun WHERE propertyId='eln_translator';
INSERT INTO propertyCatalogRevision SELECT token,'project',project,h.currentRevisionId,token,
 json_set(r.content,'$.eln_hardcover',json_set(json_extract(r.content,'$.eln_translator'),
 '$.record.key','hardcover','$.record.component','LinkField','$.record.dataType','link','$.record.presentation','labelledLinks',
 '$.i18n',(SELECT json_group_object(locale,json_object('label',label,'labelGen',json('false'),'placeholder','','placeholderGen',json('false'))) FROM propertyI18n WHERE propertyId='eln_hardcover')))
 FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.scope='project' AND h.resourceId=project JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId;
UPDATE propertyCatalogRevisionHead SET currentRevisionId=token,generation=generation+1 FROM _elnRun WHERE scope='project' AND resourceId=project;
INSERT INTO projectRevisionWrite SELECT project,token,token,currentRevisionId FROM projectRevisionHead,_elnRun WHERE projectId=project;
INSERT INTO projectProperty(projectId,propertyId,rank,isEnabled,isDefaultEnabled)
 SELECT project,'eln_hardcover',(SELECT max(rank)+1 FROM projectProperty WHERE projectId=project),1,0 FROM _elnRun;
INSERT INTO projectRevision(id,projectId,previousRevisionId,changeSetId,content)
 SELECT token,project,r.id,token,json_set(r.content,'$.properties.eln_hardcover',json_object('rank',p.rank,'isEnabled',json('true'),'isDefaultEnabled',json('false')))
 FROM _elnRun JOIN projectRevisionHead h ON h.projectId=project JOIN projectRevision r ON r.id=h.currentRevisionId JOIN projectProperty p ON p.projectId=project AND p.propertyId='eln_hardcover';
UPDATE projectRevisionHead SET currentRevisionId=token,generation=generation+1 FROM _elnRun WHERE projectId=project;
INSERT INTO layerRevisionWrite SELECT h.layerId,token,token||'-'||h.layerId,h.currentRevisionId
 FROM layerRevisionHead h JOIN layer l ON l.id=h.layerId JOIN _elnRun ON project=l.projectId
 WHERE h.layerId IN('lvWu_dCwiVZt','0bf1RYWdpaAt','vli8hfmD-XEZ','zJJawV9ay56p');
INSERT INTO layerProperty(layerId,propertyId,isVisible,isUserContributable)
 SELECT layerId,'eln_hardcover',1,0 FROM layerRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
 SELECT w.revisionId,w.layerId,r.id,w.token,json_set(r.content,'$.properties',(SELECT json_group_object(propertyId,json_object(
 'isVisible',json(CASE isVisible WHEN 1 THEN 'true' ELSE 'false' END),'isUserContributable',json(CASE isUserContributable WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM layerProperty lp WHERE lp.layerId=w.layerId))
 FROM layerRevisionWrite w JOIN layerRevision r ON r.id=w.baselineRevisionId WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE layerRevisionHead SET currentRevisionId=w.revisionId,generation=generation+1 FROM layerRevisionWrite w WHERE w.token IN(SELECT token FROM _elnRun) AND w.layerId=layerRevisionHead.layerId;


CREATE TABLE _elnChanged(fid TEXT PRIMARY KEY,pid TEXT,val TEXT);
INSERT INTO _elnChanged SELECT fid,'eln_hardcover',json_object('version',1,'items',json_array(json_object('id','hardcover','url',url,
 'label',json(CASE WHEN url LIKE 'https://hardcover.app/books/%' THEN json_object('en','View on Hardcover','zhHant','在 Hardcover 查看','zhHans','在 Hardcover 查看')
 ELSE json_object('en','Search Hardcover','zhHant','搜尋 Hardcover','zhHans','搜索 Hardcover') END))))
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
