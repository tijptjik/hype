// SVELTEKIT
import { command, query } from '$app/server'
// TYPES
import type {
  RecorderEditor,
  RecorderFilterCatalogue,
  RecorderEdit,
} from '../../../../../src/lib/fieldResearch/recorderEditor'
/** @returns Native builds contain only the remote proxy. */
function remoteOnly(): never {
  throw new Error('Record editor requests must run on HYPE.')
}
/** @param id Record identity. @returns Editor state. */
export const recorderEditor = query(
  'unchecked',
  (_id: string): RecorderEditor => remoteOnly(),
)
/** @param id Session identity. @returns Shared filter definitions and saved values. */
export const recorderFilters = query(
  'unchecked',
  (_id: string): RecorderFilterCatalogue => remoteOnly(),
)
/** @param id Session identity. @returns Current assessment decisions. */
export const recorderAssessments = query(
  'unchecked',
  (_id: string): { id: string; decision: boolean | null }[] => remoteOnly(),
)
/** @param input Versioned edits. @returns Saved editor. */
export const saveRecorder = command(
  'unchecked',
  (_input: RecorderEdit): RecorderEditor => remoteOnly(),
)

/** @param input Observed capture and action. @returns Nothing after the authorized change. */
export const manageRecorder = command(
  'unchecked',
  (_input: {
    id: string
    action: 'archive' | 'restore' | 'delete'
    revisionId: string
    version: number
  }): void => remoteOnly(),
)

/** @param input Observed record version and selected gallery revision. @returns Updated editor. */
export const removeRecorderPhoto = command(
  'unchecked',
  (_input: {
    id: string
    revisionId: string
    version: number
    photoRevision: string
  }): RecorderEditor => remoteOnly(),
)
