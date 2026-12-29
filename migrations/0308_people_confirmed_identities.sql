-- Refs #195. Only these two Rachel Smith records were confirmed as one person.
-- Keep the fuller 2026 profile and preserve the shorter 2025 text on that appearance.
CREATE TABLE IF NOT EXISTS personMerge (
 previousId TEXT PRIMARY KEY, personId TEXT NOT NULL REFERENCES person(id),
 CHECK(previousId<>personId)
);
INSERT OR IGNORE INTO personMerge
SELECT old.id,kept.id FROM person old JOIN person kept ON kept.projectId=old.projectId
WHERE old.projectId='vGBvWfSZNELM' AND old.id='eln-reader-eln2025Book009' AND kept.id='eln-reader-elnBook00001'
 AND json_extract(old.profile,'$.name.en')='Rachel Smith' AND json_extract(kept.profile,'$.name.en')='Rachel Smith'
 AND old.version=1 AND kept.version=1
 AND json_remove(old.profile,'$.bio')=json_remove(kept.profile,'$.bio')
 AND (SELECT count(*) FROM personAppearance WHERE personId=old.id)=1
 AND EXISTS(SELECT 1 FROM personAppearance WHERE personId=old.id AND featureId='eln2025Book009' AND role='performer')
 AND EXISTS(SELECT 1 FROM personAppearance WHERE personId=kept.id AND featureId='elnBook00001' AND role='performer');
UPDATE personAppearance SET version=personAppearance.version+1, personId=m.personId,
 overrides=json_insert(overrides,'$.bio',json_extract(old.profile,'$.bio'))
FROM personMerge m JOIN person old ON old.id=m.previousId
WHERE personAppearance.personId=old.id AND old.id='eln-reader-eln2025Book009'
 AND m.personId='eln-reader-elnBook00001' AND personAppearance.featureId='eln2025Book009'
 AND personAppearance.projectId='vGBvWfSZNELM' AND personAppearance.role='performer';
-- Neither source currently has an image. Preserve any matching media grants when replayed.
INSERT OR IGNORE INTO personImage(projectId,personId,imageRevisionId,source)
 SELECT projectId,m.personId,imageRevisionId,source FROM personImage i JOIN personMerge m ON m.previousId=i.personId
 WHERE m.previousId='eln-reader-eln2025Book009' AND m.personId='eln-reader-elnBook00001';
INSERT OR IGNORE INTO personImagePublication(projectId,personId,imageRevisionId,changeSetId)
 SELECT projectId,m.personId,imageRevisionId,changeSetId FROM personImagePublication i JOIN personMerge m ON m.previousId=i.personId
 WHERE m.previousId='eln-reader-eln2025Book009' AND m.personId='eln-reader-elnBook00001';
DELETE FROM personImagePublication WHERE personId='eln-reader-eln2025Book009' AND EXISTS(
 SELECT 1 FROM personMerge m WHERE m.previousId=personImagePublication.personId AND m.personId='eln-reader-elnBook00001');
DELETE FROM personImage WHERE personId='eln-reader-eln2025Book009' AND EXISTS(
 SELECT 1 FROM personMerge m WHERE m.previousId=personImage.personId AND m.personId='eln-reader-elnBook00001');
DELETE FROM person WHERE id='eln-reader-eln2025Book009' AND projectId='vGBvWfSZNELM' AND EXISTS(
 SELECT 1 FROM personMerge m WHERE m.previousId=person.id AND m.personId='eln-reader-elnBook00001');
-- Keep immutable history under its original IDs. Reject stale imports using the retired ID.
CREATE TRIGGER IF NOT EXISTS person_retired_id BEFORE INSERT ON person
 WHEN EXISTS(SELECT 1 FROM personMerge WHERE previousId=NEW.id)
 BEGIN SELECT raise(ABORT,'Retired Person identity'); END;

-- One existing identity already covers the three readings. Pin inherited source spellings
-- before changing the canonical English name. Explicit appearance names remain intact.
UPDATE personAppearance SET version=version+1,overrides=json_set(overrides,'$.name.en','Lilli Chung')
WHERE projectId='vGBvWfSZNELM' AND personId='eln-reader-eln2027Slot05' AND role='performer'
 AND featureId IN ('eln2025Book004','elnBook00008','eln2027Slot05') AND json_type(overrides,'$.name') IS NULL
 AND EXISTS(SELECT 1 FROM person p WHERE p.id=personAppearance.personId AND json_extract(p.profile,'$.name.en')='Lilli Chung');
UPDATE person SET version=version+1,profile=json_set(profile,'$.name.en','Lily Cheung')
WHERE projectId='vGBvWfSZNELM' AND id='eln-reader-eln2027Slot05' AND json_extract(profile,'$.name.en')='Lilli Chung';
