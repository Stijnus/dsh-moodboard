import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const PACKAGE_NAME = 'dsh-moodboard'
const VERSION_PATH = '/moodboard/api/version'
const SETTINGS_PATH = '/moodboard/api/settings'
const SUBJECT = { kind: 'bundle', pkg: { name: PACKAGE_NAME } }
const RAIL_SELECTOR = '[data-plugin-detail="' + PACKAGE_NAME + '"] [data-package-info]'

const CHECKED_AT = Date.UTC(2027, 0, 1, 14, 2)
const UP_TO_DATE = {
  ok: true,
  name: PACKAGE_NAME,
  current: '0.4.8',
  latest: '0.4.8',
  status: 'up-to-date',
  registry: 'https://registry.npmjs.org',
  npmUrl: 'https://www.npmjs.com/package/dsh-moodboard',
  releaseUrl: 'https://github.com/Stijnus/dsh-moodboard/releases/latest',
  checkedAt: CHECKED_AT,
}
const UPDATE = {
  ...UP_TO_DATE,
  latest: '0.4.9',
  status: 'update-available',
  releaseUrl: 'https://github.com/Stijnus/dsh-moodboard/releases/tag/v0.4.9',
}
const EMPTY_SETTINGS = {
  ok: true,
  mobbin: { configured: false, source: null, envSet: false, fileConfigured: false },
  configPath: '/data/moodboard/sources.json',
  envVar: 'MOBBIN_API_KEY',
}

async function mount({ version = UP_TO_DATE, versionFail = false, settings = EMPTY_SETTINGS, settingsFail = false } = {}) {
  let definition
  const registrations = new Map()
  const requests = []
  const portals = []
  const created = []
  const effects = []
  const cleanups = []
  const state = []
  const refs = []
  const effectStates = []
  let index = 0
  let refIndex = 0
  let effectIndex = 0
  let currentSettings = settings

  const react = {
    Fragment: 'fragment',
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (initial) => {
      const at = index++
      if (!(at in state)) state[at] = typeof initial === 'function' ? initial() : initial
      return [state[at], (value) => {
        state[at] = typeof value === 'function' ? value(state[at]) : value
      }]
    },
    useReducer: (reducer, initial) => {
      const at = index++
      if (!(at in state)) state[at] = initial
      return [state[at], (value) => { state[at] = reducer(state[at], value) }]
    },
    useEffect: (fn, deps) => {
      const at = effectIndex++
      const previous = effectStates[at]
      const same = previous !== undefined && deps !== undefined && previous.deps !== undefined
        && previous.deps.length === deps.length
        && deps.every((dep, position) => Object.is(dep, previous.deps[position]))
      if (same) return
      effectStates[at] = { deps }
      effects.push(fn)
    },
    useRef: () => {
      const at = refIndex++
      if (!(at in refs)) refs[at] = { current: null }
      return refs[at]
    },
    useSyncExternalStore: (_subscribe, read) => read(),
  }

  const head = { children: [] }
  const aside = {
    children: [],
    append(node) { node.parent = this; this.children.push(node) },
  }
  const document = {
    head,
    visibilityState: 'visible',
    querySelector: (selector) => selector === RAIL_SELECTOR ? aside : null,
    createElement: (tag) => {
      const node = {
        tagName: tag.toUpperCase(),
        className: '',
        id: '',
        textContent: '',
        attrs: {},
        setAttribute(name, value) { this.attrs[name] = value },
        append(child) { (this.children ??= []).push(child); child.parent = this },
        remove() {
          const parentChildren = this.parent?.children
          const at = Array.isArray(parentChildren) ? parentChildren.indexOf(this) : -1
          if (at >= 0) parentChildren.splice(at, 1)
        },
      }
      created.push(node)
      return node
    },
    getElementById: (id) => {
      let found = null
      const headNode = head.children.find((node) => node.id === id)
      if (headNode !== undefined) return headNode
      for (const node of created) {
        if (node.id === id) found = node
      }
      return found
    },
    addEventListener() {},
    removeEventListener() {},
  }
  head.appendChild = (node) => { node.parent = head; head.children.push(node) }
  head.getElementById = (id) => head.children.find((node) => node.id === id) ?? null

  const reactDom = {
    createPortal: (children, container) => {
      const portal = { type: 'portal', props: {}, children, container }
      portals.push(portal)
      return portal
    },
  }

  const fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url
    const method = typeof init.method === 'string' ? init.method : 'GET'
    requests.push({ path: url, method, body: init.body })
    if (url === '/moodboard/api/state') {
      return Response.json({ ok: true, revision: 1, board: { version: 1, updatedAt: null, nextOrder: 0, images: [] } })
    }
    if (url === '/moodboard/api/revision') return Response.json({ ok: true, revision: 1, updatedAt: null, images: 0 })
    if (url === SETTINGS_PATH) {
      if (settingsFail) throw new Error('offline')
      if (method === 'POST') {
        const body = JSON.parse(init.body)
        const key = typeof body.mobbinApiKey === 'string' ? body.mobbinApiKey.trim() : ''
        currentSettings = {
          ok: true,
          mobbin: { configured: key !== '', source: key === '' ? null : 'file', envSet: false, fileConfigured: key !== '' },
          configPath: settings.configPath,
          envVar: 'MOBBIN_API_KEY',
        }
        return Response.json(currentSettings)
      }
      return Response.json(currentSettings)
    }
    if (url.startsWith(VERSION_PATH)) {
      if (versionFail) throw new Error('offline')
      return Response.json(version)
    }
    throw new Error('Unexpected request to ' + url)
  }

  const window = {
    localStorage: { getItem: () => null, setItem() {} },
    __ModuleLoader__: { load: (value) => { definition = value } },
    addEventListener() {},
    removeEventListener() {},
  }
  vm.runInNewContext(source, {
    window,
    document,
    fetch,
    URL,
    Response,
    setTimeout: () => 0,
    clearTimeout() {},
  })
  const module = definition.factory((id) => {
    if (id === 'react') return react
    if (id === 'react-dom') return reactDom
    throw new Error('unexpected require ' + id)
  })
  module.apply({
    locale: {
      bind: () => (key, params) => (params === undefined ? key : key + ':' + JSON.stringify(params)),
      register() {},
    },
    effect: (fn) => { fn() },
    slots: {
      inject: (_name, fn) => fn(),
      register: (spec, component) => {
        registrations.set(spec.name, { spec, component })
        return () => {}
      },
    },
  })
  await flush()

  function expand(node) {
    if (node === null || node === undefined || typeof node !== 'object') return node
    if (Array.isArray(node)) return node.map(expand)
    if (typeof node.type === 'function') return expand(node.type(node.props))
    return {
      ...node,
      children: node.children === undefined
        ? node.children
        : Array.isArray(node.children) ? node.children.map(expand) : expand(node.children),
    }
  }
  function render(name, props) {
    index = 0
    refIndex = 0
    effectIndex = 0
    effects.length = 0
    const { component } = registrations.get(name)
    const element = component(props)
    if (element === null || element === undefined) return null
    return expand(element)
  }
  function runEffects() {
    for (const fn of [...effects]) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    }
  }
  return { registrations, requests, portals, created, aside, head, render, runEffects, cleanups }
}

async function flush() {
  await new Promise((resolve) => setImmediate(resolve))
}

function textOf(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object') {
    if (node.type === 'style') return ''
    return textOf(node.children)
  }
  return ''
}

function findNode(node, predicate) {
  if (node === null || node === undefined || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findNode(child, predicate)
      if (hit !== null) return hit
    }
    return null
  }
  if (predicate(node)) return node
  return findNode(node.children, predicate)
}

/** Render the settings slot, run its load, and settle. */
async function openSettings(view) {
  view.render('plugins.bundle.config', { view: 'page' })
  view.runEffects()
  await flush()
  await flush()
  return view.render('plugins.bundle.config', { view: 'page' })
}

/** Render the bundle-settings slot, attach the rail card, and settle its first check. */
async function mountRail(view) {
  assert.equal(view.render('plugins.bundle.settings', { subject: SUBJECT }), null)
  view.runEffects()
  assert.equal(view.aside.children.length, 1, 'one rail container is appended')
  const container = view.aside.children[0]
  assert.equal(container.className, 'dsh-mb-version-rail')
  assert.equal(container.attrs['data-plugin-version-rail'], '')
  const loading = view.render('plugins.bundle.settings', { subject: SUBJECT })
  assert.match(textOf(loading), /versionRailTitle/)
  assert.match(textOf(loading), /versionChecking/)
  view.runEffects()
  await flush()
  const tree = view.render('plugins.bundle.settings', { subject: SUBJECT })
  return { container, tree }
}

test('the bundle config slot renders the settings form and summary, and the rail slot is registered', async () => {
  const view = await mount()
  assert.deepEqual([...view.registrations.keys()].sort(), [
    'conversation.input.right',
    'main',
    'plugins.bundle.config',
    'plugins.bundle.settings',
    'sidebar.panellist',
  ])
  assert.equal(view.registrations.get('plugins.bundle.config').spec.key, PACKAGE_NAME)
  assert.equal(view.registrations.get('plugins.bundle.settings').spec.id, 'moodboard-version')

  const summary = view.render('plugins.bundle.config', { view: 'summary' })
  assert.equal(textOf(summary), 'summary')

  const loading = view.render('plugins.bundle.config', { view: 'page' })
  assert.match(textOf(loading), /settingsTitle/)
  assert.match(textOf(loading), /settingsLoading/)
  view.runEffects()
  await flush()
  await flush()
  const tree = view.render('plugins.bundle.config', { view: 'page' })
  const text = textOf(tree)
  assert.match(text, /settingsTitle/)
  assert.match(text, /settingsMobbinLabel/)
  assert.match(text, /settingsMobbinHint/)
  assert.match(text, /settingsArenaNote/)
  assert.match(text, /settingsNotConfigured/)
  assert.equal(view.requests.filter((entry) => entry.path.startsWith(VERSION_PATH)).length, 0, 'the settings tab never fetches the version')
  assert.doesNotMatch(text, /versionRailTitle/, 'no version card in the main column')
  assert.doesNotMatch(text, /versionUpToDate/)
})

test('the settings form saves and clears the Mobbin key through the host config path', async () => {
  const view = await mount()
  let tree = view.render('plugins.bundle.config', { view: 'page' })
  view.runEffects()
  await flush()
  await flush()
  tree = view.render('plugins.bundle.config', { view: 'page' })
  const input = () => findNode(tree, (node) => node.type === 'input' && node.props?.id === 'dsh-mb-settings-mobbin-key')
  const saveButton = () => findNode(tree, (node) => node.type === 'button' && node.props?.className === 'dsh-mb-settings__save')
  const form = () => findNode(tree, (node) => node.type === 'form' && node.props?.className === 'dsh-mb-settings__form')
  assert.equal(input().props.value, '')
  assert.equal(saveButton().props.disabled, true, 'empty key cannot be saved before a file key exists')
  assert.equal(saveButton().props.type, 'submit')

  input().props.onChange({ target: { value: 'new-key' } })
  tree = view.render('plugins.bundle.config', { view: 'page' })
  assert.equal(input().props.value, 'new-key')
  assert.equal(saveButton().props.disabled, false)
  form().props.onSubmit({ preventDefault() {} })
  await flush()
  await flush()
  tree = view.render('plugins.bundle.config', { view: 'page' })
  const post = view.requests.find((entry) => entry.path === SETTINGS_PATH && entry.method === 'POST')
  assert.ok(post, 'a settings POST was made')
  assert.deepEqual(JSON.parse(post.body), { mobbinApiKey: 'new-key' })
  assert.match(textOf(tree), /settingsSaved/)
  assert.match(textOf(tree), /settingsConfiguredFile/)
  assert.equal(input().props.value, '', 'the saved key is not echoed back')

  // A file key exists now, so an empty save is allowed and clears it.
  assert.equal(saveButton().props.disabled, false)
  form().props.onSubmit({ preventDefault() {} })
  await flush()
  await flush()
  tree = view.render('plugins.bundle.config', { view: 'page' })
  const posts = view.requests.filter((entry) => entry.path === SETTINGS_PATH && entry.method === 'POST')
  assert.equal(posts.length, 2)
  assert.deepEqual(JSON.parse(posts[1].body), { mobbinApiKey: '' })
  assert.match(textOf(tree), /settingsCleared/)
  assert.match(textOf(tree), /settingsNotConfigured/)
})

test('the settings form reports environment precedence and load failures', async () => {
  const envView = await mount({
    settings: {
      ok: true,
      mobbin: { configured: true, source: 'env', envSet: true, fileConfigured: true },
      configPath: '/data/moodboard/sources.json',
      envVar: 'MOBBIN_API_KEY',
    },
  })
  const envTree = await openSettings(envView)
  assert.match(textOf(envTree), /settingsConfiguredEnv/)
  assert.match(textOf(envTree), /settingsMobbinEnvNote/)
  const envButton = findNode(envTree, (node) => node.type === 'button' && node.props?.className === 'dsh-mb-settings__save')
  assert.equal(envButton.props.disabled, false, 'a saved file key can still be cleared while the env wins')

  const failedView = await mount({ settingsFail: true })
  const failedTree = await openSettings(failedView)
  assert.match(textOf(failedTree), /settingsLoadFailed/)
})

test('version information mounts in the right rail below the native version facts', async () => {
  const view = await mount()
  const { container, tree } = await mountRail(view)
  assert.equal(view.portals.at(-1).container, container)
  const text = textOf(tree)
  assert.match(text, /versionRailTitle/)
  assert.match(text, /versionUpToDate/)
  assert.match(text, /versionLatest/)
  assert.doesNotMatch(text, /versionCurrent/, 'the native rail already shows the current version')
  assert.match(text, /versionLastChecked/)
  assert.equal(view.requests.filter((entry) => entry.path.startsWith(VERSION_PATH)).length, 1)
  assert.equal(view.requests.filter((entry) => entry.path.startsWith(VERSION_PATH))[0].path, VERSION_PATH)

  const button = findNode(tree, (node) => node.type === 'button' && node.props?.className === 'dsh-mb-version__check')
  assert.ok(button, 'Check again button is rendered')
  button.props.onClick()
  await flush()
  await flush()
  view.render('plugins.bundle.settings', { subject: SUBJECT })
  const checks = view.requests.filter((entry) => entry.path.startsWith(VERSION_PATH))
  assert.equal(checks.length, 2)
  assert.equal(checks[1].path, VERSION_PATH + '?refresh=1')
})

test('the rail card offers the release link when a newer version exists', async () => {
  const view = await mount({ version: UPDATE })
  const { tree } = await mountRail(view)
  const text = textOf(tree)
  assert.match(text, /versionAvailable/)
  assert.match(text, /0\.4\.9/)
  assert.match(text, /versionLinkedNote/)
  const link = findNode(tree, (node) => node.type === 'a' && node.props?.className === 'dsh-mb-version__link')
  assert.ok(link, 'release link is rendered')
  assert.equal(link.props.href, UPDATE.releaseUrl)
  assert.match(textOf(link), /versionRelease/)
})

test('the rail card reports every server status', async () => {
  const cases = [
    [{ ...UP_TO_DATE, status: 'ahead', current: '0.4.9', latest: '0.4.8' }, /versionAhead/],
    [{ ...UP_TO_DATE, status: 'unpublished', latest: null }, /versionUnpublished/],
    [{ ...UP_TO_DATE, status: 'unreachable', latest: null }, /versionUnreachable/],
    [{ ...UP_TO_DATE, status: 'unknown' }, /versionUnknown/],
  ]
  for (const [version, pattern] of cases) {
    const view = await mount({ version })
    const { tree } = await mountRail(view)
    assert.match(textOf(tree), pattern)
  }
})

test('the rail card reports an unreachable registry with a retryable button', async () => {
  const view = await mount({ versionFail: true })
  const { tree } = await mountRail(view)
  assert.match(textOf(tree), /versionUnreachable/)
  const button = findNode(tree, (node) => node.type === 'button' && node.props?.className === 'dsh-mb-version__check')
  assert.equal(button.props.disabled, false)
})

test('the rail card renders only for its own bundle and removes its container on unmount', async () => {
  const otherView = await mount()
  const other = otherView.render('plugins.bundle.settings', { subject: { kind: 'bundle', pkg: { name: 'other-plugin' } } })
  assert.equal(other, null)
  assert.equal(otherView.aside.children.length, 0)
  assert.equal(otherView.created.length, 0)

  const view = await mount()
  await mountRail(view)
  assert.equal(view.aside.children.length, 1)
  for (const cleanup of view.cleanups) cleanup()
  assert.equal(view.aside.children.length, 0, 'the portal container is removed on unmount')
})
