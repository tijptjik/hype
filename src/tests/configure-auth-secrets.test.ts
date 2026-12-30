import { describe, expect, it } from 'vitest'
import {
  buildSecretPutCommand,
  parseDeploymentTargets,
} from '../../scripts/cloud/configure-auth-secrets'

describe('authentication secret configuration', () => {
  it('defaults to the isolated preview and production environments', () => {
    expect(parseDeploymentTargets([])).toEqual(['preview', 'production'])
  })

  it('allows configuring one supported environment', () => {
    expect(parseDeploymentTargets(['preview'])).toEqual(['preview'])
    expect(parseDeploymentTargets(['production'])).toEqual(['production'])
  })

  it('rejects unsupported configuration arguments', () => {
    expect(() => parseDeploymentTargets(['local'])).toThrow(
      'Usage: bun run auth:secrets:configure [preview|production]',
    )
  })

  it('pins the app and scheduler without passing credentials in arguments', () => {
    expect(
      buildSecretPutCommand('ANONYMOUS_CLEANUP_TOKEN', 'production', true).slice(-2),
    ).toEqual(['hype-scheduler-production', 'ANONYMOUS_CLEANUP_TOKEN'])
    expect(buildSecretPutCommand('AUTH_SECRET', 'preview').slice(-2)).toEqual([
      'hype-preview',
      'AUTH_SECRET',
    ])
    expect(() => buildSecretPutCommand('AUTH_SECRET', 'production', true)).toThrow()
  })
})
