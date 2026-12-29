-- Extend the inline constraint without rebuilding property or cascading its children.
-- Recreate dependent schema objects verbatim. The event projection is independent.
-- Run in one migration transaction, once. ELN value conversion is separately repeatable.
CREATE TABLE _listTypes(id TEXT PRIMARY KEY,kind TEXT NOT NULL);
INSERT INTO _listTypes SELECT id,dataType FROM property;
DROP VIEW featureLegacyComputedName;
DROP TRIGGER feature_name_property_update;
DROP TRIGGER feature_property_multi_select_insert;
DROP TRIGGER feature_property_multi_select_update;
DROP TRIGGER property_multi_select_contract;
DROP TRIGGER eventProperty_validate;
CREATE VIEW featureLegacyComputedName AS SELECT featureId,locale,title FROM featureI18n;
ALTER TABLE property DROP COLUMN dataType;
ALTER TABLE property ADD COLUMN dataType TEXT NOT NULL DEFAULT 'text'
 CHECK(dataType IN ('text','number','boolean','date','link','dateRange','timeRange','list'));
INSERT INTO propertyCatalogRevisionWrite
 SELECT scope,resourceId,'schema-list-v1' FROM propertyCatalogRevisionHead;
UPDATE property SET dataType=(SELECT kind FROM _listTypes WHERE id=property.id)
 WHERE id IN (SELECT id FROM _listTypes WHERE kind!='text');
DELETE FROM propertyCatalogRevisionWrite WHERE token='schema-list-v1';
DROP TABLE _listTypes;
DROP VIEW featureLegacyComputedName;
CREATE VIEW featureLegacyComputedName AS
SELECT i.featureId,i.locale,
  CASE WHEN f.nameTemplate IS NULL THEN COALESCE(i.baseName,i.title,'')
    WHEN i.nameOverride IS NOT NULL THEN i.nameOverride
    ELSE (WITH RECURSIVE
      parts AS (
        SELECT CAST(c.key AS INTEGER) n,
          CASE WHEN json_extract(c.value,'$.test')='hasValue' THEN CASE
            WHEN p.dataType='text' AND p.component IN ('InputField','TextField','PhoneField')
              AND length(trim((CASE WHEN p.component='PhoneField' THEN (CASE WHEN substr(ltrim((CASE WHEN json_valid(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'')) THEN CASE WHEN json_type(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''))='array' THEN COALESCE(CAST(json_extract(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''),'$[0]') AS TEXT),'') ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END)),1,4)='+852' THEN ltrim(substr(ltrim((CASE WHEN json_valid(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'')) THEN CASE WHEN json_type(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''))='array' THEN COALESCE(CAST(json_extract(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''),'$[0]') AS TEXT),'') ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END)),5)) ELSE (CASE WHEN json_valid(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'')) THEN CASE WHEN json_type(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''))='array' THEN COALESCE(CAST(json_extract(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''),'$[0]') AS TEXT),'') ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END) END) ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END),char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279)))>0
            THEN (CASE WHEN p.component='PhoneField' THEN (CASE WHEN substr(ltrim((CASE WHEN json_valid(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'')) THEN CASE WHEN json_type(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''))='array' THEN COALESCE(CAST(json_extract(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''),'$[0]') AS TEXT),'') ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END)),1,4)='+852' THEN ltrim(substr(ltrim((CASE WHEN json_valid(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'')) THEN CASE WHEN json_type(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''))='array' THEN COALESCE(CAST(json_extract(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''),'$[0]') AS TEXT),'') ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END)),5)) ELSE (CASE WHEN json_valid(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'')) THEN CASE WHEN json_type(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''))='array' THEN COALESCE(CAST(json_extract(COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,''),'$[0]') AS TEXT),'') ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END) END) ELSE COALESCE((SELECT t.value FROM featurePropertyI18n t WHERE t.featureId=f.id AND t.propertyId=p.id AND lower(replace(t.locale,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),v.value,'') END)
            ELSE trim(COALESCE(json_extract(l.value,'$.false'),''),char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279)) END
          ELSE trim(COALESCE(json_extract(l.value,CASE
            WHEN (p.dataType='boolean' OR p.component='ToggleField') AND v.value IN ('true','1') THEN '$.true'
            WHEN (p.dataType='boolean' OR p.component='ToggleField') AND v.value IN ('false','0') THEN '$.false'
            ELSE '$.null' END),''),char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279)) END part,
          json_extract(l.value,'$.placement') placement,
          COALESCE(json_extract(l.value,'$.separator'),'') separator
        FROM json_each(json_extract(f.nameTemplate,'$.rule.conditions')) c
        LEFT JOIN json_each(json_extract(c.value,'$.locales')) l
          ON l.key=(SELECT key FROM json_each(json_extract(c.value,'$.locales'))
            WHERE lower(replace(key,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1)
        LEFT JOIN property p ON p.id=json_extract(c.value,'$.propertyId')
        LEFT JOIN featureProperty v ON v.featureId=f.id AND v.propertyId=p.id
      ),
      fold(n,name,resolved) AS (
        SELECT 0,CASE json_extract(f.nameTemplate,'$.rule.base') WHEN 'location' THEN
          COALESCE((SELECT value FROM json_each((SELECT names FROM featureAcceptedNamingLocation WHERE featureId=f.id))
            WHERE lower(replace(key,'-',''))=lower(replace(i.locale,'-','')) LIMIT 1),'')
          ELSE COALESCE(i.baseName,i.title,'') END,1
        UNION ALL
        SELECT fold.n+1,CASE WHEN name='' OR resolved=0 THEN '' WHEN part='' THEN name
          WHEN placement='prefix' THEN part||separator||name ELSE name||separator||part END,
          CASE WHEN name='' THEN 0 ELSE resolved END
        FROM fold JOIN parts ON parts.n=fold.n
      ) SELECT name FROM fold ORDER BY n DESC LIMIT 1)
  END title
FROM featureI18n i JOIN feature f ON f.id=i.featureId;
CREATE TRIGGER feature_name_property_update AFTER UPDATE OF dataType,component ON property BEGIN
  UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n
    WHERE n.featureId=featureI18n.featureId AND n.locale=featureI18n.locale)
    WHERE featureId IN (SELECT featureId FROM featureProperty WHERE propertyId=NEW.id);
END;
CREATE TRIGGER feature_property_multi_select_insert BEFORE INSERT ON featureProperty
WHEN NEW.valueJson IS NOT NULL AND EXISTS(SELECT 1 FROM property WHERE id=NEW.propertyId AND component='SelectField')
BEGIN
  SELECT CASE WHEN NOT json_valid(NEW.valueJson) THEN RAISE(ABORT,'Invalid classifier JSON') END;
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM property WHERE id=NEW.propertyId AND type='classifier' AND component='SelectField' AND cardinality='many' AND dataType='text')
    OR NEW.propertyValueId IS NOT NULL OR NEW.value IS NOT NULL
    OR json_extract(NEW.valueJson,'$.version') IS NOT 1
    OR json_type(NEW.valueJson,'$.propertyValueIds') IS NOT 'array'
    OR json_array_length(NEW.valueJson,'$.propertyValueIds') NOT BETWEEN 1 AND 100
    OR (SELECT count(*) FROM json_each(NEW.valueJson))<>2
    OR EXISTS(SELECT 1 FROM json_each(NEW.valueJson,'$.propertyValueIds') choice WHERE choice.type<>'text' OR NOT EXISTS(SELECT 1 FROM propertyValue WHERE id=choice.value AND propertyId=NEW.propertyId))
    OR (SELECT count(*) FROM json_each(NEW.valueJson,'$.propertyValueIds'))<>(SELECT count(DISTINCT value) FROM json_each(NEW.valueJson,'$.propertyValueIds'))
    THEN RAISE(ABORT,'Invalid multi-select classifier choices') END;
END;
CREATE TRIGGER feature_property_multi_select_update BEFORE UPDATE ON featureProperty
WHEN NEW.valueJson IS NOT NULL AND EXISTS(SELECT 1 FROM property WHERE id=NEW.propertyId AND component='SelectField')
BEGIN
  SELECT CASE WHEN NOT json_valid(NEW.valueJson) THEN RAISE(ABORT,'Invalid classifier JSON') END;
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM property WHERE id=NEW.propertyId AND type='classifier' AND component='SelectField' AND cardinality='many' AND dataType='text')
    OR NEW.propertyValueId IS NOT NULL OR NEW.value IS NOT NULL
    OR json_extract(NEW.valueJson,'$.version') IS NOT 1
    OR json_type(NEW.valueJson,'$.propertyValueIds') IS NOT 'array'
    OR json_array_length(NEW.valueJson,'$.propertyValueIds') NOT BETWEEN 1 AND 100
    OR (SELECT count(*) FROM json_each(NEW.valueJson))<>2
    OR EXISTS(SELECT 1 FROM json_each(NEW.valueJson,'$.propertyValueIds') choice WHERE choice.type<>'text' OR NOT EXISTS(SELECT 1 FROM propertyValue WHERE id=choice.value AND propertyId=NEW.propertyId))
    OR (SELECT count(*) FROM json_each(NEW.valueJson,'$.propertyValueIds'))<>(SELECT count(DISTINCT value) FROM json_each(NEW.valueJson,'$.propertyValueIds'))
    THEN RAISE(ABORT,'Invalid multi-select classifier choices') END;
END;
CREATE TRIGGER property_multi_select_contract BEFORE UPDATE OF type,component,cardinality,dataType ON property
WHEN EXISTS(SELECT 1 FROM featureProperty WHERE propertyId=OLD.id AND valueJson IS NOT NULL)
 AND OLD.component='SelectField'
 AND (NEW.type<>'classifier' OR NEW.component<>'SelectField' OR NEW.cardinality<>'many' OR NEW.dataType<>'text')
BEGIN SELECT RAISE(ABORT,'Multi-select values must be migrated before changing the contract'); END;
CREATE TRIGGER eventProperty_validate BEFORE INSERT ON eventProperty BEGIN
 SELECT RAISE(ABORT,'Property outside project or invalid value') WHERE NOT EXISTS(
 SELECT 1 FROM property p JOIN event e ON e.projectId=p.projectId
 WHERE p.id=NEW.propertyId AND e.id=NEW.eventId AND p.dataType=NEW.dataType
 AND (p.dataType!='number' OR ((p.min IS NULL OR json_extract(NEW.value,'$')>=p.min)
 AND (p.max IS NULL OR json_extract(NEW.value,'$')<=p.max))));
END;
