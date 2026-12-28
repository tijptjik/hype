import { describe, expect, it } from 'bun:test'
import { messagingStage } from './cloudflare'
import notifications from '../../workers/messaging-notifications/cloudflare.config'
import telegramCalls from '../../workers/telegram-calls/cloudflare.config'
import whatsappCalls from '../../workers/whatsapp-calls/cloudflare.config'
import relay from '../../workers/whatsapp-relay/cloudflare.config'
import { workerPlan } from './dev-worker'

describe('messaging workspace launches', () => {
  it('preserves the supplied session directory and selects local WhatsApp bindings', () => {
    const plan = workerPlan('whatsapp', {
      WHATSAPP_STATE_DIR: '/tmp/synthetic-existing-session',
    })
    expect(plan.cwd.endsWith('/workers/whatsapp')).toBe(true)
    expect(plan.args).toContain('127.0.0.1')
    expect(plan.args[plan.args.indexOf('--mode') + 1]).toBe('development')
    expect(plan.persistTo).toBe('/tmp/synthetic-existing-session')
    expect(plan.args).not.toContain('--remote')
  })
  it('requires an explicit state choice instead of silently replacing a login', () => {
    expect(() => workerPlan('telegram', {})).toThrow('TELEGRAM_STATE_DIR')
  })
  it('uses separate state paths and inspector ports for concurrent accounts', () => {
    const env = { HYPE_MESSAGING_STATE_DIR: '/tmp/synthetic-messaging' }
    const wa = workerPlan('whatsapp', env),
      tg = workerPlan('telegram', env)
    expect(wa.persistTo).toBe('/tmp/synthetic-messaging/whatsapp')
    expect(tg.persistTo).toBe('/tmp/synthetic-messaging/telegram')
    expect(tg.args[tg.args.indexOf('--mode') + 1]).toBe('development')
    expect(wa.inspectorPort).not.toBe(tg.inspectorPort)
  })
  it('keeps notification authorization on the web application database', () => {
    const plan = workerPlan('messaging-notifications', {})
    expect(plan.persistTo).toBe(
      `${plan.cwd}/../../.wrangler/state`.replace(
        '/workers/messaging-notifications/../..',
        '',
      ),
    )
  })
  it('rejects account state inside the source checkout', () => {
    const plan = workerPlan('telegram-calls', {})
    expect(() =>
      workerPlan('telegram', { TELEGRAM_STATE_DIR: `${plan.cwd}/state` }),
    ).toThrow('outside')
  })
})

describe('messaging CF boundaries', () => {
  for (const [mode, stage] of [
    ['test', 'local'],
    ['development', 'local'],
    ['preview', 'preview'],
    ['production', 'prod'],
  ] as const) {
    it(`keeps ${mode} gateways and the private relay in the same stage`, () => {
      const ctx = { mode, isPreview: false }
      expect(telegramCalls(ctx).worker.env.CALLS).toMatchObject({
        worker: `hype-telegram-${stage}`,
        exportName: 'CallGateway',
      })
      expect(whatsappCalls(ctx).worker.env.VOICE).toMatchObject({
        worker: `hype-whatsover-${stage}`,
        exportName: 'VoiceGateway',
      })
      const config = relay(ctx)
      expect(config.worker.workersDev).toBe(false)
      expect(config.worker.env.RELAYS).toMatchObject({
        worker: `hype-whatsover-relay-${stage}`,
        exportName: 'WhatsoverRelay',
      })
      expect(config.containers[0].schedulingPolicy).toBe('durable-object')
      expect(config.containers[0].name).toBe(
        'hype-whatsover-relay-prod-whatsoverrelay' +
          (stage === 'prod' ? '' : `-${stage}`),
      )
    })
  }

  it('refuses unknown modes and remote notification targets', () => {
    for (const mode of [undefined, 'prod', 'staging']) {
      expect(() => messagingStage(mode)).toThrow()
    }
    for (const mode of ['preview', 'production']) {
      expect(() => notifications({ mode, isPreview: false })).toThrow('local only')
    }
  })
})
