-- Refs #195. User-supplied work pages for the two links omitted by 0324.
CREATE TABLE _elnSupplied(fid TEXT PRIMARY KEY,book TEXT,isbn TEXT,url TEXT);
-- BEGIN supplied Hardcover works
INSERT INTO _elnSupplied VALUES('eln2025Book012','The Factory','9781961654242','https://hardcover.app/books/the-factory-2024');
INSERT INTO _elnSupplied VALUES('elnBook00011','(IN)Visible','9781771838528','https://hardcover.app/books/in-visible');
-- END supplied Hardcover works

-- Restore only the removed field definition. Start from the current accepted
-- content so intervening edits survive. Skip links subsequently added or removed.
CREATE TABLE _elnRestore(fid TEXT PRIMARY KEY,head TEXT,entry TEXT,val TEXT);
INSERT INTO _elnRestore
 SELECT f.id,r.id,json_extract(old.content,'$.properties.eln_hardcover'),
 json_object('version',1,'items',json_array(json_object('id','hardcover','url',s.url,
 'label',json_object('en','Hardcover','zhHant','Hardcover','zhHans','Hardcover'))))
 FROM _elnSupplied s JOIN feature f ON f.id=s.fid
 JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
 JOIN featureRevision removed ON removed.featureId=f.id AND removed.changeSetId='eln-direct-hardcover-v1'
 JOIN featureRevision old ON old.id=removed.previousRevisionId AND old.featureId=f.id
 JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle' AND b.value=s.book
 JOIN featureProperty i ON i.featureId=f.id AND i.propertyId='eln_isbn' AND i.value=s.isbn
 WHERE f.projectId='vGBvWfSZNELM' AND NOT f.isArchived AND NOT f.isDraft AND NOT f.isPendingReview
 AND json_extract(r.content,'$.properties.eln_bookTitle.selection.value')=s.book
 AND json_extract(r.content,'$.properties.eln_isbn.selection.value')=s.isbn
 AND json_type(old.content,'$.properties.eln_hardcover')='object'
 AND NOT EXISTS(SELECT 1 FROM featureRevision x WHERE x.featureId=f.id AND x.sequence>=removed.sequence
 AND json_type(x.content,'$.properties.eln_hardcover') IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM featureProperty WHERE featureId=f.id AND propertyId='eln_hardcover')
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-supplied-hardcover-v1');

INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT 'eln-supplied-hardcover-v1',actorId,'migration','ELN Hardcover pages for The Factory and (IN)Visible',datetime('now')
 FROM revisionChangeSet WHERE id='eln-direct-hardcover-v1' AND EXISTS(SELECT 1 FROM _elnRestore);
INSERT INTO featureRevisionWriteScope SELECT fid,'eln-supplied-hardcover-v1' FROM _elnRestore;
INSERT INTO featureProperty(featureId,propertyId,valueJson) SELECT fid,'eln_hardcover',val FROM _elnRestore;
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT 'eln-supplied-hardcover-v1-'||fid,fid,head,'eln-supplied-hardcover-v1',
 json_set(r.content,'$.properties.eln_hardcover',json_set(entry,'$.selection.valueJson',val)),
 r.recordState,r.sequence+1 FROM _elnRestore JOIN featureRevision r ON r.id=head;
UPDATE feature SET currentRevisionId='eln-supplied-hardcover-v1-'||fid,revisionVersion=revisionVersion+1
 FROM _elnRestore WHERE id=fid AND currentRevisionId=head;
DELETE FROM featureRevisionWriteScope WHERE token='eln-supplied-hardcover-v1' AND featureId IN(SELECT fid FROM _elnRestore);
DROP TABLE _elnRestore;
DROP TABLE _elnSupplied;
