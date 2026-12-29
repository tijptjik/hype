INSERT INTO layer(id,organisationId,projectId,isPublished,memberType,displayMode) VALUES('hypeArts0001','hypeOrg00001','hypeIndex001',1,'event','time');
INSERT INTO layerI18n(layerId,locale,name,nameShort) VALUES('hypeArts0001','en','Arts and Culture','Arts');
-- Inheritance is evaluated at read time. A withdrawn override never falls back to its parent.
CREATE VIEW eventPlacement AS
 SELECT eventId,locationId,0 inherited FROM eventLocation
 UNION ALL SELECT e.id,p.locationId,1 FROM event e JOIN eventLocation p ON p.eventId=e.parentId
 WHERE NOT EXISTS(SELECT 1 FROM eventLocation own WHERE own.eventId=e.id);
