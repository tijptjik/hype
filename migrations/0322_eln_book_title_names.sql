-- Refs #195. Use the existing ELN registry across editions. Keep historical
-- versions immutable and leave installations without the ELN catalogue untouched.
CREATE TABLE _elnNameRun(token TEXT PRIMARY KEY, project TEXT, registry TEXT, actor TEXT, rule TEXT);
INSERT INTO _elnNameRun
 SELECT 'eln-book-titles-v4', p.id, t.id, c.actorId,
 json_object('base','feature','conditions',json_array(),'registry',json_object('id',t.id,'version',4))
 FROM project p JOIN displayTemplate t ON t.organisationId=p.organisationId
 JOIN revisionChangeSet c ON c.id='eln-book-titles-v3'
 WHERE p.id='vGBvWfSZNELM' AND t.id='eln-2027-books-v1' AND t.version=3
 AND EXISTS(SELECT 1 FROM projectProperty WHERE projectId=p.id AND propertyId='eln_bookTitle')
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-book-titles-v4');

INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN feature names from Book title across all editions',datetime('now') FROM _elnNameRun;
INSERT INTO displayTemplateRevision(templateId,version,definition,actorId,createdAt)
 SELECT registry,4,json_set(r.definition,'$.name','ELN book title','$.locales',json_object(
 'en','{{ properties.eln_bookTitle ?? feature.name }}',
 'zh-hant','{{ properties.eln_bookTitle ?? feature.name }}',
 'zh-hans','{{ properties.eln_bookTitle ?? feature.name }}')),actor,datetime('now')
 FROM _elnNameRun JOIN displayTemplateRevision r ON r.templateId=registry AND r.version=3;
UPDATE displayTemplate SET version=4 WHERE id IN (SELECT registry FROM _elnNameRun);

-- The project owns the default for Reading and both original ELN listing types.
-- Retire matching layer pins only. Preserve independent rules and type catalogues.
CREATE TABLE _elnNamePolicy(scopeType TEXT,scopeId TEXT,rules TEXT,PRIMARY KEY(scopeType,scopeId));
INSERT INTO _elnNamePolicy
 SELECT p.scopeType,p.scopeId,json_set(p.namingRules,
 '$.reading',json(rule),'$.object',json(rule),'$.place',json(rule))
 FROM featureIntentPolicy p JOIN _elnNameRun ON p.scopeType='project' AND p.scopeId=project
 WHERE NOT EXISTS(SELECT 1 FROM json_each(p.namingRules) j WHERE j.key IN ('reading','object','place')
 AND json_extract(j.value,'$.registry.id') IS NOT registry);
INSERT INTO _elnNamePolicy
 SELECT p.scopeType,p.scopeId,coalesce((SELECT json_group_object(j.key,json(j.value))
 FROM json_each(p.namingRules) j WHERE j.key NOT IN ('reading','object','place')
 OR json_extract(j.value,'$.registry.id') IS NOT registry),'{}')
 FROM featureIntentPolicy p JOIN layer l ON p.scopeType='layer' AND p.scopeId=l.id
 JOIN _elnNameRun ON l.projectId=project
 WHERE EXISTS(SELECT 1 FROM _elnNamePolicy WHERE scopeType='project')
 AND EXISTS(SELECT 1 FROM json_each(p.namingRules) j WHERE j.key IN ('reading','object','place')
 AND json_extract(j.value,'$.registry.id')=registry);
UPDATE featureIntentPolicy AS p SET namingRules=n.rules,version=p.version+1,actorId=actor
 FROM _elnNamePolicy n,_elnNameRun WHERE p.scopeType=n.scopeType AND p.scopeId=n.scopeId;
INSERT INTO featureIntentPolicyRevision(id,scopeType,scopeId,definition,version,actorId,namingRules)
 SELECT token||'-'||p.scopeType||'-'||p.scopeId,p.scopeType,p.scopeId,p.definition,p.version,actor,p.namingRules
 FROM featureIntentPolicy p JOIN _elnNamePolicy n USING(scopeType,scopeId),_elnNameRun;

-- Only accepted, current book records participate. Keep archived places, empty
-- slots, unrelated templates, authored bases and explicit locale overrides intact.
CREATE TABLE _elnNameBook(fid TEXT PRIMARY KEY,book TEXT NOT NULL);
INSERT INTO _elnNameBook
 SELECT f.id,b.value FROM feature f JOIN _elnNameRun ON f.projectId=project
 JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle'
 JOIN featureRevision r ON r.featureId=f.id AND r.id=f.currentRevisionId
 WHERE NOT f.isArchived AND NOT f.isDraft AND NOT f.isPendingReview
 AND trim(b.value)<>'' AND json_extract(r.content,'$.properties.eln_bookTitle.selection.value')=b.value
 AND (f.nameTemplate IS NULL OR json_extract(f.nameTemplate,'$.rule.registry.id')=registry);
INSERT INTO featureRevisionWriteScope SELECT fid,token FROM _elnNameBook,_elnNameRun;

-- The accepted-revision service replaces these outputs on each later save.
-- Only materialize existing translations. Unconfigured locales retain their base.
DELETE FROM featureDisplayTemplateOutput WHERE featureId IN (SELECT fid FROM _elnNameBook);
INSERT INTO featureDisplayTemplateOutput(featureId,locale,templateId,templateVersion,title)
 SELECT fid,i.locale,registry,4,coalesce(i.nameOverride,CASE
 WHEN lower(i.locale) IN ('en','zh-hant','zh-hans') THEN book ELSE i.baseName END,i.title)
 FROM _elnNameBook JOIN featureI18n i ON i.featureId=fid,_elnNameRun;
UPDATE feature SET nameTemplate=json_set(coalesce(nameTemplate,'{}'),'$.rule',json(rule))
 FROM _elnNameRun WHERE id IN (SELECT fid FROM _elnNameBook);
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.profile.nameTemplate',json(f.nameTemplate)),
 r.recordState,f.revisionVersion+1 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN _elnNameBook ON fid=f.id,_elnNameRun;
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1
 FROM _elnNameBook,_elnNameRun WHERE id=fid;
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnNameRun);
DROP TABLE _elnNameBook;
DROP TABLE _elnNamePolicy;
DROP TABLE _elnNameRun;
