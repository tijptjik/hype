// NODE
import { readFileSync } from 'node:fs'
// CONFIGURATION
import { parse, type ParseError } from 'jsonc-parser'

/**
 * Load the resource inventory without accepting partially parsed configuration.
 * @param file Explicit application or standalone JSONC inventory.
 * @returns The inventory for validation by the calling configuration schema.
 */
export function readResources(file: string | URL): unknown {
  const errors: ParseError[] = []
  const resources: unknown = parse(readFileSync(file, 'utf8'), errors, {
    allowTrailingComma: true,
  })
  if (errors.length) throw new Error(`Invalid resource inventory: ${file}`)
  return resources
}
