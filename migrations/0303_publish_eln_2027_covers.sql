-- Refs #195. Authorised 2027 covers only. Bind by source hash, project, accepted gallery pin and feature identity.
CREATE TABLE _elnCoverSource(fid TEXT PRIMARY KEY,digest TEXT UNIQUE);
INSERT INTO _elnCoverSource VALUES
('eln2027BookCZ', '1f00f9b212d6434de30da9c3f73405ba0ff7a7822848e2aaa50fdd33279f6dc5'),
('eln2027Slot02', 'd26710ef82669b30408a2d83f98d02459f79b13f16ceb1ca6c33f84e2009a8fd'),
('eln2027BookDE', '4cb16126570376cce742f89b5fdabc32150067af37702442303403d3f2bc4a48'),
('eln2027Slot04', 'bb7d6f1326600bc88a9284d78da7fb0484639f89aaffa004c78d060830b1edb3'),
('eln2027Slot06', '5c712f1a5fabab75f18dc4aeff77e2553c35c5cf7cec4a94111224bf127d48de'),
('eln2027Slot05', '9ce600830a01355ea6ddaa18c130a8fe1258626e5f9311272fb7ca85363ee1bd'),
('eln2027Slot07', '67e42952690b6b37b0fa1d475730356d1e2c04a7b64c06d795e9dee68eff307b'),
('eln2027Slot08', 'c3a6e6aab1addb3dbead539253b8afd7e1ad10f76505983e94a40a0f67527be8'),
('eln2027Slot09', '092fc11774dd641d288942d425c8f3f2308877eeb6e4848d2e62b7c167d18dd6');
CREATE TABLE _elnCovers(fid TEXT PRIMARY KEY,iid TEXT UNIQUE,previous TEXT,actor TEXT,token TEXT);
INSERT INTO _elnCovers
 SELECT f.id,i.id,r.id,c.actorId,'eln-publish-covers-2027-v1' FROM _elnCoverSource s
 JOIN feature f ON f.id=s.fid AND f.layerId='zJJawV9ay56p' AND f.projectId='vGBvWfSZNELM'
 JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
 JOIN featureRevisionImage pin ON pin.featureRevisionId=r.id AND pin.intent='canonical' AND pin.position=0
 JOIN featureImage fi ON fi.imageId=pin.imageId AND fi.featureId=f.id AND fi.intent='canonical'
 JOIN image i ON i.id=fi.imageId AND i.contentHash=s.digest AND NOT i.isArchived
 JOIN imageRevision ir ON ir.id=pin.imageRevisionId AND ir.imageId=i.id
 JOIN imageAssetVersion av ON av.id=ir.assetVersionId AND av.imageId=i.id AND av.contentHash=s.digest AND av.mediaType='image/webp'
 JOIN revisionChangeSet c ON c.id='eln-2027-books-v1'
 WHERE f.isPublished AND NOT f.isArchived AND NOT f.isDraft
 AND json_extract(r.content,'$.gallery.entries."'||i.id||'".imageRevisionId')=ir.id
 AND json_extract(r.content,'$.gallery.entries."'||i.id||'".intent')='canonical'
 AND EXISTS(SELECT 1 FROM eventPublic WHERE id='eln-2027')
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-publish-covers-2027-v1');
-- A target without the verified objects can replay this file after the separate upload.
DELETE FROM _elnCovers WHERE (SELECT count(*) FROM _elnCovers)<>9;
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT DISTINCT token,actor,'migration','Publish nine approved ELN 2027 book covers',datetime('now') FROM _elnCovers;
INSERT INTO featureRevisionWriteScope SELECT fid,token FROM _elnCovers;
UPDATE featureImage SET isPublished=1,localIsPublished=1,publishedAt=coalesce(publishedAt,datetime('now')),publisherId=coalesce(publisherId,c.actor)
 FROM _elnCovers c WHERE featureId=c.fid AND imageId=c.iid;
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||fid,fid,previous,token,json_set(r.content,'$.gallery.entries."'||iid||'".isPublished',json('true')),r.recordState,r.sequence+1
 FROM _elnCovers c JOIN featureRevision r ON r.id=c.previous AND r.featureId=c.fid;
UPDATE feature SET currentRevisionId=token||'-'||fid,revisionVersion=revisionVersion+1 FROM _elnCovers WHERE id=fid AND currentRevisionId=previous;
DELETE FROM featureRevisionWriteScope WHERE token='eln-publish-covers-2027-v1';
DROP TABLE _elnCovers;
DROP TABLE _elnCoverSource;
