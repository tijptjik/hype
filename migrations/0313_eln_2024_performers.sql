-- Refs #195. User-supplied 2024 performer list (scripts/eln/data/2024-performers.json).
-- Supersedes the earlier secondhand attribution for The Lake. No profile defaults change.
CREATE TABLE _eln2024Credits(fid TEXT PRIMARY KEY,title TEXT,author TEXT,country TEXT,pid TEXT,profileName TEXT,credit TEXT,intro TEXT);
INSERT INTO _eln2024Credits VALUES
('eln2024Spot001', 'Kairos', 'Jenny Erpenbeck', 'Germany', 'eln-reader-eln2027BookDE', 'Chung Yik Sau', 'Yik-Sau Chung', 'an actor from Hong Kong with passion for theatre and dance.'),
('eln2024Spot002', 'The Lake', 'Bianca Bellová', 'Czechia', 'eln-reader-eln2024Spot002', 'Jason Eng Hun Lee', 'Jason Lee', 'a lecturer at Hong Kong Baptist University.'),
('eln2024Spot003', 'My Stupid Intentions', 'Bernardo Zannoni', 'Italy', 'eln-reader-elnBook00001', 'Rachel Smith', 'Rachel Smith', 'a producer, workshop host, podcast producer and international storyteller.'),
('eln2024Spot004', 'Dear Dickhead', 'Virginie Despentes', 'France', 'eln-reader-eln2027Slot02', 'Angela Yu', 'Angela Yu', 'a Hong Kong born and raised poet.');
-- Require exact ELN listing, country, title, author and known Person identity before linking.
DELETE FROM _eln2024Credits WHERE NOT EXISTS(
 SELECT 1 FROM feature f JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 JOIN featureProperty fp ON fp.featureId=f.id AND fp.propertyId='j608565AMXfN'
 JOIN propertyValue v ON v.id=fp.propertyValueId AND v.propertyId=fp.propertyId
 JOIN personAppearance a ON a.projectId=f.projectId AND a.featureId=f.id AND a.role='author' AND a.edition='layer-lvWu_dCwiVZt'
 JOIN person writer ON writer.id=a.personId AND writer.projectId=f.projectId
 JOIN person performer ON performer.id=_eln2024Credits.pid AND performer.projectId=f.projectId
 WHERE f.id=_eln2024Credits.fid AND f.projectId='vGBvWfSZNELM' AND f.layerId='lvWu_dCwiVZt'
 AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived
 AND i.title=_eln2024Credits.title AND v.value=_eln2024Credits.country
 AND json_extract(writer.profile,'$.name.en')=_eln2024Credits.author
 AND json_extract(performer.profile,'$.name.en')=_eln2024Credits.profileName
 AND json_extract(performer.profile,'$.published')=1);
-- Only supplement the unedited 0312 appearance. Keep inherited links and publication controls.
UPDATE personAppearance SET version=version+1,
 overrides=json_set(overrides,'$.name',json_object('en',credit),'$.bio',json_object('en',intro))
FROM _eln2024Credits WHERE projectId='vGBvWfSZNELM' AND edition='layer-lvWu_dCwiVZt'
 AND featureId=fid AND fid='eln2024Spot002' AND role='performer' AND personId=pid AND version=1
 AND json_type(overrides,'$.name') IS NULL AND json_type(overrides,'$.bio') IS NULL;
-- Avoid creating a second reading credit when an editor has already assigned a reader.
INSERT INTO personAppearance(projectId,edition,featureId,role,personId,version,overrides,actorId)
SELECT 'vGBvWfSZNELM','layer-lvWu_dCwiVZt',fid,'performer',pid,1,
 json_object('name',json_object('en',credit),'bio',json_object('en',intro),'socials',json('{}'),'published',json('true')),c.actorId
FROM _eln2024Credits JOIN revisionChangeSet c ON c.id='eln-catalogue-v2'
WHERE NOT EXISTS(SELECT 1 FROM personAppearance WHERE featureId=fid AND edition='layer-lvWu_dCwiVZt' AND role IN ('reader','performer'));
DROP TABLE _eln2024Credits;
