-- Refs #195. User-provided secondhand attribution, not independently verified.
-- The HKBU professional profile does not establish participation in ELN.
-- Source: scripts/eln/data/2024-czechia-credit.json. Never seed private contact data.
CREATE TABLE _lakeCredit(project TEXT,edition TEXT,fid TEXT,pid TEXT,actor TEXT,details TEXT);
INSERT INTO _lakeCredit
SELECT f.projectId,'layer-'||f.layerId,f.id,'eln-reader-eln2024Spot002',c.actorId,
'{"name":{"en":"Jason Eng Hun Lee"},"title":{"en":"Dr"},"bio":{"en":"Jason Eng Hun Lee is a Senior Lecturer in English and Comparative Literature at Hong Kong Baptist University. A creative writer, scholar, performer and community advocate, his research and practice fields encompass postcolonial and diasporic Asian writing, global Shakespeares, cosmopolitan literature and theory, performance studies, and creative pedagogy. His articles have been published in *Textual Practice*, *The Journal of Postcolonial Writing*, *Wasafiri*, and *Shakespeare*. His current monograph and research project locates the “techno-cultural mobility” of text, performance, film, games and other digital artifacts across Asian Shakespeares. As a creative writer/performer, he has featured internationally in festivals across the UK, Singapore and Hong Kong. His poetry collection *Beds in the East* (London: Eyewear, 2019) was a finalist for the Hong Kong University Prize (2010) and runner-up for the Melita Hume Prize (2012) and he is co-editor of *Where Else: An International Hong Kong Poetry Anthology* (Brmingham: Verve Press, 2023). He serves as literary editor for *Postcolonial Text* and is chief organizer of OutLoud HK 隨言香港, Hong Kong’s longest-running poetry collective."},"portrait":"","socials":{"professionalProfile":"https://scholars.hkbu.edu.hk/en/persons/JASLEE/"},"published":true}'
FROM feature f JOIN revisionChangeSet c ON c.id='eln-catalogue-v2'
JOIN featureI18n i ON i.featureId=f.id AND i.locale='en' AND i.title='The Lake'
JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_isbn' AND b.value='9781913640521'
WHERE f.id='eln2024Spot002' AND f.projectId='vGBvWfSZNELM' AND f.layerId='lvWu_dCwiVZt'
 AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived
 AND NOT EXISTS(SELECT 1 FROM personAppearance WHERE featureId=f.id AND role IN ('reader','performer'))
 AND NOT EXISTS(SELECT 1 FROM person WHERE projectId=f.projectId AND id<>'eln-reader-eln2024Spot002'
 AND (lower(trim(json_extract(profile,'$.name.en')))='jason eng hun lee'
 OR json_extract(profile,'$.socials.professionalProfile')='https://scholars.hkbu.edu.hk/en/persons/JASLEE/'));

INSERT INTO person(id,projectId,version,profile,actorId)
 SELECT pid,project,1,details,actor FROM _lakeCredit WHERE NOT EXISTS(SELECT 1 FROM person WHERE id=pid);
INSERT INTO personAppearance(projectId,edition,featureId,role,personId,version,overrides,actorId)
 SELECT project,edition,fid,'performer',pid,1,json_object('socials',json('{}'),'published',json('true')),actor
 FROM _lakeCredit JOIN person p ON p.id=pid AND p.projectId=project
 WHERE json_extract(p.profile,'$.name.en')='Jason Eng Hun Lee'
 AND json_extract(p.profile,'$.socials.professionalProfile')='https://scholars.hkbu.edu.hk/en/persons/JASLEE/'
 AND json_extract(p.profile,'$.published')=1;
DROP TABLE _lakeCredit;
