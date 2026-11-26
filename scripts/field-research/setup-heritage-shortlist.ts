// CLOUDFLARE
import { getPlatformProxy } from 'wrangler'
// DRIZZLE
import { eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import {
  property,
  propertyI18n,
  projectProperty,
  layerProperty,
  project as projects,
  organisation,
} from '../../src/lib/db/schema/index'
// SERVICES
import { prepareOrganisationRevisionCapture } from '../../src/lib/db/services/organisationRevision'
import { prepareAdminResourceRevisionCapture } from '../../src/lib/db/services/adminResourceRevision'
import { preparePropertyCatalogCapture } from '../../src/lib/db/services/propertyCatalogRevision'
import { executeRevisionBatch } from '../../src/lib/db/services/revisionBatch'
// TYPES
import type { Database } from '../../src/lib/types'

const proxy = await getPlatformProxy<{ DB: D1Database }>({
  configPath: './wrangler.local.toml',
  remoteBindings: false,
})
try {
  const db = drizzle(proxy.env.DB) as Database
  const owners = await db.all<{ org: string; project: string; code: string }>(sql`
    SELECT o.id org,p.id project,p.code FROM organisation o JOIN project p ON p.organisationId=o.id
    WHERE o.code='handsomeco'`)
  if (owners.length !== 1 || owners[0].code !== 'heritagesigns')
    throw new Error('Handsome Co. project scope changed')
  const { org, project } = owners[0]
  const field = 'heritageShort'
  const actor = {
    actorId: 'system:field-assessment-setup',
    origin: 'system' as const,
    reason: 'Configure heritage sign shortlisting',
  }
  const layers = sql`SELECT id FROM layer WHERE projectId=${project} AND organisationId=${org} AND isArchived=0`
  const installed = await db.get(
    sql`SELECT id FROM property WHERE projectId=${project} AND key='shortlisted'`,
  )
  if (installed) {
    if (installed.id !== field)
      throw new Error('A different Shortlisted property already exists')
    console.info('Shortlisted already exists. Retaining the current configuration.')
  } else {
    const organisationCapture = await prepareOrganisationRevisionCapture(
      db,
      sql`SELECT ${org} AS id`,
      actor,
      { touchModifiedAt: true },
    )
    const projectCapture = await prepareAdminResourceRevisionCapture(
      db,
      'project',
      sql`SELECT ${project} AS id`,
      actor,
      { touchModifiedAt: true },
    )
    const layerCapture = await prepareAdminResourceRevisionCapture(
      db,
      'layer',
      layers,
      actor,
      { touchModifiedAt: true },
    )
    const catalogue = await preparePropertyCatalogCapture(
      db,
      { scope: 'project', id: project },
      actor,
    )
    // Capture every changed resource in one transaction, preserving unrelated settings, grants and ranks.
    const result = await executeRevisionBatch(
      db,
      sql`EXISTS(SELECT 1 FROM project p JOIN organisation o ON o.id=p.organisationId
      WHERE p.id=${project} AND p.code='heritagesigns' AND p.isArchived=0 AND o.id=${org} AND o.code='handsomeco' AND o.isArchived=0
      AND (SELECT count(*) FROM project WHERE organisationId=o.id)=1 AND json_extract(p.capabilities,'$.assessmentPropertyId') IS NULL)
      AND NOT EXISTS(SELECT 1 FROM projectRole WHERE projectId=${project} AND json_type(capabilities,'$.assessFieldSessions')='true')`,
      [
        ...organisationCapture.before,
        ...projectCapture.before,
        ...layerCapture.before,
        ...catalogue.before,
        db.insert(property).values({
          id: field,
          scope: 'project',
          projectId: project,
          key: 'shortlisted',
          type: 'classifier',
          dataType: 'boolean',
          component: 'ToggleField',
          audience: 'internal',
          isTranslatable: false,
          isUserContributable: false,
          isDefaultEnabled: true,
        }),
        ...[
          ['en', 'Shortlisted'],
          ['zh-hant', '入圍'],
          ['zh-hans', '入围'],
        ].map(([locale, label]) =>
          db.insert(propertyI18n).values({
            propertyId: field,
            locale,
            label,
            labelGen: false,
            placeholder: null,
            placeholderGen: false,
          }),
        ),
        db.insert(projectProperty).values({
          projectId: project,
          propertyId: field,
          isEnabled: true,
          isDefaultEnabled: true,
          rank: sql`(SELECT coalesce(max(rank),-1)+1 FROM projectProperty WHERE projectId=${project})`,
        }),
        db.insert(layerProperty).select(sql`SELECT id,${field},1,0 FROM (${layers})`),
        db
          .update(organisation)
          .set({
            capabilities: sql`json_insert(capabilities,'$.assessFieldSessions',json('{"i18n":{"en":"Assess field sessions","zhHans":"评估实地调查","zhHant":"評估實地調查"}}'))`,
          })
          .where(eq(organisation.id, org)),
        db
          .update(projects)
          .set({
            capabilities: sql`json_set(capabilities,'$.assessFieldSessions',json('true'),'$.assessmentPropertyId',${field})`,
          })
          .where(eq(projects.id, project)),
        ...catalogue.after,
        ...layerCapture.after,
        ...projectCapture.after,
        ...organisationCapture.after,
      ],
    )
    if (!result) throw new Error('Local project or revision changed during setup')
    console.info(
      'Configured Shortlisted on Handsome Co. / Signs with Heritage Potential.',
    )
  }
} finally {
  await proxy.dispose()
}
