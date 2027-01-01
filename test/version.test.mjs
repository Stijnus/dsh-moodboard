import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply } from '../index.js'
import { compareVersions, createVersionProbe, fetchLatestVersion, versionStatus } from '../lib/version-check.js'

const PACKAGE = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const CURRENT = PACKAGE.version
const VERSION_PATH = '/moodboard/api/version'
const SETTINGS_PATH = '/moodboard/api/settings'
const NEXT = CURRENT.replace(/(\d+)$/, (patch) => String(Number(patch) + 1))
const PREVIOUS = CURRENT.replace(/(\d+)$/, (patch) => String(Math.max(0, Number(patch) - 1)))

test('compareVersions orders releases and prereleases', () => {
  assert.equal(compareVersions('1.3.6', '1.3.6'), 0)
  assert.equal(compareVersions('1.3.6', '1.3.7'), -1)
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1)
  assert.equal(compareVersions('1.3.6', '1.3.6-rc.1'), 1)
  assert.equal(compareVersions('1.3.6-alpha.2', '1.3.6-alpha.10'), -1)
  assert.equal(compareVersions('1.3.6-1', '1.3.6-alpha'), -1)
  assert.equal(compareVersions('not-a-version', '1.0.0'), null)
  assert.equal(versionStatus('1.3.6', '1.3.6'), 'up-to-date')
  assert.equal(versionStatus('1.3.6', '1.3.7'), 'update-available')
  assert.equal(versionStatus('1.3.7', '1.3.6'), 'ahead')
  assert.equal(versionStatus('nope', '1.3.6'), 'unknown')
})

test('fetchLatestVersion falls back across registries and encodes scoped names', async () => {
  const calls = []
  const result = await fetchLatestVersion('@scope/demo', {
    fetchImpl: async (url) => {
      calls.push(url)
      if (url.startsWith('https://registry.npmjs.org')) throw new Error('down')
      return Response.json({ version: '2.0.0' })
    },
  })
  assert.equal(result.status, 'ok')
  assert.equal(result.latest, '2.0.0')
  assert.equal(result.registry, 'https://registry.npmmirror.com')
  assert.deepEqual(calls, [
    'https://registry.npmjs.org/@scope%2Fdemo/latest',
    'https://registry.npmmirror.com/@scope%2Fdemo/latest',
  ])
})

test('the probe reports every check status and caches only successful reads', async () => {
  const response = (version, status = 200) => async () => new Response(JSON.stringify({ version }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
  const probe = (fetchImpl) => createVersionProbe({
    name: 'demo',
    current: '1.3.6',
    repository: 'https://github.com/example/demo',
    fetchImpl,
    now: () => 1000,
  })
  const current = await probe(response('1.3.6'))()
  assert.equal(current.status, 'up-to-date')
  assert.equal(current.checkedAt, 1000)
  assert.equal(current.releaseUrl, 'https://github.com/example/demo/releases/latest')

  const update = await probe(response('1.3.7'))()
  assert.equal(update.status, 'update-available')
  assert.equal(update.latest, '1.3.7')
  assert.equal(update.releaseUrl, 'https://github.com/example/demo/releases/tag/v1.3.7')

  const ahead = await probe(response('1.3.5'))()
  assert.equal(ahead.status, 'ahead')

  const unpublished = await probe(response('', 404))()
  assert.equal(unpublished.status, 'unpublished')
  assert.equal(unpublished.latest, null)

  const unreachable = await probe(async () => { throw new Error('offline') })()
  assert.equal(unreachable.status, 'unreachable')
  assert.equal(unreachable.latest, null)
})

async function launch(t, { owner = true, envKey } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-moodboard-route-'))
  const oldHome = process.env.DSH_HOME
  const oldKey = process.env.MOBBIN_API_KEY
  process.env.DSH_HOME = root
  if (envKey === undefined) delete process.env.MOBBIN_API_KEY
  else process.env.MOBBIN_API_KEY = envKey
  let route
  const warnings = []
  apply({
    effect: (fn) => fn(),
    webServer: { register: (value) => { route = value; return () => {} } },
    tools: { register: () => () => {} },
    systemPrompt: { section: () => () => {} },
    connection: { admit: () => ({ peer: { principal: { kind: owner ? 'owner' : 'guest' } } }) },
    logger: { warn(message) { warnings.push(String(message)) } },
    attachments: {},
  })
  const server = createServer((request, response) => {
    const peer = { principal: { kind: owner ? 'owner' : 'guest' } }
    route.handler(request, response, peer)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    await new Promise((resolve) => {
      server.close(resolve)
      server.closeAllConnections()
    })
    if (oldHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = oldHome
    if (oldKey === undefined) delete process.env.MOBBIN_API_KEY
    else process.env.MOBBIN_API_KEY = oldKey
    await rm(root, { recursive: true, force: true })
  })
  const base = 'http://127.0.0.1:' + server.address().port
  const request = (routePath, options) => fetch(base + routePath, options)
  const postJson = (routePath, body) => request(routePath, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { request, postJson, root, route, warnings }
}

function registryStub(t, answer) {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('https://registry.npmjs.org') || url.startsWith('https://registry.npmmirror.com')) {
      calls.push(url)
      return answer(url)
    }
    return original(input, init)
  }
  t.after(() => { globalThis.fetch = original })
  return calls
}

test('version endpoint reports up to date and reuses the cached answer', async (t) => {
  const calls = registryStub(t, async () => Response.json({ version: CURRENT }))
  const { request } = await launch(t)
  const first = await request(VERSION_PATH)
  assert.equal(first.status, 200)
  const payload = await first.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.name, 'dsh-moodboard')
  assert.equal(payload.current, CURRENT)
  assert.equal(payload.latest, CURRENT)
  assert.equal(payload.status, 'up-to-date')
  assert.equal(payload.registry, 'https://registry.npmjs.org')
  assert.equal(typeof payload.checkedAt, 'number')
  const second = await (await request(VERSION_PATH)).json()
  assert.equal(second.checkedAt, payload.checkedAt)
  assert.equal(calls.length, 1)
  await request(VERSION_PATH + '?refresh=1')
  assert.equal(calls.length, 2)
})

test('version endpoint reports an available update with its release link', async (t) => {
  registryStub(t, async () => Response.json({ version: NEXT }))
  const { request } = await launch(t)
  const payload = await (await request(VERSION_PATH)).json()
  assert.equal(payload.status, 'update-available')
  assert.equal(payload.latest, NEXT)
  assert.equal(payload.releaseUrl, 'https://github.com/Stijnus/dsh-moodboard/releases/tag/v' + NEXT)
})

test('version endpoint reports a local copy ahead of npm', async (t) => {
  registryStub(t, async () => Response.json({ version: PREVIOUS }))
  const { request } = await launch(t)
  const payload = await (await request(VERSION_PATH)).json()
  assert.equal(payload.status, 'ahead')
  assert.equal(payload.current, CURRENT)
  assert.equal(payload.latest, PREVIOUS)
})

test('version endpoint reports a package that is not published', async (t) => {
  const calls = registryStub(t, async () => new Response('', { status: 404 }))
  const payload = await (await (await launch(t)).request(VERSION_PATH)).json()
  assert.equal(payload.status, 'unpublished')
  assert.equal(payload.latest, null)
  assert.equal(calls.length, 2)
})

test('version endpoint reports an unreachable registry', async (t) => {
  const calls = registryStub(t, async () => { throw new Error('offline') })
  const payload = await (await (await launch(t)).request(VERSION_PATH)).json()
  assert.equal(payload.status, 'unreachable')
  assert.equal(payload.latest, null)
  assert.equal(calls.length, 2)
})

test('version endpoint requires owner access and GET', async (t) => {
  registryStub(t, async () => Response.json({ version: CURRENT }))
  const guest = await launch(t, { owner: false })
  assert.equal((await guest.request(VERSION_PATH)).status, 403)
  const owner = await launch(t)
  const post = await owner.request(VERSION_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  })
  assert.equal(post.status, 405)
})

test('settings endpoint reports status and config path without exposing a key', async (t) => {
  const { request, root } = await launch(t)
  const payload = await (await request(SETTINGS_PATH)).json()
  assert.equal(payload.ok, true)
  assert.equal(payload.mobbin.configured, false)
  assert.equal(payload.mobbin.source, null)
  assert.equal(payload.mobbin.envSet, false)
  assert.equal(payload.mobbin.fileConfigured, false)
  assert.equal(payload.configPath, join(root, 'moodboard', 'sources.json'))
  assert.equal(payload.envVar, 'MOBBIN_API_KEY')
  assert.equal(JSON.stringify(payload).includes('mobbinApiKey'), false)
})

test('saving the Mobbin key writes sources.json and the import catalog picks it up', async (t) => {
  const { request, postJson, root } = await launch(t)
  const saved = await postJson(SETTINGS_PATH, { mobbinApiKey: '  mobbin-secret  ' })
  assert.equal(saved.status, 200)
  const body = await saved.json()
  assert.equal(body.ok, true)
  assert.equal(body.mobbin.configured, true)
  assert.equal(body.mobbin.source, 'file')
  assert.equal(body.mobbin.fileConfigured, true)
  const configPath = join(root, 'moodboard', 'sources.json')
  const file = JSON.parse(await readFile(configPath, 'utf8'))
  assert.equal(file.mobbinApiKey, 'mobbin-secret')
  assert.equal((await stat(configPath)).mode & 0o777, 0o600)
  const sources = await (await request('/moodboard/api/sources')).json()
  assert.equal(sources.sources.find((row) => row.id === 'mobbin').available, true)
  const cleared = await (await postJson(SETTINGS_PATH, { mobbinApiKey: '' })).json()
  assert.equal(cleared.mobbin.configured, false)
  assert.equal(cleared.mobbin.source, null)
  assert.equal(Object.hasOwn(JSON.parse(await readFile(configPath, 'utf8')), 'mobbinApiKey'), false)
  assert.equal((await (await request('/moodboard/api/sources')).json()).sources.find((row) => row.id === 'mobbin').available, false)
})

test('saving preserves unrelated sources.json keys and clears the snake_case alias', async (t) => {
  const { postJson, root } = await launch(t)
  const dir = join(root, 'moodboard')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'sources.json'), JSON.stringify({ otherSetting: 7, mobbin_api_key: 'legacy' }))
  await postJson(SETTINGS_PATH, { mobbinApiKey: 'fresh' })
  let file = JSON.parse(await readFile(join(dir, 'sources.json'), 'utf8'))
  assert.equal(file.otherSetting, 7)
  assert.equal(file.mobbinApiKey, 'fresh')
  assert.equal(Object.hasOwn(file, 'mobbin_api_key'), false)
  await postJson(SETTINGS_PATH, { mobbinApiKey: '   ' })
  file = JSON.parse(await readFile(join(dir, 'sources.json'), 'utf8'))
  assert.deepEqual(file, { otherSetting: 7 })
})

test('MOBBIN_API_KEY in the environment is reported and wins over a saved file key', async (t) => {
  const { request, postJson } = await launch(t, { envKey: 'env-secret' })
  const initial = await (await request(SETTINGS_PATH)).json()
  assert.equal(initial.mobbin.configured, true)
  assert.equal(initial.mobbin.source, 'env')
  assert.equal(initial.mobbin.envSet, true)
  assert.equal(initial.mobbin.fileConfigured, false)
  const saved = await (await postJson(SETTINGS_PATH, { mobbinApiKey: 'file-secret' })).json()
  assert.equal(saved.mobbin.source, 'env')
  assert.equal(saved.mobbin.envSet, true)
  assert.equal(saved.mobbin.fileConfigured, true)
  assert.equal(JSON.stringify(saved).includes('secret'), false)
})

test('settings endpoint validates the key, refuses other methods and requires owner access', async (t) => {
  const { request, postJson } = await launch(t)
  assert.equal((await postJson(SETTINGS_PATH, {})).status, 400)
  assert.equal((await postJson(SETTINGS_PATH, { mobbinApiKey: 5 })).status, 400)
  assert.equal((await postJson(SETTINGS_PATH, { mobbinApiKey: 'a'.repeat(501) })).status, 400)
  assert.equal((await postJson(SETTINGS_PATH, { mobbinApiKey: 'a\nb' })).status, 400)
  assert.equal((await request(SETTINGS_PATH, { method: 'PUT' })).status, 405)
  const guest = await launch(t, { owner: false })
  assert.equal((await guest.request(SETTINGS_PATH)).status, 403)
  assert.equal((await guest.postJson(SETTINGS_PATH, { mobbinApiKey: 'x' })).status, 403)
})

test('a corrupt sources.json is reported instead of being overwritten', async (t) => {
  const { postJson, root } = await launch(t)
  const dir = join(root, 'moodboard')
  await mkdir(dir, { recursive: true })
  const configPath = join(dir, 'sources.json')
  await writeFile(configPath, '{not json')
  const response = await postJson(SETTINGS_PATH, { mobbinApiKey: 'fresh' })
  assert.equal(response.status, 500)
  const body = await response.json()
  assert.equal(body.ok, false)
  assert.equal(body.error.code, 'storage-failed')
  assert.equal(await readFile(configPath, 'utf8'), '{not json')
})

test('the probe re-reads the installed version on a cached registry answer', async () => {
  let current = '0.4.3'
  const probe = createVersionProbe({
    name: 'demo',
    current: () => current,
    fetchImpl: async () => Response.json({ version: '0.4.4' }),
    now: () => 1000,
  })
  const first = await probe()
  assert.equal(first.current, '0.4.3')
  assert.equal(first.status, 'update-available')
  current = '0.4.4'
  const second = await probe()
  assert.equal(second.current, '0.4.4')
  assert.equal(second.latest, '0.4.4')
  assert.equal(second.status, 'up-to-date')
  assert.equal(second.checkedAt, first.checkedAt)
})
