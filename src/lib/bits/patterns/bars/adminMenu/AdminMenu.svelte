<script lang="ts">
// SVELTE
import { page } from '$app/state'
import { untrack } from 'svelte'
// API
import { getTasks } from '#lib/api/tasks.remote.js'
import { getFeatureIndexPage } from '#lib/api/featureIndex.remote.js'
// I18N
import * as m from '#lib/paraglide/messages.js'
// BITS COMPONENTS
import AdminMenuNavigation from './AdminMenuNavigation.svelte'
// LIB
import { ADMIN_PATH } from '#lib/index.js'
// AUTH
import { canViewAnalytics } from '#lib/client/services/auth.js'
import { canAccessAdminPanel } from '#lib/api/services/authz/user.js'
import { authorizeTaskListForContext } from '#lib/api/services/authz/task.js'
import { canBrowseUsers } from '#lib/api/services/authz/userDirectory.js'
// NAVIGATION
import { navigateOnAdmin } from '#lib/navigation/index.js'
import { messagingNavigationEnabled } from '#lib/navigation/releases.js'
// ENUMS
import { FirstClassResource } from '#lib/enums.js'
// ICONS
import PeopleIcon from 'virtual:icons/lucide/contact-round'
import UsersIcon from 'virtual:icons/proicons/person-multiple'
import ChartColumnIncreasing from 'virtual:icons/proicons/bar-chart'
import CloudArrowUp from 'virtual:icons/proicons/cloud-arrow-up'
import BuildingLibrary from 'virtual:icons/proicons/bank'
import InboxArrowDown from 'virtual:icons/proicons/mail-open'
import CalendarIcon from 'virtual:icons/proicons/calendar'
import MapPin from 'virtual:icons/proicons/location'
import StoreIcon from '#lib/bits/custom/icon/StoreIcon.svelte'
import ChatIcon from 'virtual:icons/proicons/chat'
import TemplateIcon from '#lib/bits/custom/icon/TemplateIcon.svelte'
import CatalogIcon from 'virtual:icons/proicons/book'
import BookOpenIcon from 'virtual:icons/proicons/book-open'
import FieldResearchIcon from '#lib/bits/custom/icon/FieldResearchIcon.svelte'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
// TYPES
import type { FeatureIndexQuery } from '#lib/features/indexQuery.js'
import type { AdminMenuItem, AdminMenuProps } from './adminMenu.types'

const adminCtx = getAdminCtx()
let { isNarrow }: AdminMenuProps = $props()

const canListTasks = $derived(
  Boolean(
    adminCtx.view.user &&
      authorizeTaskListForContext({
        user: adminCtx.view.user,
        userRoles: adminCtx.view.user.roles ?? [],
        isAdminRequest: true,
        resourceHubId: adminCtx.view.hub?.id,
      }).allowed,
  ),
)
// Navigation needs the server total even when the Tasks index has never been opened.
const taskCountQuery = $derived(
  canListTasks
    ? getTasks({
        resource: adminCtx.view.isSuperAdmin()
          ? adminCtx.view.filters.viewFilters.task.resource
          : undefined,
        conditions: {
          isReviewed: adminCtx.view.filters.viewFilters.task.isReviewed,
          type: adminCtx.view.filters.viewFilters.task.type,
          reviewAction: adminCtx.view.filters.viewFilters.task.reviewAction,
          reviewOutcome:
            adminCtx.view.filters.viewFilters.task.reviewOutcome == null
              ? null
              : adminCtx.view.filters.viewFilters.task.reviewOutcome
                ? 'accepted'
                : 'rejected',
        },
        prisms: adminCtx.view.scope.prisms,
        pagination: { limit: 1, offset: 0 },
        meta: { ...adminCtx.view.resources.queryMeta },
      })
    : null,
)
const taskCount = $derived(taskCountQuery?.current?.totalCount ?? null)
// The Features landing page already fetches and publishes the matching total for its rows.
const onFeatureIndex = $derived(
  page.url.pathname.replace(/\/$/, '') === '/admin/features',
)
const featureCountQuery = $derived(
  !onFeatureIndex && adminCtx.view.user && !adminCtx.view.user.isAnonymous
    ? getFeatureIndexPage({
        conditions: adminCtx.view.isSuperAdmin()
          ? { isArchived: null, isPublished: null }
          : { isArchived: false, isPublished: null },
        prisms: adminCtx.view.scope.prisms,
        sorting: adminCtx.view.filters.sorting.feature as FeatureIndexQuery['sorting'],
        filters: adminCtx.view.filters.viewFilters.feature,
        q: (adminCtx.view.filters.values.feature.text ?? '').trim(),
        pagination: { limit: 50, offset: 0 },
        includeCount: true,
        countOnly: true,
        summaryOnly: true,
        meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
      })
    : null,
)
const featureCount = $derived(
  (onFeatureIndex
    ? adminCtx.featureIndexCount
    : featureCountQuery?.current?.totalCount) ?? null,
)
const canListEvents = $derived(
  Boolean(
    adminCtx.view.user &&
      !adminCtx.view.user.isAnonymous &&
      canAccessAdminPanel({
        superAdmin: adminCtx.view.user.superAdmin,
        userRoles: adminCtx.view.user.roles ?? [],
      }),
  ),
)
const onEventIndex = $derived(page.url.pathname.replace(/\/$/, '') === '/admin/events')
const eventCountQuery = $derived(
  canListEvents && !onEventIndex ? adminCtx.eventCountQuery : null,
)
const eventCount = $derived(
  onEventIndex
    ? adminCtx.eventIndexCount
    : (eventCountQuery?.current?.totalCount ?? null),
)
const countOwner = $derived(
  JSON.stringify([
    adminCtx.view.user?.id,
    adminCtx.view.hub?.id,
    canListTasks,
    canListEvents,
  ]),
)
let retainedCounts = $state<{
  owner: string
  task: number
  feature: number
  event: number
} | null>(null)
// Keep settled totals latched across prism loads, but never across account/authority changes.
$effect(() => {
  const owner = countOwner
  const task = taskCount
  const feature = featureCount
  const event = eventCount
  untrack(() => {
    const previous = retainedCounts?.owner === owner ? retainedCounts : null
    retainedCounts = {
      owner,
      event: event ?? previous?.event ?? 0,
      task: task ?? previous?.task ?? 0,
      feature: feature ?? previous?.feature ?? 0,
    }
  })
})
const previousCounts = $derived(
  retainedCounts?.owner === countOwner ? retainedCounts : null,
)
const notificationCount = $derived(taskCount ?? previousCounts?.task ?? 0)
let previousTaskRows: unknown
// Task reviews refresh the queue rows; refresh the small badge query alongside that update.
$effect(() => {
  const rows = adminCtx.view.queries.rows.task
  const query = taskCountQuery
  const changed = previousTaskRows !== undefined && previousTaskRows !== rows
  previousTaskRows = rows
  if (changed && query)
    untrack(() => {
      void query.refresh().catch(() => {})
    })
})

// Index navigation preserves prisms; empty selections show all server-permitted resources.
const adminMenuItems = $derived.by((): AdminMenuItem[] => {
  const actor = adminCtx.view.user
  const directoryAllowed =
    actor &&
    canBrowseUsers({
      isAnonymous: actor.isAnonymous,
      superAdmin: actor.superAdmin,
      userRoles: actor.roles ?? [],
      hubId: adminCtx.view.hub?.id,
    })
  if (
    !actor ||
    actor.isAnonymous ||
    (!canAccessAdminPanel({
      superAdmin: actor.superAdmin,
      userRoles: actor.roles ?? [],
    }) &&
      !directoryAllowed)
  )
    return []

  const items: AdminMenuItem[] = []

  if (adminCtx.view.isSuperAdmin()) {
    items.push({
      href: `${ADMIN_PATH}/hubs`,
      label: 'Hubs',
      compactLabel: 'Hub',
      icon: BuildingLibrary,
      onClick: () => navigateOnAdmin(adminCtx, FirstClassResource.hub),
    })
  }

  // Review queue visibility follows the same scoped policy as its server query.
  if (canListTasks) {
    items.push({
      href: `${ADMIN_PATH}/tasks`,
      label: 'Tasks',
      compactLabel: 'Task',
      icon: InboxArrowDown,
      onClick: () => navigateOnAdmin(adminCtx, FirstClassResource.task),
      notificationCount,
      notificationPending: taskCount === null || Boolean(taskCountQuery?.loading),
    })
  }

  items.push({
    href: `${ADMIN_PATH}/features`,
    label: 'Features',
    compactLabel: 'Feature',
    icon: MapPin,
    onClick: () => navigateOnAdmin(adminCtx, FirstClassResource.feature),
    notificationCount: featureCount ?? previousCounts?.feature ?? 0,
    notificationPending: featureCount === null || Boolean(featureCountQuery?.loading),
  })

  if (canListEvents) {
    items.push({
      href: '/admin/events',
      label: 'Events',
      compactLabel: 'Event',
      icon: CalendarIcon,
      notificationCount: eventCount ?? previousCounts?.event ?? 0,
      notificationPending: eventCount === null,
    })
  }

  if (directoryAllowed) {
    items.push({
      href: '/admin/users',
      label: 'Users',
      compactLabel: 'User',
      icon: UsersIcon,
    })
  }

  if (
    canAccessAdminPanel({ superAdmin: actor.superAdmin, userRoles: actor.roles ?? [] })
  ) {
    items.push({
      href: '/admin/people',
      label: 'People',
      compactLabel: 'People',
      icon: PeopleIcon,
    })
  }

  items.push({
    href: `${ADMIN_PATH}/locations`,
    label: m.location_policy_tab(),
    compactLabel: 'Locs.',
    icon: StoreIcon,
    onClick: () => navigateOnAdmin(adminCtx, FirstClassResource.location),
  })

  const managesFieldSessions =
    actor.superAdmin ||
    actor.roles?.some(
      role =>
        (role.type === 'project' && ['maintainer', 'owner'].includes(role.role)) ||
        (role.type === 'organisation' && role.role === 'owner') ||
        (role.type === 'hub' && role.role === 'admin'),
    )
  if (managesFieldSessions) {
    items.push({
      href: `${ADMIN_PATH}/field-recorder`,
      label: 'Field Sessions',
      compactLabel: 'Field\nSessions',
      icon: FieldResearchIcon,
    })
  }

  if (
    managesFieldSessions ||
    actor.roles?.some(
      role =>
        role.type === 'project' &&
        role.role !== 'user' &&
        role.capabilities?.assessFieldSessions === true,
    )
  ) {
    items.push({
      href: `${ADMIN_PATH}/field-assessments`,
      label: 'Field assessments',
      compactLabel: 'Assessments',
      icon: FieldResearchIcon,
    })
  }

  if (canViewAnalytics(adminCtx.view.user)) {
    items.push({
      href: `${ADMIN_PATH}/analytics`,
      label: 'Analytics',
      compactLabel: 'Stats',
      icon: ChartColumnIncreasing,
    })
  }

  if (adminCtx.view.isSuperAdmin()) {
    items.push({
      href: `${ADMIN_PATH}/import`,
      label: 'Bulk Upload',
      compactLabel: 'Upload',
      icon: CloudArrowUp,
    })
  }

  if (adminCtx.view.user && !adminCtx.view.user.isAnonymous) {
    items.push({
      href: `${ADMIN_PATH}/templates`,
      label: m.display_templates_title(),
      compactLabel: 'Naming',
      icon: TemplateIcon,
    })
  }

  if (messagingNavigationEnabled) {
    items.push({ href: `${ADMIN_PATH}/messaging`, label: 'Messaging', icon: ChatIcon })
  }
  if (adminCtx.view.isSuperAdmin())
    items.push({ href: `${ADMIN_PATH}/docs`, label: 'Docs', icon: BookOpenIcon })

  items.push({
    href: `${ADMIN_PATH}/catalogue`,
    label: 'Brand Catalog',
    compactLabel: 'Brand\nCatalog',
    icon: CatalogIcon,
  })

  return items
})
</script>

<AdminMenuNavigation items={adminMenuItems} {isNarrow} pathname={page.url.pathname} />
