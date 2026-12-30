-- Separate explicit honorifics from localized names across projects. Preserve
-- existing translations, deliberate hides, conflicting titles and immutable history.
CREATE TABLE _names0331 (
  kind TEXT, ref INTEGER, pos INTEGER, body TEXT NOT NULL,
  PRIMARY KEY(kind,ref,pos)
);
INSERT INTO _names0331 SELECT 'profile',rowid,0,profile FROM person;
INSERT INTO _names0331 SELECT 'appearance',rowid,0,overrides FROM personAppearance;
INSERT INTO _names0331
SELECT 'lineup',l.rowid,m.key,json_extract(m.value,'$.overrides')
FROM peopleLineup l JOIN currentLineup c USING(projectId,edition,featureId,eventId,role,version)
JOIN json_each(l.members) m
WHERE json_type(m.value,'$.overrides.name')='object';

-- Match only whole English prefixes and explicit Chinese suffixes. Never infer
-- a profession, translate a title or split initials and name particles.
CREATE TABLE _titles0331 AS
WITH prefixes(token,title) AS (VALUES
  ('Mr','Mr'),('Mrs','Mrs'),('Ms','Ms'),('Miss','Miss'),('Madam','Madam'),
  ('Dr','Dr'),('Prof','Prof'),('Professor','Prof'),('Associate Prof','Associate Prof'),
  ('Assistant Prof','Assistant Prof'),('Rev','Rev'),('Fr','Fr'),('The Hon','The Hon'),
  ('Ambassador','Ambassador'),('Consul General','Consul General')
), suffixes(token) AS (VALUES
  ('先生'),('女士'),('太太'),('小姐'),('博士'),('教授'),('副教授'),('助理教授'),('醫生'),('医生')
), labels AS (
  SELECT n.rowid id,j.key tag,trim(j.value) label
  FROM _names0331 n JOIN json_each(n.body,'$.name') j
  WHERE j.type='text' AND coalesce(json_type(n.body,'$.title'),'object')='object'
), candidates AS (
  SELECT id,tag,title,trim(substr(label,length(token)+1)) name FROM labels
  JOIN prefixes ON lower(substr(label,1,length(token)+1))=lower(token||' ')
  WHERE tag='en'
  UNION ALL
  SELECT id,tag,title,trim(substr(label,length(token)+2)) FROM labels
  JOIN prefixes ON lower(substr(label,1,length(token)+2))=lower(token||'. ')
  WHERE tag='en'
  UNION ALL
  SELECT id,tag,token,trim(substr(label,1,length(label)-length(token))) FROM labels
  JOIN suffixes ON substr(label,-length(token))=token
  WHERE tag IN ('zh-hant','zh-hans')
  UNION ALL
  -- The confirmed Eva Wong merge retained the biography but lost her explicit Ms.
  SELECT n.rowid,'en','Ms','Eva Wong Yi' FROM _names0331 n
  JOIN person p ON n.kind='profile' AND p.rowid=n.ref
  JOIN personMerge m ON m.personId=p.id
  WHERE m.previousId='eln-reader-eln2025Book011' AND p.id='eln-reader-elnBook00003'
    AND json_extract(p.profile,'$.name.en')='Eva Wong Yi'
    AND json_type(p.profile,'$.title.en') IS NULL
    AND EXISTS(SELECT 1 FROM personHistory h WHERE h.personId=m.previousId
      AND h.role='profile' AND json_extract(h.content,'$.name.en')='Ms. Eva Wong')
), ranked AS (
  SELECT *,row_number() OVER (PARTITION BY id,tag ORDER BY length(title) DESC) priority
  FROM candidates
)
SELECT id,json_group_object(tag,name) names,json_group_object(tag,title) titles
FROM ranked JOIN _names0331 n ON n.rowid=id
WHERE priority=1 AND length(name)>0 AND (
  json_type(body,'$.title.'||tag) IS NULL OR json_extract(body,'$.title.'||tag)=title)
GROUP BY id;

UPDATE _names0331 SET body=json_patch(body,json_object('name',json(t.names),'title',json(t.titles)))
FROM _titles0331 t WHERE _names0331.rowid=t.id;
UPDATE person SET profile=n.body,version=version+1,actorId='migration:0331'
FROM _names0331 n WHERE n.kind='profile' AND person.rowid=n.ref AND profile<>n.body;
UPDATE personAppearance SET overrides=n.body,version=version+1,actorId='migration:0331'
FROM _names0331 n WHERE n.kind='appearance' AND personAppearance.rowid=n.ref AND overrides<>n.body;

-- Append one new version for each affected lineup, preserving order and other members.
INSERT INTO peopleLineup(projectId,edition,featureId,eventId,role,version,members,actorId)
SELECT l.projectId,l.edition,l.featureId,l.eventId,l.role,l.version+1,
  (SELECT json_group_array(json(CASE WHEN n.body IS NULL THEN m.value
    ELSE json_set(m.value,'$.overrides',json(n.body)) END))
   FROM json_each(l.members) m LEFT JOIN _names0331 n
   ON n.kind='lineup' AND n.ref=l.rowid AND n.pos=m.key),'migration:0331'
FROM peopleLineup l WHERE EXISTS (
  SELECT 1 FROM _names0331 n JOIN _titles0331 t ON t.id=n.rowid
  WHERE n.kind='lineup' AND n.ref=l.rowid);
DROP TABLE _titles0331;
DROP TABLE _names0331;
