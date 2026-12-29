-- Refs #195. Publish remaining ELN gallery pins on public reading stops only.
-- No draft, hidden feature, other project, or legal rights fields are changed.
CREATE TABLE _elnPublicStop(fid TEXT PRIMARY KEY);
INSERT INTO _elnPublicStop SELECT f.id FROM feature f JOIN layer l ON f.layerId=l.id AND l.projectId=f.projectId
 JOIN project p ON p.id=f.projectId AND p.code='eln' AND p.id='vGBvWfSZNELM' AND p.isPublished AND NOT p.isArchived
 WHERE l.isPublished AND NOT l.isArchived AND f.isPublished AND NOT f.isArchived AND NOT f.isDraft AND NOT f.isPendingReview
 AND f.id IN (
'eln2024Spot001','eln2024Spot002','eln2024Spot003','eln2024Spot004','eln2025Book001','eln2025Book002','eln2025Book003','eln2025Book004','eln2025Book005','eln2025Book006','eln2025Book007','eln2025Book008','eln2025Book009','eln2025Book010','eln2025Book011','eln2025Book012','eln2025Book013','elnBook00001','elnBook00002','elnBook00003','elnBook00004','elnBook00005','elnBook00006','elnBook00007','elnBook00008','elnBook00009','elnBook00010','elnBook00011','eln2027BookCZ','eln2027BookDE','eln2027Slot02','eln2027Slot04','eln2027Slot05','eln2027Slot06','eln2027Slot07','eln2027Slot08','eln2027Slot09');
CREATE TABLE IF NOT EXISTS personImagePublication(
 projectId TEXT NOT NULL,personId TEXT NOT NULL,imageRevisionId TEXT NOT NULL,
 changeSetId TEXT NOT NULL REFERENCES revisionChangeSet(id),
 PRIMARY KEY(projectId,personId,imageRevisionId),
 FOREIGN KEY(projectId,personId,imageRevisionId) REFERENCES personImage(projectId,personId,imageRevisionId));
CREATE TABLE _elnMedia(fid TEXT,previous TEXT,iid TEXT,PRIMARY KEY(fid,iid));
INSERT INTO _elnMedia
 SELECT f.id,r.id,i.id FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
 JOIN featureRevisionImage pin ON pin.featureRevisionId=r.id JOIN image i ON i.id=pin.imageId AND NOT i.isArchived
 JOIN featureImage fi ON fi.featureId=f.id AND fi.imageId=i.id
 WHERE EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-catalogue-v2') AND f.id IN _elnPublicStop AND json_extract(r.content,'$.gallery.entries."'||i.id||'".imageRevisionId')=pin.imageRevisionId
 AND (NOT fi.isPublished OR fi.localIsPublished=0 OR json_extract(r.content,'$.gallery.entries."'||i.id||'".isPublished')=0)
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-media-v1');
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT 'eln-media-v1',actorId,'migration','Publish approved ELN galleries and portraits',datetime('now')
 FROM revisionChangeSet WHERE id='eln-catalogue-v2' AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-media-v1');
INSERT INTO featureRevisionWriteScope SELECT DISTINCT fid,'eln-media-v1' FROM _elnMedia;
UPDATE featureImage SET isPublished=1,localIsPublished=1,publishedAt=coalesce(publishedAt,datetime('now')),
 publisherId=coalesce(publisherId,(SELECT actorId FROM revisionChangeSet WHERE id='eln-media-v1'))
 WHERE (featureId,imageId) IN(SELECT fid,iid FROM _elnMedia);
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT 'eln-media-v1-'||r.featureId,r.featureId,r.id,'eln-media-v1',
 json_set(r.content,'$.gallery.entries',(SELECT json_group_object(j.key,json(CASE WHEN m.iid IS NULL THEN j.value ELSE json_set(j.value,'$.isPublished',json('true')) END))
 FROM json_each(r.content,'$.gallery.entries') j LEFT JOIN _elnMedia m ON m.fid=r.featureId AND m.iid=j.key)),r.recordState,r.sequence+1
 FROM featureRevision r WHERE r.id IN(SELECT previous FROM _elnMedia);
UPDATE feature SET currentRevisionId='eln-media-v1-'||id,revisionVersion=revisionVersion+1 WHERE currentRevisionId IN(SELECT previous FROM _elnMedia);
DELETE FROM featureRevisionWriteScope WHERE token='eln-media-v1';
-- Portrait imports can run after the catalogue migration. Replaying discovers verified new assets only.
INSERT INTO personImagePublication
 SELECT pi.projectId,pi.personId,pi.imageRevisionId,'eln-media-v1' FROM personImage pi JOIN person p ON p.id=pi.personId AND p.projectId=pi.projectId
 JOIN imageRevision ir ON ir.id=pi.imageRevisionId JOIN image i ON i.id=ir.imageId AND NOT i.isArchived
 WHERE p.projectId='vGBvWfSZNELM' AND json_extract(p.profile,'$.published')=1
 AND EXISTS(SELECT 1 FROM personAppearance a WHERE a.personId=p.id AND a.featureId IN _elnPublicStop AND json_extract(a.overrides,'$.published')=1)
 AND EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-media-v1')
 ON CONFLICT DO NOTHING;
DROP TABLE _elnMedia;
DROP TABLE _elnPublicStop;
