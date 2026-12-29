-- Refs #195. Correct the original spelling only, preserving later editorial changes.
CREATE TABLE _elnCase(fid TEXT PRIMARY KEY,token TEXT,actor TEXT,title TEXT);
INSERT INTO _elnCase SELECT f.id,'eln-cyanide-title',c.actorId,'Add Cyanide to Taste'
 FROM feature f JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle'
 JOIN featureRevision r ON r.id=f.currentRevisionId JOIN revisionChangeSet c ON c.id='eln-edition-fields'
 WHERE f.id='elnBook00001' AND f.layerId='vli8hfmD-XEZ' AND f.projectId='vGBvWfSZNELM'
 AND f.nameTemplate IS NULL AND NOT f.isPendingReview AND NOT f.isDraft AND NOT f.isArchived
 AND i.baseName=i.title AND i.title='Add cyanide to taste' AND b.value=i.title
 AND json_extract(r.content,'$.translations.en.title.value')=i.title
 AND json_extract(r.content,'$.properties.eln_bookTitle.selection.value')=b.value
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-cyanide-title');
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','Correct title case of Add Cyanide to Taste',datetime('now') FROM _elnCase;
INSERT INTO featureRevisionWriteScope SELECT fid,token FROM _elnCase;
UPDATE featureProperty SET value=(SELECT title FROM _elnCase) WHERE featureId IN(SELECT fid FROM _elnCase) AND propertyId='eln_bookTitle';
UPDATE featureI18n SET baseName=(SELECT title FROM _elnCase) WHERE featureId IN(SELECT fid FROM _elnCase) AND locale='en';
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.translations.en.title.value',title,
 '$.properties.eln_bookTitle.selection.value',title),r.recordState,f.revisionVersion+1
 FROM _elnCase JOIN feature f ON f.id=fid JOIN featureRevision r ON r.id=f.currentRevisionId;
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1 FROM _elnCase WHERE id=fid;
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnCase);
DROP TABLE _elnCase;
