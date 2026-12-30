-- Refs #195. The organiser confirmed the ensemble heading, not an individual appearance.
-- Restore the original biography from the pre-catalogue revision without replacing later edits.
WITH source AS (
 SELECT json_extract(prior.content,'$.properties.K0ceBm5NQFlF.translations.en.value') bio
 FROM featureRevision r JOIN featureRevision prior ON prior.id=r.previousRevisionId AND prior.featureId=r.featureId
 WHERE r.featureId='elnBook00007' AND r.changeSetId='eln-catalogue-v2'
 AND json_extract(prior.content,'$.properties.Wvsnoy64ilyJ.selection.value')='Vulgo'
)
UPDATE personAppearance SET version=version+1,
 overrides=json_set(overrides,'$.name.en','VULGO Theatre','$.bio.en',source.bio)
FROM source WHERE projectId='vGBvWfSZNELM' AND edition='layer-vli8hfmD-XEZ'
 AND featureId='elnBook00007' AND role='performer' AND personId IS NULL
 AND json_extract(overrides,'$.name.en')='Vulgo' AND json_extract(overrides,'$.bio')='{}'
 AND source.bio LIKE 'VULGO Theatre Attila Gönczy%' AND source.bio LIKE '%Aurelian Academy%2023%';
