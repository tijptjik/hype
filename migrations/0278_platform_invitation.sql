-- A pending assignment has no login identity. Only a delivered, live invitation can grant access.
CREATE TABLE platformInvitation (
  id TEXT PRIMARY KEY NOT NULL,
  tokenHash TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  inviterId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  inviterName TEXT NOT NULL,
  targetName TEXT NOT NULL,
  scope TEXT NOT NULL,
  projectId TEXT REFERENCES project(id) ON DELETE CASCADE,
  organisationId TEXT REFERENCES organisation(id) ON DELETE CASCADE,
  hubId TEXT REFERENCES hub(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  capabilities TEXT NOT NULL DEFAULT '{}' CHECK(json_type(capabilities)='object'),
  expiresAt INTEGER NOT NULL,
  messageId TEXT,
  claimedBy TEXT REFERENCES user(id) ON DELETE CASCADE,
  CHECK (
    (scope='platform' AND projectId IS NULL AND organisationId IS NULL AND hubId IS NULL AND role='user') OR
    (scope='project' AND projectId IS NOT NULL AND organisationId IS NULL AND hubId IS NULL AND role IN ('user','member','translator','maintainer','owner')) OR
    (scope='organisation' AND organisationId IS NOT NULL AND projectId IS NULL AND hubId IS NULL AND role IN ('member','owner')) OR
    (scope='hub' AND hubId IS NOT NULL AND projectId IS NULL AND organisationId IS NULL AND role='admin')
  )
);
CREATE UNIQUE INDEX platform_invitation_pending ON platformInvitation(email,scope,coalesce(projectId,organisationId,hubId,'')) WHERE claimedBy IS NULL;

CREATE VIEW claimablePlatformInvitation AS
SELECT i.* FROM platformInvitation i
WHERE i.claimedBy IS NULL AND i.messageId IS NOT NULL AND i.expiresAt > unixepoch()
  AND (i.projectId IS NULL OR EXISTS (SELECT 1 FROM project p JOIN organisation o ON o.id=p.organisationId WHERE p.id=i.projectId AND p.isArchived=0 AND o.isArchived=0))
  AND (i.organisationId IS NULL OR EXISTS (SELECT 1 FROM organisation o WHERE o.id=i.organisationId AND o.isArchived=0))
  AND (i.hubId IS NULL OR EXISTS (SELECT 1 FROM hub h WHERE h.id=i.hubId AND h.isArchived=0));

-- Both claim paths update one row. Grant creation, revision invalidation and attribution commit with it.
CREATE TRIGGER platformInvitation_apply AFTER UPDATE OF claimedBy ON platformInvitation
WHEN OLD.claimedBy IS NULL AND NEW.claimedBy IS NOT NULL
BEGIN
  INSERT INTO projectRole(projectId,userId,role,capabilities)
  SELECT p.id,NEW.claimedBy,NEW.role,(
    SELECT json_group_object(c.key,json('true')) FROM json_each(NEW.capabilities) c
    WHERE c.value=1 AND json_extract(p.capabilities,'$.'||c.key)=1
  ) FROM project p WHERE p.id=NEW.projectId
  ON CONFLICT(projectId,userId) DO UPDATE SET
    role=CASE
      WHEN 'owner' IN (excluded.role,projectRole.role) THEN 'owner'
      WHEN 'maintainer' IN (excluded.role,projectRole.role) THEN 'maintainer'
      WHEN 'translator' IN (excluded.role,projectRole.role) THEN 'translator'
      WHEN 'member' IN (excluded.role,projectRole.role) THEN 'member'
      ELSE 'user' END,
    capabilities=json_patch(coalesce(projectRole.capabilities,'{}'),excluded.capabilities);

  -- Project staff also receive the parent membership used by the existing project editor.
  INSERT INTO organisationRole(organisationId,userId,role,grant,viewAnalytics)
  SELECT p.organisationId,r.userId,CASE WHEN r.role='user' THEN 'user' ELSE 'member' END,
    json_object('project:'||p.id,CASE WHEN r.role='user' THEN 'user' ELSE 'member' END),0
  FROM project p JOIN projectRole r ON r.projectId=p.id
  WHERE p.id=NEW.projectId AND r.userId=NEW.claimedBy
  ON CONFLICT(organisationId,userId) DO UPDATE SET grant=json_patch(organisationRole.grant,excluded.grant);

  INSERT INTO organisationRole(organisationId,userId,role,grant,viewAnalytics)
  SELECT NEW.organisationId,NEW.claimedBy,NEW.role,json_object('manual',NEW.role),coalesce(json_extract(NEW.capabilities,'$.viewAnalytics'),0)
  WHERE NEW.organisationId IS NOT NULL
  ON CONFLICT(organisationId,userId) DO UPDATE SET
    grant=CASE WHEN json_extract(organisationRole.grant,'$.manual')='owner' THEN organisationRole.grant
               ELSE json_patch(organisationRole.grant,excluded.grant) END,
    viewAnalytics=max(organisationRole.viewAnalytics,excluded.viewAnalytics);

  INSERT INTO hubRole(hubId,userId,role)
  SELECT NEW.hubId,NEW.claimedBy,NEW.role WHERE NEW.hubId IS NOT NULL
  ON CONFLICT(hubId,userId) DO NOTHING;

  UPDATE project SET modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.projectId;
  UPDATE organisation SET modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.organisationId;
  UPDATE hub SET modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.hubId;
END;
