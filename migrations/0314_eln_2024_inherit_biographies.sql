-- Refs #195. Only remove the exact single-locale introductions added by 0313.
-- An absent bio inherits the current Person biography. Null would hide it.
WITH prior(fid,pid,intro) AS (VALUES
('eln2024Spot001', 'eln-reader-eln2027BookDE', 'an actor from Hong Kong with passion for theatre and dance.'),
('eln2024Spot002', 'eln-reader-eln2024Spot002', 'a lecturer at Hong Kong Baptist University.'),
('eln2024Spot003', 'eln-reader-elnBook00001', 'a producer, workshop host, podcast producer and international storyteller.'),
('eln2024Spot004', 'eln-reader-eln2027Slot02', 'a Hong Kong born and raised poet.')
)
UPDATE personAppearance SET version=version+1,overrides=json_remove(overrides,'$.bio')
FROM prior WHERE projectId='vGBvWfSZNELM' AND edition='layer-lvWu_dCwiVZt'
 AND featureId=fid AND personId=pid AND role='performer'
 AND json_extract(overrides,'$.bio')=json_object('en',intro)
 AND EXISTS(SELECT 1 FROM person p WHERE p.id=pid AND p.projectId=personAppearance.projectId
 AND length(trim(json_extract(p.profile,'$.bio.en')))>0);
