-- Refs #195. Object receipts verified in hype-assets-raw-prod and hype-assets-prod.
-- Replay after the source import, publication and 0301–0304. Storage paths are immutable
-- (the local segment is part of the object key, not the namespace). Preserve existing assets.
CREATE TABLE _elnReceipt(owner TEXT PRIMARY KEY,kind TEXT,identity TEXT,digest TEXT UNIQUE,size INTEGER,mime TEXT,width INTEGER,height INTEGER,source TEXT);
INSERT INTO _elnReceipt VALUES
('eln-author-eln2025Book006','person','Juhani Karila','db80af7716e573df5042a63a1aff4d60aead056a9aa5224b5ec524afb24dd56e',245191,'image/jpeg',500,750,'https://assets.hardcover.app/author/496960/92aeff2f-acac-4a31-b22a-f7ecc07d60b9.jpg'),
('eln-author-eln2025Book010','person','José Saramago','bda14770df71f1d00933a1c123eba0a6783fa21cee58f6fd0bfb0f134150bd60',40815,'image/jpeg',200,199,'https://assets.hardcover.app/author/216654/6143294345113217.jpg'),
('eln-author-eln2027Slot04','person','László Krasznahorkai','89a8fe19a0e45b7857346e357295d9267769834e9259dbd00fcb50579ea41cd4',7720,'image/jpeg',270,270,'https://assets.hardcover.app/author/69326/7476eb21-c7c9-4f85-893a-7deeaedf86ab.jpg'),
('eln-author-eln2027Slot06','person','Maggie O''Farrell','317788657eb38340d5c03dd8fe9df09aa0ade01b3b03252d0ddc242ddfbc81d9',144228,'image/png',270,270,'https://assets.hardcover.app/author/95505/bde02c64-ed47-4554-8508-ad6f0d4cab52.png'),
('eln-reader-eln2025Book002','person','Vincent Tang Ka-lai','66f992882e8a2a10cfc7d5863566a7762a9404483aa6572b475b67954328c742',371841,'image/jpeg',2900,3867,'https://mzv.gov.cz/file/6087479/ELN25_Foto_5_Ceske_cteni_copy.jpeg_sanitized_.jpg'),
('eln-reader-eln2025Book011','person','Ms. Eva Wong','885f9acab6d63bcbae43f32e5b76ea808acc788387bc48314d21f85487ece0e7',432598,'image/png',1268,1522,'https://mzv.gov.cz/file/6087297/ELN25_Foto_7_Svycarske_cteni_copy_sanitized_.png'),
('eln-reader-eln2027BookDE','person','Chung Yik Sau','044aea8c74e463dfa49753f5b9264dd8b1678390c610ee6a7c954b4822796a5b',191940,'image/webp',973,1002,'ELN 2027 supplied portrait'),
('eln-reader-eln2027Slot02','person','Angela Yu','b965652e8b2d68655423674efaf146544d27f7c567ae14ffe94adfabf022ec18',82870,'image/webp',576,980,'ELN 2027 supplied portrait'),
('eln-reader-eln2027Slot04','person','Attila Gönczy, VULGO Theatre','94b76d90bfee7736f0eb24cffdd0278da492c82f33b3e0a33252abbdc939c087',374494,'image/webp',1638,2048,'ELN 2027 supplied portrait'),
('eln-reader-eln2027Slot05','person','Lilli Chung','65b1b54efa6ef30ef479e265d963290213fc8ba6c19dddae2524d683474c9818',352894,'image/webp',1623,1074,'ELN 2027 supplied portrait'),
('eln-reader-eln2027Slot07','person','Mart van de Ven','b7dcf90edc844267aaffe0600dc1685bd8b1e73fd87ddf8abf233ce02a499d38',278092,'image/webp',992,1586,'ELN 2027 supplied portrait'),
('eln-reader-eln2027Slot08','person','Kelleigh W.Y.Poon','66f0f4866cc9fb1470525c34bbc322a6748a021ab67fec103d4b5cb5f47ae607',88776,'image/webp',909,1245,'ELN 2027 supplied portrait'),
('eln-reader-eln2027Slot09','person','Manna','8a63ad6b2d46204e03d16be1b48e014fe4623fef9eb6c99bd400bf3ce0390b79',150692,'image/webp',900,1235,'ELN 2027 supplied portrait'),
('eln2024Spot001','cover','Kairos','4739e91971443e6c847a67d5fbfcabe740a6a9945bbde5a65cf9b1a186ea58b4',185835,'image/jpeg',1000,1484,'ELN source inventory'),
('eln2024Spot002','cover','The Lake','df62909324654ca1d3b194f732211930f4c46b98971af3c1e8882cb7c0b65f3d',64256,'image/jpeg',391,600,'ELN source inventory'),
('eln2024Spot003','cover','My Stupid Intentions','8cd7c3e0336a6797a3d9e464d3c835f503573ba70db9f5312c39277faff1b828',33640,'image/jpeg',304,450,'ELN source inventory'),
('eln2024Spot004','cover','Dear Dickhead','59bc234f48a21335958a321b47ecb90527526985fa1c9c55dd6c8341a770cc98',133695,'image/jpeg',815,1250,'ELN source inventory'),
('eln2025Book001','cover','Glorious People','5b3ff3181979cae5c69015afc316e54eca18e2a6d83f15b5edcdb73ac7c0e745',280563,'image/jpeg',994,1600,'ELN source inventory'),
('eln2025Book002','cover','Gerta','caa7ff6c22b00af3159655c1879c3c86034953fb4de15f80c2308d1a38590766',20407,'image/jpeg',267,400,'ELN source inventory'),
('eln2025Book003','cover','Sad Tiger','9243f02a1c72000286ceabc0c3ea7bc22cd3ff080f1fa63d4afc63f22f80d793',31570,'image/jpeg',306,450,'ELN source inventory'),
('eln2025Book004','cover','Perfection','e83de3b9bd54bf77f04c42c2b064129539e1710fb3bc4dac2cebc04b733975dd',13627,'image/jpeg',400,499,'ELN source inventory'),
('eln2025Book005','cover','The End','fd3579fc6c8090f4cea9fc52bd1c62f7212ab64b9b98ca6e18d3805572de23c0',133498,'image/jpeg',1387,1600,'ELN source inventory'),
('eln2025Book006','cover','Fishing for the Little Pike','7fc1dd363df4f6807fa52b2c0b459c51e29c965e81c5778e98096dcb37015f39',222050,'image/jpeg',1046,1600,'ELN source inventory'),
('eln2025Book007','cover','Dubliners','be5f67d6705d5ae4919bd0bd12a8d09decf0797c27bac23d357a8d7c8b2e5f8a',40119,'image/jpeg',326,500,'ELN source inventory'),
('eln2025Book008','cover','The City of Mist','6bef4b04d5d26131c90bf8253552cf9284e2e0b87224c80ba94ba3dfedb53e6e',312727,'image/jpeg',813,1250,'ELN source inventory'),
('eln2025Book009','cover','First Blood','c2cf4764ee1c8297ee9f7bf7c629035a9e39d9a59a64c11086cbc8983b3ccf5a',254675,'image/jpeg',1040,1600,'ELN source inventory'),
('eln2025Book010','cover','Death at Intervals','7ee30b9578b19c2fb92046df3874ea9beea2e47de82e2d078453d67d84b6e36a',61084,'image/jpeg',325,500,'ELN source inventory'),
('eln2025Book011','cover','The Alaska Sanders Affair','5458a69fb6f2ed16bef04769f8f62812e678d54fc5f893123c2a70681a706db6',194962,'image/jpeg',811,1250,'ELN source inventory'),
('eln2025Book012','cover','The Factory','00c31afcd46e5ee9797b307c69f08c64e8894d7950754940ee6da5dadcc45664',107512,'image/jpeg',800,1200,'ELN source inventory'),
('eln2025Book013','cover','Poems New and Collected','48cd44b930cbce6b89d1fbe81d802734fc052723a773549a06fbf853202d2fef',53459,'image/jpeg',332,500,'ELN source inventory'),
('eln2027BookCZ','cover','Ceilings','1f00f9b212d6434de30da9c3f73405ba0ff7a7822848e2aaa50fdd33279f6dc5',48906,'image/webp',405,571,'ELN source inventory'),
('eln2027BookDE','cover','Hey, Good Morning, How Are You?','4cb16126570376cce742f89b5fdabc32150067af37702442303403d3f2bc4a48',54588,'image/webp',304,487,'ELN source inventory'),
('eln2027Slot02','cover','Jacaranda','d26710ef82669b30408a2d83f98d02459f79b13f16ceb1ca6c33f84e2009a8fd',124590,'image/webp',840,1241,'ELN source inventory'),
('eln2027Slot04','cover','Herscht 07769','bb7d6f1326600bc88a9284d78da7fb0484639f89aaffa004c78d060830b1edb3',396536,'image/webp',1376,2048,'ELN source inventory'),
('eln2027Slot05','cover','The Letter Carrier','9ce600830a01355ea6ddaa18c130a8fe1258626e5f9311272fb7ca85363ee1bd',245248,'image/webp',654,1011,'ELN source inventory'),
('eln2027Slot06','cover','Land','5c712f1a5fabab75f18dc4aeff77e2553c35c5cf7cec4a94111224bf127d48de',42176,'image/webp',293,439,'ELN source inventory'),
('eln2027Slot07','cover','Listen','67e42952690b6b37b0fa1d475730356d1e2c04a7b64c06d795e9dee68eff307b',356060,'image/webp',978,1500,'ELN source inventory'),
('eln2027Slot08','cover','The Family','c3a6e6aab1addb3dbead539253b8afd7e1ad10f76505983e94a40a0f67527be8',94428,'image/webp',750,1163,'ELN source inventory'),
('eln2027Slot09','cover','Felix Austria','092fc11774dd641d288942d425c8f3f2308877eeb6e4848d2e62b7c167d18dd6',78648,'image/webp',592,901,'ELN source inventory');
CREATE TABLE _elnAttach(owner TEXT PRIMARY KEY,iid TEXT,rev TEXT,asset TEXT,storageKey TEXT,actor TEXT,token TEXT);
INSERT INTO _elnAttach SELECT r.owner,lower(hex(randomblob(6))),lower(hex(randomblob(16))),lower(hex(randomblob(16))),
 'h/cgczhk/eln/local/'||r.digest,c.actorId,'eln-receipts-v1-'||r.owner
 FROM _elnReceipt r JOIN revisionChangeSet c ON c.id='eln-catalogue-v2'
 WHERE NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-receipts-v1-'||r.owner)
 AND NOT EXISTS(SELECT 1 FROM imageAssetVersion av WHERE av.storageNamespace='production' AND av.storageKey='h/cgczhk/eln/local/'||r.digest)
 AND ((r.kind='cover' AND EXISTS(SELECT 1 FROM feature f JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId
 JOIN featureRevision v ON v.id=f.currentRevisionId AND v.featureId=f.id
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 WHERE f.id=r.owner AND f.projectId='vGBvWfSZNELM' AND f.isPublished AND NOT f.isArchived AND NOT f.isDraft AND NOT f.isPendingReview
 AND l.isPublished AND NOT l.isArchived AND json_array_length(v.content,'$.gallery.order')=0
 AND coalesce((SELECT value FROM featureProperty WHERE featureId=f.id AND propertyId='eln_bookTitle'),i.title)=r.identity
 AND NOT EXISTS(SELECT 1 FROM featureImage WHERE featureId=f.id)))
 OR (r.kind='person' AND EXISTS(SELECT 1 FROM person p JOIN personAppearance a ON a.personId=p.id AND a.projectId=p.projectId
 JOIN feature f ON f.id=a.featureId AND f.projectId=a.projectId JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId
 WHERE p.id=r.owner AND p.projectId='vGBvWfSZNELM' AND json_extract(p.profile,'$.name.en')=r.identity
 AND json_extract(p.profile,'$.portrait')='' AND json_extract(p.profile,'$.published') AND json_extract(a.overrides,'$.published')
 AND f.isPublished AND NOT f.isArchived AND NOT f.isDraft AND l.isPublished AND NOT l.isArchived)));
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','Restore verified ELN asset association',datetime('now') FROM _elnAttach;
INSERT INTO image(id,contributorId,cdn,env,publicId,contentHash,version,presentationMode)
 SELECT iid,actor,'cloudflareR2','production',storageKey,digest,1,'contain' FROM _elnAttach JOIN _elnReceipt USING(owner);
INSERT INTO imageAssetVersion(id,imageId,storageNamespace,storageKey,contentHash,mediaType,byteSize,changeSetId)
 SELECT asset,iid,'production',storageKey,digest,mime,size,token FROM _elnAttach JOIN _elnReceipt USING(owner);
INSERT INTO imageRevision(id,imageId,previousRevisionId,assetVersionId,changeSetId,metadata)
 SELECT rev,iid,NULL,asset,token,json_object('version',1,'presentationMode','contain','originalWidth',width,'originalHeight',height,
 'originalFilename',kind||'.'||substr(mime,7),'originalExtension',substr(mime,7),'contentHash',digest) FROM _elnAttach JOIN _elnReceipt USING(owner);
INSERT INTO personImage SELECT 'vGBvWfSZNELM',owner,rev,source FROM _elnAttach JOIN _elnReceipt USING(owner) WHERE kind='person';
INSERT INTO personImagePublication SELECT 'vGBvWfSZNELM',owner,rev,token FROM _elnAttach JOIN _elnReceipt USING(owner) WHERE kind='person';
UPDATE person SET version=version+1,profile=json_set(profile,'$.portrait',rev),actorId=actor FROM _elnAttach WHERE id=owner AND projectId='vGBvWfSZNELM';
INSERT INTO featureRevisionWriteScope SELECT owner,token FROM _elnAttach JOIN _elnReceipt USING(owner) WHERE kind='cover';
INSERT INTO featureImage(featureId,imageId,intent,isPublished,publishedAt,publisherId,localIsPublished)
 SELECT owner,iid,'canonical',1,datetime('now'),actor,1 FROM _elnAttach JOIN _elnReceipt USING(owner) WHERE kind='cover';
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token,f.id,v.id,token,json_set(v.content,'$.gallery.order',json_array(iid),'$.gallery.entries',
 json_object(iid,json_object('imageRevisionId',rev,'intent','canonical','isPublished',json('true'),'caption',json('{}'),'alt',json('{}')))),v.recordState,f.revisionVersion+1
 FROM _elnAttach JOIN feature f ON f.id=owner JOIN featureRevision v ON v.id=f.currentRevisionId AND v.featureId=f.id;
UPDATE feature SET currentRevisionId=token,revisionVersion=revisionVersion+1 FROM _elnAttach WHERE id=owner AND projectId='vGBvWfSZNELM';
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnAttach);
DROP TABLE _elnAttach;
DROP TABLE _elnReceipt;
