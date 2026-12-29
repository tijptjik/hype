-- Refs #195. Sources and edition decisions in scripts/eln/edition-evidence.md.
-- Fill absent selections only. Preserve manually edited lists and all prior history.
CREATE TABLE _elnRun(token TEXT PRIMARY KEY,project TEXT,actor TEXT);
INSERT INTO _elnRun SELECT 'eln-edition-evidence','vGBvWfSZNELM',actorId FROM revisionChangeSet
 WHERE id='eln-hardcover' AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-edition-evidence');
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN historical editions and book awards',datetime('now') FROM _elnRun;
CREATE TABLE _elnChanged(fid TEXT,pid TEXT,val TEXT,PRIMARY KEY(fid,pid));
INSERT INTO _elnChanged VALUES
('eln2024Spot001','eln_publisher','New Directions'),
('eln2024Spot001','eln_translator','Michael Hofmann'),
('eln2024Spot002','eln_publisher','Parthian Books'),
('eln2024Spot002','eln_translator','Alex Zucker'),
('eln2024Spot003','eln_publisher','New York Review Books'),
('eln2024Spot003','eln_translator','Alex Andriesse'),
('eln2024Spot004','eln_publisher','MacLehose Press'),
('eln2024Spot004','eln_translator','Frank Wynne'),
('eln2025Book001','eln_publisher','Pushkin Press'),
('eln2025Book001','eln_translator','Imogen Taylor'),
('eln2025Book002','eln_publisher','Amazon Crossing'),
('eln2025Book002','eln_translator','Véronique Firkusny'),
('eln2025Book003','eln_publisher','Seven Stories Press'),
('eln2025Book003','eln_translator','Natasha Lehrer'),
('eln2025Book004','eln_publisher','Fitzcarraldo Editions'),
('eln2025Book004','eln_translator','Sophie Hughes'),
('eln2025Book005','eln_publisher','Archipelago Books'),
('eln2025Book005','eln_translator','Judith Sollosy'),
('eln2025Book006','eln_publisher','Restless Books'),
('eln2025Book006','eln_translator','Lola Rogers'),
('eln2025Book007','eln_publisher','Penguin Classics'),
('eln2025Book008','eln_publisher','Weidenfeld & Nicolson'),
('eln2025Book009','eln_publisher','Europa Editions'),
('eln2025Book009','eln_translator','Alison Anderson'),
('eln2025Book010','eln_publisher','Vintage Classics'),
('eln2025Book010','eln_translator','Margaret Jull Costa'),
('eln2025Book011','eln_publisher','MacLehose Press'),
('eln2025Book012','eln_publisher','Atthis Arts'),
('eln2025Book012','eln_translator','Yevheniia Dubrova and Hanna Leliv'),
('eln2025Book013','eln_publisher','Mariner Books'),
('eln2025Book013','eln_translator','Stanisław Barańczak and Clare Cavanagh'),
('eln2024Spot004','eln_isbn','9781529430820'),
('eln2025Book002','eln_isbn','9781542043144'),
('eln2025Book004','eln_isbn','9781804271049'),
('eln2025Book011','eln_isbn','9781529433838'),
('eln2025Book011','eln_translator','Robert Bononno'),
('elnBook00001','eln_publisher','Karmen Spiljak'),
('elnBook00001','eln_isbn','9786500263886'),
('elnBook00002','eln_publisher','Little Brown and Company'),
('elnBook00002','eln_isbn','9780316463188'),
('elnBook00003','eln_publisher','World Editions'),
('elnBook00003','eln_isbn','9781642861334'),
('elnBook00004','eln_publisher','Pan Macmillan'),
('elnBook00004','eln_isbn','9781529093674'),
('elnBook00004','eln_translator','Nicholas Caistor'),
('elnBook00005','eln_publisher','Bonnier Books Ltd'),
('elnBook00005','eln_isbn','9781804188408'),
('elnBook00005','eln_translator','Kristian London'),
('elnBook00007','eln_publisher','New Directions'),
('elnBook00007','eln_isbn','9780811220897'),
('elnBook00007','eln_translator','George Szirtes'),
('elnBook00008','eln_publisher','Spiegel & Grau'),
('elnBook00008','eln_isbn','9781954118669'),
('elnBook00009','eln_publisher','Penguin Books'),
('elnBook00009','eln_isbn','9780241984406'),
('elnBook00010','eln_publisher','HarperCollins'),
('elnBook00010','eln_isbn','9780008375416'),
('elnBook00010','eln_translator','Michele Hutchison'),
('elnBook00011','eln_publisher','Guernica World Editions'),
('elnBook00011','eln_isbn','9781771838528');
CREATE TABLE _elnPrizes(fid TEXT PRIMARY KEY,en TEXT,hant TEXT,hans TEXT);
INSERT INTO _elnPrizes VALUES
('eln2025Book003','Prix Femina 2023|Prix Goncourt des lycéens 2023|Premio Strega Europeo 2024','2023 年費米娜文學獎|2023 年高中生龔古爾文學獎|2024 年歐洲斯特雷加文學獎','2023 年费米娜文学奖|2023 年高中生龚古尔文学奖|2024 年欧洲斯特雷加文学奖'),
('eln2025Book009','Prix Renaudot 2021|Premio Strega Europeo 2022','2021 年勒諾多文學獎|2022 年歐洲斯特雷加文學獎','2021 年勒诺多文学奖|2022 年欧洲斯特雷加文学奖'),
('eln2025Book012','BSFA Awards 2024 — Novel (longlist)','2024 年英國科幻協會獎長篇小說類（初選）','2024 年英国科幻协会奖长篇小说类（初选）'),
('elnBook00005','Petrona Award 2025|CWA Crime Fiction in Translation Dagger 2025 (shortlist)','2025 年佩特羅娜獎|2025 年英國犯罪作家協會翻譯犯罪小說匕首獎（決選）','2025 年佩特罗娜奖|2025 年英国犯罪作家协会翻译犯罪小说匕首奖（决选）'),
('elnBook00009','Nero Book Award for Fiction 2023|An Post Irish Book of the Year 2023|Booker Prize 2023 (shortlist)|Writers’ Prize for Fiction 2024 (shortlist)','2023 年尼祿圖書獎小說類|2023 年愛爾蘭郵政年度圖書|2023 年布克獎（決選）|2024 年作家獎小說類（決選）','2023 年尼禄图书奖小说类|2023 年爱尔兰邮政年度图书|2023 年布克奖（决选）|2024 年作家奖小说类（决选）'),
('elnBook00004','Cognac Prize 2022|CWA Crime Fiction in Translation Dagger (shortlist)','2022 年干邑文學獎|英國犯罪作家協會翻譯犯罪小說匕首獎（決選）','2022 年干邑文学奖|英国犯罪作家协会翻译犯罪小说匕首奖（决选）');
INSERT INTO _elnChanged SELECT fid,'eln_awards',NULL FROM _elnPrizes;
DELETE FROM _elnChanged WHERE EXISTS(SELECT 1 FROM featureProperty WHERE featureId=fid AND propertyId=pid)
 OR NOT EXISTS(SELECT 1 FROM feature f JOIN _elnRun ON f.projectId=project WHERE f.id=fid
 AND f.layerId IN('lvWu_dCwiVZt','0bf1RYWdpaAt','vli8hfmD-XEZ') AND NOT f.isPendingReview AND NOT f.isArchived AND NOT f.isDraft);
INSERT INTO featureRevisionWriteScope SELECT DISTINCT fid,token FROM _elnChanged,_elnRun;
INSERT INTO featureProperty(featureId,propertyId,value) SELECT fid,pid,val FROM _elnChanged;
INSERT INTO featurePropertyI18n(featureId,propertyId,locale,value,valueGen)
 SELECT c.fid,c.pid,j.value,replace(CASE j.value WHEN 'en' THEN en WHEN 'zh-hant' THEN hant ELSE hans END,'|',char(10)),0
 FROM _elnChanged c JOIN _elnPrizes a ON c.fid=a.fid,json_each('["en","zh-hant","zh-hans"]') j WHERE c.pid='eln_awards';
-- Refresh only changed selections in the accepted snapshots.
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
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.properties',(SELECT json_group_object(pid,json(entry)) FROM _elnFields WHERE fid=f.id),
 '$.profile.nameTemplate',json(f.nameTemplate)),r.recordState,f.revisionVersion+1 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN featureRevisionWriteScope w ON w.featureId=f.id WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1 FROM featureRevisionWriteScope w WHERE w.featureId=feature.id AND w.token IN(SELECT token FROM _elnRun);
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun);
DROP TABLE _elnChanged;
DROP TABLE _elnDefinition;
DROP TABLE _elnFields;
DROP TABLE _elnRun;
DROP TABLE _elnPrizes;
