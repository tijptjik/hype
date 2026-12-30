-- Refs #195. Apply atomically after the ELN catalogue. See scripts/eln/hardcover.md.
-- Prior JSON is a comparison guard only. Never publish a search or a guessed slug.
CREATE TABLE _elnTargets(fid TEXT PRIMARY KEY,book TEXT,prior TEXT,url TEXT);
-- BEGIN reviewed Hardcover works
INSERT INTO _elnTargets VALUES('eln2024Spot001','Kairos','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Kairos%20Jenny%20Erpenbeck&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/kairos-jenny-erpenbeck');
INSERT INTO _elnTargets VALUES('eln2024Spot002','The Lake','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/books/the-lake-2016","label":{"en":"View on Hardcover","zhHant":"在 Hardcover 查看","zhHans":"在 Hardcover 查看"}}]}','https://hardcover.app/books/the-lake-2016');
INSERT INTO _elnTargets VALUES('eln2024Spot003','My Stupid Intentions','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=My%20Stupid%20Intentions%20Bernardo%20Zannoni&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/i-miei-stupidi-intenti');
INSERT INTO _elnTargets VALUES('eln2024Spot004','Dear Dickhead','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Dear%20Dickhead%20Virginie%20Despentes&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/dear-dickhead');
INSERT INTO _elnTargets VALUES('eln2025Book001','Glorious People','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Glorious%20People%20Sasha%20Salzmann&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/glorious-people');
INSERT INTO _elnTargets VALUES('eln2025Book002','Gerta','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Gerta%20Kate%C5%99ina%20Tu%C4%8Dkov%C3%A1&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/gerta');
INSERT INTO _elnTargets VALUES('eln2025Book003','Sad Tiger','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Sad%20Tiger%20Neige%20Sinno&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/sad-tiger');
INSERT INTO _elnTargets VALUES('eln2025Book004','Perfection','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Perfection%20Vincenzo%20Latronico&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/perfection-2022');
INSERT INTO _elnTargets VALUES('eln2025Book005','The End','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20End%20Attila%20Bartis&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/a-vege');
INSERT INTO _elnTargets VALUES('eln2025Book006','Fishing for the Little Pike','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Fishing%20for%20the%20Little%20Pike%20Juhani%20Karila&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/fishing-for-the-little-pike-2019');
INSERT INTO _elnTargets VALUES('eln2025Book007','Dubliners','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Dubliners%20James%20Joyce&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/dubliners');
INSERT INTO _elnTargets VALUES('eln2025Book008','The City of Mist','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20City%20of%20Mist%20Carlos%20Ruiz%20Zaf%C3%B3n&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/la-ciudad-de-vapor-2020');
INSERT INTO _elnTargets VALUES('eln2025Book009','First Blood','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/books/first-blood-nothomb","label":{"en":"View on Hardcover","zhHant":"在 Hardcover 查看","zhHans":"在 Hardcover 查看"}}]}','https://hardcover.app/books/first-blood-nothomb');
INSERT INTO _elnTargets VALUES('eln2025Book010','Death at Intervals','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Death%20at%20Intervals%20Jos%C3%A9%20Saramago&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/death-with-interruptions');
INSERT INTO _elnTargets VALUES('eln2025Book011','The Alaska Sanders Affair','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20Alaska%20Sanders%20Affair%20Jo%C3%ABl%20Dicker&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/the-alaska-sanders-affair');
INSERT INTO _elnTargets VALUES('eln2025Book012','The Factory','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20Factory%20Ihor%20Mysiak&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}',NULL);
INSERT INTO _elnTargets VALUES('eln2025Book013','Poems New and Collected','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/books/poems-new-and-collected","label":{"en":"View on Hardcover","zhHant":"在 Hardcover 查看","zhHans":"在 Hardcover 查看"}}]}','https://hardcover.app/books/poems-new-and-collected');
INSERT INTO _elnTargets VALUES('eln2027BookCZ','Ceilings','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/books/ceilings/editions/32365006","label":{"en":"View on Hardcover","zhHant":"在 Hardcover 查看","zhHans":"在 Hardcover 查看"}}]}','https://hardcover.app/books/ceilings');
INSERT INTO _elnTargets VALUES('eln2027BookDE','Hey, Good Morning, How Are You?','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Hey%2C%20Good%20Morning%2C%20How%20Are%20You%3F%20Martina%20Hefter&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/hey-guten-morgen-wie-geht-es-dir');
INSERT INTO _elnTargets VALUES('eln2027Slot02','Jacaranda','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/books/jacaranda-2024/editions/31721165","label":{"en":"View on Hardcover","zhHant":"在 Hardcover 查看","zhHans":"在 Hardcover 查看"}}]}','https://hardcover.app/books/jacaranda-2024');
INSERT INTO _elnTargets VALUES('eln2027Slot04','Herscht 07769','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/books/herscht-07769/editions/31821220","label":{"en":"View on Hardcover","zhHant":"在 Hardcover 查看","zhHans":"在 Hardcover 查看"}}]}','https://hardcover.app/books/herscht-07769');
INSERT INTO _elnTargets VALUES('eln2027Slot05','The Letter Carrier','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20Letter%20Carrier%20Francesca%20Giannone&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/la-portalettere');
INSERT INTO _elnTargets VALUES('eln2027Slot06','Land','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/books/land-a-novel-2026/editions/32446261","label":{"en":"View on Hardcover","zhHant":"在 Hardcover 查看","zhHans":"在 Hardcover 查看"}}]}','https://hardcover.app/books/land-a-novel-2026');
INSERT INTO _elnTargets VALUES('eln2027Slot07','Listen','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/books/listen-a-novel-2023/editions/32411753","label":{"en":"View on Hardcover","zhHant":"在 Hardcover 查看","zhHans":"在 Hardcover 查看"}}]}','https://hardcover.app/books/listen-a-novel-2023');
INSERT INTO _elnTargets VALUES('eln2027Slot08','The Family','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20Family%20Sara%20Mesa&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/la-familia-2022');
INSERT INTO _elnTargets VALUES('eln2027Slot09','Felix Austria','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Felix%20Austria%20Sophia%20Andrukhovych&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/2014-d1db36d0-ac94-40b9-85aa-69efa4f79b66');
INSERT INTO _elnTargets VALUES('elnBook00001','Add Cyanide to Taste','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Add%20cyanide%20to%20taste%20Karmen%20%C5%A0piljak&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/add-cyanide-to-taste');
INSERT INTO _elnTargets VALUES('elnBook00002','A Brief History of Living Forever','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=A%20Brief%20History%20of%20Living%20Forever%20Jaroslav%20Kalfa%C5%99&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/a-brief-history-of-living-forever');
INSERT INTO _elnTargets VALUES('elnBook00003','About People','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=About%20People%20Juli%20Zeh&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/about-people');
INSERT INTO _elnTargets VALUES('elnBook00004','Red Queen','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Red%20Queen%20Juan%20G%C3%B3mez-Jurado&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/red-queen-2018');
INSERT INTO _elnTargets VALUES('elnBook00005','The Clues in the Fjord','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20Clues%20in%20the%20Fjord%20Satu%20R%C3%A4m%C3%B6&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/the-clues-in-the-fjord');
INSERT INTO _elnTargets VALUES('elnBook00006','The Book of Mother','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20Book%20of%20Mother%20Violaine%20Huisman&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/the-book-of-mother');
INSERT INTO _elnTargets VALUES('elnBook00007','Satantango','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Satantango%20L%C3%A1szl%C3%B3%20Krasznahorkai&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/satantango');
INSERT INTO _elnTargets VALUES('elnBook00008','The Lake''s Water Is Never Sweet','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20Lake%27s%20Water%20Is%20Never%20Sweet%20Giulia%20Caminito&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/the-lakes-water-is-never-sweet');
INSERT INTO _elnTargets VALUES('elnBook00009','The Bee Sting','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=The%20Bee%20Sting%20Paul%20Murray&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/the-bee-sting-abf30dd4-4b5f-4f9b-9502-d8fd3218c1b8');
INSERT INTO _elnTargets VALUES('elnBook00010','Grand Hotel Europa','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=Grand%20Hotel%20Europa%20Ilja%20Leonard%20Pfeijffer&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}','https://hardcover.app/books/grand-hotel-europa');
INSERT INTO _elnTargets VALUES('elnBook00011','(IN)Visible','{"version":1,"items":[{"id":"hardcover","url":"https://hardcover.app/search?q=%28IN%29Visible%20Ivan%20Baidak&type=Books","label":{"en":"Search Hardcover","zhHant":"搜尋 Hardcover","zhHans":"搜索 Hardcover"}}]}',NULL);
-- END reviewed Hardcover works

CREATE TABLE _elnRun(token TEXT PRIMARY KEY,project TEXT,actor TEXT,host TEXT);
INSERT INTO _elnRun
 SELECT 'eln-direct-hardcover-v1',p.id,c.actorId,v.id
 FROM project p JOIN revisionChangeSet c ON c.id='eln-hardcover'
 JOIN propertyValue v ON v.propertyId='eln2024HostProp' AND v.id='eln-eln2024HostProp-4'
 JOIN property prop ON prop.id=v.propertyId AND prop.projectId=p.id
 WHERE p.id='vGBvWfSZNELM' AND p.code='eln' AND NOT p.isArchived
 AND v.value IN('Consulate General of the Netherlands in Hong Kong','Consulate General of the Netherlands in Hong Kong and Macao')
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-direct-hardcover-v1');

DELETE FROM _elnTargets WHERE NOT EXISTS(
 SELECT 1 FROM feature f JOIN _elnRun ON project=f.projectId
 JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
 JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle'
 WHERE f.id=fid AND NOT f.isArchived AND NOT f.isPendingReview AND NOT f.isDraft
 AND b.value=book AND json_extract(r.content,'$.properties.eln_bookTitle.selection.value')=book);
DELETE FROM _elnRun WHERE NOT EXISTS(SELECT 1 FROM _elnTargets);
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN direct Hardcover links, Dutch host and Grand Hotel Europa distinctions',datetime('now') FROM _elnRun;

-- Rename one existing option in place. Keep its stable ID and rank.
CREATE TABLE _elnNames(lang TEXT PRIMARY KEY,old TEXT,label TEXT);
INSERT INTO _elnNames VALUES
 ('en','Consulate General of the Netherlands in Hong Kong','Consulate General of the Netherlands in Hong Kong and Macao'),
 ('zh-hant','荷蘭駐香港總領事館','荷蘭駐香港及澳門總領事館'),
 ('zh-hans','荷兰驻香港总领事馆','荷兰驻香港及澳门总领事馆');
INSERT INTO propertyCatalogRevisionWrite SELECT 'project',project,token FROM _elnRun;
UPDATE propertyValue SET value=(SELECT label FROM _elnNames WHERE lang='en') WHERE id IN(SELECT host FROM _elnRun);
UPDATE propertyValueI18n SET value=label,valueGen=0 FROM _elnNames
 WHERE propertyValueId IN(SELECT host FROM _elnRun) AND locale=lang AND value=old;
INSERT INTO propertyCatalogRevision
 SELECT token,'project',project,h.currentRevisionId,token,
 json_set(r.content,'$.eln2024HostProp.values.'||host||'.record.value',v.value,
 '$.eln2024HostProp.values.'||host||'.i18n',
 (SELECT json_group_object(locale,json_object('value',t.value,'valueGen',json(CASE t.valueGen WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM propertyValueI18n t WHERE t.propertyValueId=host))
 FROM _elnRun JOIN propertyValue v ON v.id=host
 JOIN propertyCatalogRevisionHead h ON h.scope='project' AND h.resourceId=project
 JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId;
UPDATE propertyCatalogRevisionHead SET currentRevisionId=token,generation=generation+1
 FROM _elnRun WHERE scope='project' AND resourceId=project;

-- Compare the entire seeded link in both projections before replacing it.
CREATE TABLE _elnChanged(fid TEXT,pid TEXT,val TEXT,PRIMARY KEY(fid,pid));
INSERT INTO _elnChanged
 SELECT fid,'eln_hardcover',CASE WHEN url IS NOT NULL THEN json_set(prior,'$.items[0].url',url,
 '$.items[0].label',json_object('en','Hardcover','zhHant','Hardcover','zhHans','Hardcover')) END
 FROM _elnTargets JOIN featureProperty p ON p.featureId=fid AND p.propertyId='eln_hardcover'
 JOIN feature f ON f.id=fid JOIN featureRevision r ON r.id=f.currentRevisionId
 WHERE p.valueJson=prior AND p.value IS NULL AND p.propertyValueId IS NULL
 AND json_extract(r.content,'$.properties.eln_hardcover.selection.valueJson')=prior;
INSERT INTO _elnChanged
 SELECT fid,'eln2024HostProp',host FROM _elnTargets,_elnRun
 WHERE EXISTS(SELECT 1 FROM featureProperty WHERE featureId=fid AND propertyId='j608565AMXfN' AND propertyValueId='ifnFW4WRxNhD')
 AND NOT EXISTS(SELECT 1 FROM featureProperty WHERE featureId=fid AND propertyId='eln2024HostProp' AND propertyValueId IS NOT host);
INSERT INTO _elnChanged
 SELECT fid,'eln_awards',NULL FROM _elnTargets
 WHERE fid='elnBook00010' AND book='Grand Hotel Europa'
 AND EXISTS(SELECT 1 FROM personAppearance a JOIN person p ON p.id=a.personId
 WHERE a.featureId=fid AND a.role='author' AND json_extract(p.profile,'$.name.en')='Ilja Leonard Pfeijffer')
 AND NOT EXISTS(SELECT 1 FROM featureProperty WHERE featureId=fid AND propertyId='eln_awards')
 AND NOT EXISTS(SELECT 1 FROM featureRevision WHERE featureId=fid AND json_type(content,'$.properties.eln_awards')='object');
INSERT INTO featureRevisionWriteScope SELECT DISTINCT fid,token FROM _elnChanged,_elnRun;
UPDATE featureProperty SET valueJson=val FROM _elnChanged
 WHERE pid='eln_hardcover' AND featureId=fid AND propertyId=pid AND val IS NOT NULL;
DELETE FROM featureProperty WHERE propertyId='eln_hardcover'
 AND featureId IN(SELECT fid FROM _elnChanged WHERE pid='eln_hardcover' AND val IS NULL);
INSERT INTO featureProperty(featureId,propertyId,propertyValueId)
 SELECT fid,pid,val FROM _elnChanged WHERE pid IN('eln2024HostProp','eln_awards')
 ON CONFLICT(featureId,propertyId) DO NOTHING;

-- Keep corresponding honours on the same line across locales.
CREATE TABLE _elnDistinction(n INTEGER PRIMARY KEY,en TEXT,hant TEXT,hans TEXT);
INSERT INTO _elnDistinction VALUES
 (1,'Gouden Boek 2020 (CPNB sales award, over 200,000 copies)','2020年荷蘭圖書推廣基金會金書獎（銷量逾20萬冊）','2020年荷兰图书推广基金会金书奖（销量逾20万册）'),
 (2,'Trouw Publieksprijs 2019 (winner)','2019年《忠誠報》讀者票選獎（獲獎）','2019年《忠诚报》读者票选奖（获奖）'),
 (3,'Libris Literatuur Prijs 2019 (shortlist)','2019年利布里斯文學獎（入圍決選）','2019年利布里斯文学奖（入围决选）'),
 (4,'NS Publieksprijs 2019 (nominee)','2019年荷蘭鐵路讀者票選獎（獲提名）','2019年荷兰铁路读者票选奖（获提名）'),
 (5,'Cutting Edge Awards 2019 (nominee)','2019年 Cutting Edge 大獎（獲提名）','2019年 Cutting Edge 大奖（获提名）'),
 (6,'E. du Perronprijs 2018 (nominated in 2019)','2018年度杜佩龍獎（2019年獲提名）','2018年度杜佩龙奖（2019年获提名）');
INSERT INTO featurePropertyI18n(featureId,propertyId,locale,value,valueGen)
 SELECT fid,pid,lang,(SELECT group_concat(CASE lang WHEN 'en' THEN en WHEN 'zh-hant' THEN hant ELSE hans END,char(10))
 FROM (SELECT * FROM _elnDistinction ORDER BY n)),0 FROM _elnChanged,_elnNames WHERE pid='eln_awards';
CREATE TABLE _elnDefinition(pid TEXT PRIMARY KEY,entry TEXT);
INSERT INTO _elnDefinition SELECT j.key,j.value FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.resourceId=project AND h.scope='project' JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId,json_each(r.content) j;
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
-- Preserve existing Hardcover definitions and revision metadata byte for byte where possible.
UPDATE _elnFields SET entry=json_set(json_extract(r.content,'$.properties.eln_hardcover'),'$.selection.valueJson',p.valueJson)
 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN featureProperty p ON p.featureId=f.id AND p.propertyId='eln_hardcover'
 WHERE fid=f.id AND pid='eln_hardcover' AND EXISTS(
 SELECT 1 FROM _elnChanged c WHERE c.fid=f.id AND c.pid='eln_hardcover');
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.properties',
 (SELECT json_group_object(pid,json(entry)) FROM _elnFields WHERE fid=f.id)),r.recordState,f.revisionVersion+1
 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN featureRevisionWriteScope w ON w.featureId=f.id WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1 FROM featureRevisionWriteScope w
 WHERE w.featureId=feature.id AND w.token IN(SELECT token FROM _elnRun);
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun);
DELETE FROM propertyCatalogRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
DROP TABLE _elnFields;
DROP TABLE _elnDefinition;
DROP TABLE _elnDistinction;
DROP TABLE _elnChanged;
DROP TABLE _elnNames;
DROP TABLE _elnTargets;
DROP TABLE _elnRun;
