import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Context, Service } from '@deepseek-ai/cordis'
import { apply, inject } from '../index.js'

/**
 * Invoke a route the way DSH WebServer does after admitting (or, for the
 * legacy host, without admitting) the request. GET has no body; POST bodies
 * are emitted on the next tick like the HTTP server would.
 */
function callRoute(route, { method = 'GET', path, body, peer }) {
  return new Promise((resolve, reject) => {
    const request = new EventEmitter()
    request.method = method
    request.url = '/moodboard' + path
    request.headers = { 'content-type': 'application/json' }
    request.resume = () => {}
    let status
    let headers
    const response = {
      writeHead(value, fields) {
        status = value
        headers = fields
      },
      end(value) {
        try {
          resolve({
            status,
            headers,
            body: headers['content-type'].startsWith('application/json') ? JSON.parse(value) : value,
          })
        } catch (error) {
          reject(error)
        }
      },
    }
    route.handler(request, response, peer)
    setImmediate(() => {
      if (body !== undefined) request.emit('data', Buffer.from(JSON.stringify(body)))
      request.emit('end')
    })
  })
}

/**
 * Run the Host half inside a real Cordis context with real injection gating.
 *
 * `legacyConnection: false` models DSH 0.3.x: the `connection` service reads
 * the nested `connection.authentication` service through its caller's proxy,
 * which throws `cannot get property "connection.authentication" without
 * inject` when the moodboard plugin calls `ctx.connection.admit()` while only
 * injecting `connection`.
 *
 * `legacyConnection: true` models DSH 0.2.x, whose `admit()` did not touch a
 * nested service and whose WebServer passed no Peer to route handlers.
 */
async function withCordisHost(run, { legacyConnection = false } = {}) {
  const home = await mkdtemp(join(tmpdir(), 'dsh-moodboard-cordis-'))
  const oldHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const state = { admitCalls: 0, authenticateCalls: 0 }
  const messages = []
  const root = new Context()
  let route
  try {
    root.logger.exporter({ export(message) { messages.push(message) } })
    root.provide('attachments', {
      saveImage: async () => {
        throw new Error('not used by these tests')
      },
      readImage: async () => {
        throw new Error('not used by these tests')
      },
    })
    root.provide('tools', { register: () => () => {} })
    root.provide('systemPrompt', { section: () => () => {} })
    root.provide('webServer', {
      register(registered) {
        route = registered
        return () => {}
      },
    })

    if (legacyConnection) {
      class LegacyConnectionService extends Service {
        constructor(ctx) {
          super(ctx, 'connection')
        }

        admit() {
          state.admitCalls += 1
          return { peer: { principal: { kind: 'owner' } } }
        }
      }
      await root.plugin(LegacyConnectionService)
    } else {
      class AuthenticationService extends Service {
        constructor(ctx) {
          super(ctx, 'connection.authentication')
        }

        authenticate() {
          state.authenticateCalls += 1
          return { peer: { principal: { kind: 'owner' } } }
        }
      }

      class ConnectionService extends Service {
        constructor(ctx) {
          super(ctx, 'connection')
          this.authentication = ctx['connection.authentication']
        }

        admit(request) {
          state.admitCalls += 1
          return this.authentication.authenticate(request)
        }
      }

      await root.plugin(AuthenticationService)
      await root.plugin({
        name: 'test-connection',
        inject: ['connection.authentication'],
        apply(ctx) {
          new ConnectionService(ctx)
        },
      })
    }

    await root.plugin({ name: 'moodboard', inject, apply })
    await run({ route, state, messages })
  } finally {
    await root.fiber.dispose()
    if (oldHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = oldHome
    await rm(home, { recursive: true, force: true })
  }
}

test('0.3.x: an empty board loads from the WebServer-admitted Peer without touching connection.authentication', async () => {
  await withCordisHost(async ({ route, state, messages }) => {
    // DSH 0.3.x WebServer calls the handler with the Peer it admitted.
    const response = await callRoute(route, {
      path: '/api/state',
      peer: { principal: { kind: 'owner' } },
    })
    assert.equal(
      response.status,
      200,
      messages.map((message) => message.args.map(String).join(' ')).join('\n'),
    )
    assert.equal(response.body.ok, true)
    assert.deepEqual(response.body.board.images, [])
    assert.equal(route.kind, 'prefix')
    assert.equal(route.path, '/moodboard')
    assert.equal(route.auth, 'required', 'WebServer must run Connection admission for this route')
    assert.equal(state.admitCalls, 0, 'the handler must not repeat Connection admission')
    assert.equal(state.authenticateCalls, 0, 'the handler must not read the nested authentication service')

    const guest = await callRoute(route, {
      path: '/api/state',
      peer: { principal: { kind: 'guest' } },
    })
    assert.equal(guest.status, 403)
    assert.equal(guest.body.ok, false)
    assert.equal(guest.body.error.code, 'forbidden')
  })
})

test('0.2.x: a WebServer without route admission still admits through the injected connection service', async () => {
  await withCordisHost(
    async ({ route, state }) => {
      // DSH 0.2.x WebServer ignores `auth` and passes only (request, response).
      const response = await callRoute(route, { path: '/api/state' })
      assert.equal(response.status, 200)
      assert.equal(response.body.ok, true)
      assert.equal(state.admitCalls, 1, 'the legacy host must still go through connection.admit')
    },
    { legacyConnection: true },
  )
})
