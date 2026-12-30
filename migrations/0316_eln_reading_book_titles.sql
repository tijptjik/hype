-- Refs #195. Book title is the only input to revision three of the ELN reading rule.
-- Work only on the original nine accepted listings. Keep overrides, author credits, events
-- and historical editions intact. A different template or a missing book requires review.
CREATE TABLE _elnTitles(fid TEXT PRIMARY KEY,book TEXT NOT NULL);
INSERT INTO _elnTitles
SELECT f.id,b.value FROM feature f JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle'
JOIN featureRevision r ON r.featureId=f.id AND r.id=f.currentRevisionId
JOIN featureDisplayTemplateOutput o ON o.featureId=f.id AND o.locale='en'
WHERE f.projectId='vGBvWfSZNELM' AND f.layerId='zJJawV9ay56p'
 AND f.id IN ('eln2027BookCZ','eln2027BookDE','eln2027Slot02','eln2027Slot04','eln2027Slot05',
              'eln2027Slot06','eln2027Slot07','eln2027Slot08','eln2027Slot09')
 AND NOT f.isArchived AND NOT f.isPendingReview AND NOT f.isDraft
 AND coalesce(f.featureType,'reading')='reading'
 AND o.templateId='eln-2027-books-v1' AND o.templateVersion=2
 AND json_extract(f.nameTemplate,'$.rule.registry.id')=o.templateId
 AND json_extract(f.nameTemplate,'$.rule.registry.version')=o.templateVersion
 AND json_extract(r.content,'$.properties.eln_bookTitle.selection.value')=b.value AND trim(b.value)<>'';
CREATE TABLE _elnTitleRun(token TEXT PRIMARY KEY,actor TEXT,registry TEXT);
INSERT INTO _elnTitleRun SELECT 'eln-book-titles-v3',c.actorId,t.id
 FROM displayTemplate t JOIN revisionChangeSet c ON c.id='eln-catalogue-v2'
 WHERE t.id='eln-2027-books-v1' AND t.version=2 AND (SELECT count(*) FROM _elnTitles)=9
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-book-titles-v3');
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN 2027 reading names from Book title',datetime('now') FROM _elnTitleRun;
INSERT INTO displayTemplateRevision(templateId,version,definition,actorId,createdAt)
 SELECT registry,3,json_set(r.definition,'$.locales',json_object(
 'en','{{ properties.eln_bookTitle }}','zh-hant','{{ properties.eln_bookTitle }}','zh-hans','{{ properties.eln_bookTitle }}')),
 actor,datetime('now') FROM _elnTitleRun JOIN displayTemplateRevision r ON r.templateId=registry AND r.version=2;
UPDATE displayTemplate SET version=3 WHERE id IN(SELECT registry FROM _elnTitleRun);

-- Advance only defaults pinned to this template, including Reading when already configured.
CREATE TABLE _elnTitlePolicy(rules TEXT);
INSERT INTO _elnTitlePolicy
SELECT json_group_object(j.key,json(CASE WHEN j.key IN ('reading','object','place')
 AND json_extract(j.value,'$.registry.id')=registry AND json_extract(j.value,'$.registry.version') IN (1,2)
 THEN json_set(j.value,'$.registry.version',3) ELSE j.value END))
FROM featureIntentPolicy p,_elnTitleRun,json_each(p.namingRules) j
WHERE p.scopeType='layer' AND p.scopeId='zJJawV9ay56p' GROUP BY p.scopeId;
DELETE FROM _elnTitlePolicy WHERE json(rules)=(SELECT json(namingRules) FROM featureIntentPolicy WHERE scopeType='layer' AND scopeId='zJJawV9ay56p');
UPDATE featureIntentPolicy SET namingRules=rules,version=version+1,actorId=actor
 FROM _elnTitleRun,_elnTitlePolicy WHERE scopeType='layer' AND scopeId='zJJawV9ay56p' AND json(namingRules)<>json(rules);
INSERT INTO featureIntentPolicyRevision(id,scopeType,scopeId,definition,version,actorId,namingRules)
 SELECT token,scopeType,scopeId,definition,version,actor,namingRules FROM featureIntentPolicy,_elnTitleRun
 WHERE scopeType='layer' AND scopeId='zJJawV9ay56p' AND EXISTS(SELECT 1 FROM _elnTitlePolicy);

-- Seed the same accepted template outputs that the standard Feature editor regenerates on save.
INSERT INTO featureRevisionWriteScope SELECT fid,token FROM _elnTitles,_elnTitleRun;
UPDATE featureDisplayTemplateOutput SET templateVersion=3,title=book FROM _elnTitles,_elnTitleRun
 WHERE featureId=fid AND templateId=registry AND templateVersion=2;
UPDATE feature SET nameTemplate=json_set(nameTemplate,'$.rule.registry.version',3)
 WHERE id IN(SELECT fid FROM _elnTitles,_elnTitleRun);
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.profile.nameTemplate',json(f.nameTemplate)),
 r.recordState,f.revisionVersion+1 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN _elnTitles ON fid=f.id,_elnTitleRun;
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1 FROM _elnTitles,_elnTitleRun WHERE id=fid;
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnTitleRun);
DROP TABLE _elnTitlePolicy;
DROP TABLE _elnTitles;
DROP TABLE _elnTitleRun;
