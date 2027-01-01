/**
 * Version check for a locally linked plugin.
 *
 * The Plugins page's own version rail only lists versions for bundles the
 * profile installed from the registry. This helper asks the npm registry for
 * the latest published version of a package so a linked development copy can
 * still tell its user whether it matches the latest release.
 */

/** Registries asked in order; the second is npm's mainland mirror. */
export const DEFAULT_REGISTRIES = Object.freeze([
  'https://registry.npmjs.org',
  'https://registry.npmmirror.com',
])

const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

function parseVersion(version) {
  if (typeof version !== 'string') return null
  const match = VERSION_PATTERN.exec(version.trim())
  if (match === null) return null
  return {
    parts: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] === undefined ? null : match[4].split('.'),
  }
}

/**
 * Compare two semantic versions.
 * @param left - one semantic version.
 * @param right - the other semantic version.
 * @returns -1, 0, or 1, or null when either side is not a semantic version.
 */
export function compareVersions(left, right) {
  const a = parseVersion(left)
  const b = parseVersion(right)
  if (a === null || b === null) return null
  for (let index = 0; index < 3; index += 1) {
    if (a.parts[index] !== b.parts[index]) return a.parts[index] < b.parts[index] ? -1 : 1
  }
  if (a.prerelease === null || b.prerelease === null) {
    if (a.prerelease === b.prerelease) return 0
    return a.prerelease === null ? 1 : -1
  }
  const length = Math.max(a.prerelease.length, b.prerelease.length)
  for (let index = 0; index < length; index += 1) {
    const x = a.prerelease[index]
    const y = b.prerelease[index]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const numericX = /^\d+$/.test(x)
    const numericY = /^\d+$/.test(y)
    if (numericX && numericY) return Number(x) < Number(y) ? -1 : 1
    if (numericX !== numericY) return numericX ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

/** The check status for an installed and a published version. */
export function versionStatus(current, latest) {
  const order = compareVersions(current, latest)
  if (order === null) return 'unknown'
  if (order === 0) return 'up-to-date'
  return order < 0 ? 'update-available' : 'ahead'
}

function packagePath(name) {
  return name.startsWith('@') ? name.replace('/', '%2F') : encodeURIComponent(name)
}

function timeoutSignal(timeoutMs) {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(timeoutMs)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  if (typeof timer.unref === 'function') timer.unref()
  return controller.signal
}

/**
 * Read the `latest` dist-tag from the first registry that answers.
 * @param name - npm package name.
 * @param options - optional registries, fetch implementation, and timeout.
 * @returns `{ status: 'ok', latest, registry }`, `{ status: 'unpublished' }`, or `{ status: 'unreachable' }`.
 */
export async function fetchLatestVersion(name, options = {}) {
  const registries = options.registries ?? DEFAULT_REGISTRIES
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? 8_000
  let sawNotFound = false
  for (const registry of registries) {
    const base = registry.replace(/\/+$/, '')
    try {
      const response = await fetchImpl(`${base}/${packagePath(name)}/latest`, {
        headers: { accept: 'application/json' },
        redirect: 'follow',
        signal: timeoutSignal(timeoutMs),
      })
      if (response.status === 404) {
        sawNotFound = true
        continue
      }
      if (!response.ok) continue
      const body = await response.json()
      if (body === null || typeof body !== 'object' || typeof body.version !== 'string' || body.version.trim() === '') continue
      return { status: 'ok', latest: body.version.trim(), registry: base }
    } catch {
      // An unreachable registry falls through to the next one.
    }
  }
  return sawNotFound ? { status: 'unpublished' } : { status: 'unreachable' }
}

/**
 * Build a cached probe for one package. `refresh` bypasses the cached answer.
 * Concurrent callers share one in-flight registry read. The installed version
 * may be a function so a linked checkout that bumps its manifest while the Host
 * keeps running is compared using the version on disk, not the loaded one.
 * @param options - package name, installed version (or a reader), repository URL, and test seams.
 * @returns `(refresh?: boolean) => Promise<object>` returning the check payload.
 */
export function createVersionProbe(options) {
  const { name, repository, cacheTtlMs = 5 * 60_000, now = () => Date.now() } = options
  const readCurrent = typeof options.current === 'function' ? options.current : () => options.current
  let cached = null
  let inflight = null
  const npmUrl = `https://www.npmjs.com/package/${name}`
  const baseRepository = typeof repository === 'string' ? repository.replace(/\/+$/, '') : null
  const payload = (result, checkedAt) => {
    const current = readCurrent()
    const latest = result.status === 'ok' ? result.latest : null
    const status = result.status === 'ok' ? versionStatus(current, latest) : result.status
    return {
      name,
      current,
      latest,
      status,
      registry: result.status === 'ok' ? result.registry : null,
      npmUrl,
      releaseUrl: baseRepository === null
        ? null
        : status === 'update-available' ? `${baseRepository}/releases/tag/v${latest}` : `${baseRepository}/releases/latest`,
      checkedAt,
    }
  }
  return async function probe(refresh = false) {
    if (!refresh && cached !== null && now() - cached.at < cacheTtlMs) {
      return readCurrent() === cached.payload.current ? cached.payload : payload(cached.result, cached.checkedAt)
    }
    if (inflight === null) {
      inflight = fetchLatestVersion(name, options).then((result) => {
        const checkedAt = now()
        const next = payload(result, checkedAt)
        if (result.status === 'ok') cached = { at: checkedAt, result, checkedAt, payload: next }
        return next
      }).finally(() => { inflight = null })
    }
    return inflight
  }
}
