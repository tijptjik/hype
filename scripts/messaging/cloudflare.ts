/**
 * Resolve one explicit messaging mode to its existing service-name suffix.
 * @param mode CF or Vite mode.
 * @returns The suffix shared by the account, relay and gateway Workers.
 * @remarks Vite reserves the word local for dotenv files.
 */
export function messagingStage(mode: string | undefined): 'local' | 'preview' | 'prod' {
  if (mode === 'development' || mode === 'test') return 'local'
  if (mode === 'preview') return 'preview'
  if (mode === 'production') return 'prod'
  throw new Error('Specify development, preview or production')
}
