-- Refs #195. Organiser-confirmed identity. The original "Mok Ka Yan" credit and biography
-- remain in the pre-0301 accepted Feature revision. Instagram carries no image rights.
INSERT INTO person(id,projectId,version,profile,actorId)
SELECT 'eln-reader-elnBook00011',a.projectId,1,
 json_object('name',json('{"en":"Mocha","zh-hant":"莫家欣","zh-hans":"莫家欣"}'),
 'bio',json_object('en',json_extract(prior.content,'$.properties.K0ceBm5NQFlF.translations.en.value')),
 'portrait','','socials',json('{"instagram":"https://www.instagram.com/moka_mocha/"}'),'published',json('true')),a.actorId
FROM personAppearance a JOIN featureRevision r ON r.featureId=a.featureId AND r.changeSetId='eln-catalogue-v2'
JOIN featureRevision prior ON r.previousRevisionId=prior.id AND prior.featureId=r.featureId
WHERE a.projectId='vGBvWfSZNELM' AND a.featureId='elnBook00011' AND a.edition='layer-vli8hfmD-XEZ'
AND a.role='performer' AND a.personId IS NULL AND json_extract(a.overrides,'$.name.en')='Mok Ka Yan'
AND json_extract(prior.content,'$.properties.Wvsnoy64ilyJ.selection.value')='Mok Ka Yan'
AND json_extract(prior.content,'$.properties.K0ceBm5NQFlF.translations.en.value') LIKE 'Mocha%莫家欣%'
AND NOT EXISTS(SELECT 1 FROM person WHERE id='eln-reader-elnBook00011');

UPDATE personAppearance SET version=version+1,personId='eln-reader-elnBook00011',
 overrides=json_remove(overrides,'$.name','$.bio')
WHERE projectId='vGBvWfSZNELM' AND featureId='elnBook00011' AND edition='layer-vli8hfmD-XEZ'
AND role='performer' AND personId IS NULL AND json_extract(overrides,'$.name.en')='Mok Ka Yan'
AND EXISTS(SELECT 1 FROM person WHERE projectId='vGBvWfSZNELM' AND id='eln-reader-elnBook00011'
 AND json_extract(profile,'$.name.en')='Mocha' AND json_extract(profile,'$.name.zh-hant')='莫家欣');
