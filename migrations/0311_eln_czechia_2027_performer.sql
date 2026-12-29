-- Refs #195. One confirmed appearance covers the nine readings of Ceilings.
-- An existing performer, unpublished stop, conflicting identity or incomplete schedule is left alone.
CREATE TABLE _czPerformer(project TEXT,edition TEXT,fid TEXT,pid TEXT,actor TEXT,name TEXT,bio TEXT);
INSERT INTO _czPerformer
SELECT f.projectId,'eln-2027',f.id,'eln-reader-eln2027BookCZ',c.actorId,'Tsoi Wan-wa, Shirlee',
'Tsoi Wan-wa, Shirlee has embarked on a career in theatre after graduation from the School of Journalism and Communication at the Chinese University of Hong Kong. She has received the Award for Young Artist (Drama) in the Hong Kong Arts Development Awards (2013). She was also nominated for Best Actress in the 2010 Hong Kong Theatre Libre with Oleanna (2009), and for the Best Actress (Comedy/Farce) in the Hong Kong Drama Awards 2014 with The Golden Dragon (2013).

She is a versatile performer working with artists from different art field such theatre, dance, music and visual arts. Shirlee is also a dubbing artist, event emcee, accredited mediator, and former TV host of Hong Kong Jockey Club.'
FROM feature f JOIN revisionChangeSet c ON c.id='eln-2027-books-v1'
JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle' AND b.value='Ceilings'
WHERE f.id='eln2027BookCZ' AND f.projectId='vGBvWfSZNELM' AND f.layerId='zJJawV9ay56p'
 AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived
 AND (SELECT count(DISTINCT e.id) FROM eventFeature x JOIN event e ON e.id=x.eventId
      WHERE x.featureId=f.id AND e.projectId=f.projectId AND e.parentId='eln-2027' AND e.status='published')=9
 AND NOT EXISTS(SELECT 1 FROM personAppearance WHERE edition='eln-2027' AND featureId=f.id AND role IN ('reader','performer'))
 AND NOT EXISTS(SELECT 1 FROM person WHERE projectId=f.projectId AND id<>'eln-reader-eln2027BookCZ'
      AND lower(trim(json_extract(profile,'$.name.en')))='tsoi wan-wa, shirlee');

INSERT INTO person(id,projectId,version,profile,actorId)
SELECT pid,project,1,json_object('name',json_object('en',name),'bio',json_object('en',bio),
 'portrait','','socials',json('{}'),'published',json('true')),actor
FROM _czPerformer WHERE NOT EXISTS(SELECT 1 FROM person WHERE id=pid);

INSERT INTO personAppearance(projectId,edition,featureId,role,personId,version,overrides,actorId)
SELECT project,edition,fid,'performer',pid,1,json_object('socials',json('{}'),'published',json('true')),actor
FROM _czPerformer JOIN person p ON p.id=pid AND p.projectId=project
WHERE json_extract(p.profile,'$.name.en')=name AND json_extract(p.profile,'$.bio.en')=bio
 AND json_extract(p.profile,'$.published')=1;
DROP TABLE _czPerformer;
