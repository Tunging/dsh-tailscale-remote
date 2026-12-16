/**
 * Host half of the Tailscale remote-access plugin.
 *
 * A loopback-only gateway proxies the running DSH Web UI and rewrites the
 * browser-facing Host/Origin to a stable loopback authority so DSH's normal
 * browser authentication accepts requests arriving through Tailscale Serve.
 * The plugin then publishes that gateway on the node's MagicDNS name with
 * `tailscale serve --https=<port>`.
 */
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer, request as requestHttp } from 'node:http'
import { request as requestHttps } from 'node:https'
import { promisify } from 'node:util'
import QRCode from 'qrcode'

export const name = 'tailscale-remote'
export const inject = ['webServer', 'connection']

const DEFAULTS = Object.freeze({
  gatewayPort: 38999,
  servePort: 8443,
  refreshSeconds: 10,
})
const STATUS_PATH = '/tailscale-remote/status'
const REFRESH_PATH = '/tailscale-remote/refresh'
const LOOPBACK_ADDRESS = '127.0.0.1'
const COMMAND_TIMEOUT_MS = 15000
const SERVE_REGISTRY = Symbol.for('@tunging/dsh-tailscale-remote.serve-registry')
const QR_OPTIONS = Object.freeze({
  type: 'svg',
  errorCorrectionLevel: 'M',
  margin: 4,
  width: 512,
  color: { dark: '#111111', light: '#ffffff' },
})

const execFileAsync = promisify(execFile)

/** Read an integer port from raw configuration, rejecting unusable values. */
function readPort(value, fallback) {
  const candidate = value === undefined || value === null ? fallback : Number(value)
  if (!Number.isInteger(candidate) || candidate < 1 || candidate > 65535) {
    throw new Error(`tailscale-remote: port must be an integer from 1 to 65535, got ${JSON.stringify(value)}`)
  }
  return candidate
}

/** Validate the small, intentionally schema-free configuration surface. */
function readConfig(raw) {
  const source = raw !== null && typeof raw === 'object' ? raw : {}
  const refresh = source.refreshSeconds === undefined ? DEFAULTS.refreshSeconds : Number(source.refreshSeconds)
  if (!Number.isFinite(refresh) || refresh < 2) {
    throw new Error(`tailscale-remote: refreshSeconds must be at least 2, got ${JSON.stringify(source.refreshSeconds)}`)
  }
  return {
    gatewayPort: readPort(source.gatewayPort, DEFAULTS.gatewayPort),
    servePort: readPort(source.servePort, DEFAULTS.servePort),
    refreshSeconds: refresh,
    tailscaleBin: typeof source.tailscaleBin === 'string' && source.tailscaleBin.trim() !== ''
      ? source.tailscaleBin.trim()
      : undefined,
  }
}

function text(value) {
  if (typeof value === 'string') return value
  if (Buffer.isBuffer(value)) return value.toString('utf8')
  if (value === undefined || value === null) return ''
  return String(value)
}

function clip(value, limit = 2000) {
  const result = text(value).trim()
  return result.length > limit ? `${result.slice(0, limit)}…` : result
}

function errorMessage(error) {
  if (error instanceof Error) return clip(error.message)
  return clip(error)
}

/** Prefer the bundled macOS CLI in a GUI process without a shell PATH. */
function resolveTailscaleBin(configured) {
  if (configured !== undefined) return configured
  const candidates = []
  if (process.platform === 'darwin') {
    candidates.push('/Applications/Tailscale.app/Contents/MacOS/Tailscale')
  }
  if (process.platform === 'win32') {
    candidates.push('C:\\Program Files\\Tailscale\\tailscale.exe')
  }
  candidates.push('/usr/local/bin/tailscale', '/opt/homebrew/bin/tailscale', '/usr/bin/tailscale')
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate)) return candidate
    } catch {
      // Ignore an unreadable candidate and keep looking.
    }
  }
  return 'tailscale'
}

async function runTailscale(bin, args) {
  // Launch through a POSIX shell: on macOS, spawning the Tailscale app's
  // executable directly from the Electron Node host makes its CLI wrapper
  // try (and fail) to start the GUI. `$0`/`"$@"` preserves the exact argv
  // without shell interpolation.
  const command = process.platform === 'win32' ? bin : '/bin/sh'
  const commandArgs = process.platform === 'win32'
    ? args
    : ['-c', 'exec "$0" "$@"', bin, ...args]
  try {
    const result = await execFileAsync(command, commandArgs, {
      env: process.env,
      timeout: COMMAND_TIMEOUT_MS,
      maxBuffer: 2 * 1024 * 1024,
      windowsHide: true,
    })
    return { ok: true, stdout: text(result.stdout), stderr: text(result.stderr) }
  } catch (error) {
    return {
      ok: false,
      notFound: error?.code === 'ENOENT',
      code: typeof error?.code === 'string' ? error.code : undefined,
      stdout: text(error?.stdout),
      stderr: text(error?.stderr),
      message: clip(error?.stderr || error?.stdout || error?.message || error),
    }
  }
}

function parseJson(value) {
  const source = text(value).trim()
  if (source === '') return {}
  return JSON.parse(source)
}

function sameProxy(left, right) {
  try {
    const a = new URL(left)
    const b = new URL(right)
    return a.protocol === b.protocol
      && a.host === b.host
      && a.pathname.replace(/\/+$/u, '') === b.pathname.replace(/\/+$/u, '')
  } catch {
    return false
  }
}

/**
 * Classify the Serve port as free, already ours, or owned by something else.
 * Refuse to overwrite a different service's handler or another host's port.
 */
function inspectServe(serveJson, dnsName, servePort, gatewayTarget) {
  const web = serveJson !== null && typeof serveJson === 'object'
    && serveJson.Web !== null && typeof serveJson.Web === 'object'
    ? serveJson.Web
    : {}
  const tcp = serveJson !== null && typeof serveJson === 'object'
    && serveJson.TCP !== null && typeof serveJson.TCP === 'object'
    ? serveJson.TCP
    : {}
  const wanted = `${dnsName}:${servePort}`.toLowerCase()
  const keys = Object.keys(web)
  const key = keys.find(candidate => candidate.toLowerCase() === wanted)
  const samePortKeys = keys.filter(candidate => candidate.toLowerCase().endsWith(`:${servePort}`))

  if (key !== undefined) {
    if (samePortKeys.length > 1) {
      return { kind: 'conflict', detail: `Tailscale Serve port ${servePort} is assigned to multiple hosts.` }
    }
    const handlers = web[key]?.Handlers
    if (handlers === null || typeof handlers !== 'object') {
      return { kind: 'conflict', detail: `Tailscale Serve port ${servePort} has an unrecognized configuration.` }
    }
    const handlerKeys = Object.keys(handlers)
    if (handlerKeys.length === 1 && handlerKeys[0] === '/') {
      const proxy = handlers['/']?.Proxy
      if (typeof proxy === 'string' && sameProxy(proxy, gatewayTarget)) return { kind: 'ours' }
      return {
        kind: 'conflict',
        detail: `Tailscale Serve port ${servePort} currently proxies to ${clip(proxy ?? 'an unrecognized handler', 300)}.`,
      }
    }
    return { kind: 'conflict', detail: `Tailscale Serve port ${servePort} has handlers other than the root path.` }
  }

  if (samePortKeys.length > 0) {
    return { kind: 'conflict', detail: `Tailscale Serve port ${servePort} is already assigned to ${samePortKeys[0]}.` }
  }
  if (Object.prototype.hasOwnProperty.call(tcp, String(servePort))) {
    return { kind: 'conflict', detail: `Tailscale Serve port ${servePort} is already reserved.` }
  }
  return { kind: 'missing' }
}

function publicBaseUrlFor(dnsName, servePort) {
  const url = new URL('https://example.invalid/')
  url.hostname = dnsName
  if (servePort !== 443) url.port = String(servePort)
  return url.href
}

function writeJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

function writeText(res, status, value) {
  res.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'text/plain; charset=utf-8',
    'content-length': Buffer.byteLength(value),
  })
  res.end(value)
}

function serveRegistry() {
  const existing = globalThis[SERVE_REGISTRY]
  if (existing instanceof Map) return existing
  const created = new Map()
  globalThis[SERVE_REGISTRY] = created
  return created
}

function claimServePort(servePort, instanceId) {
  const registry = serveRegistry()
  let slot = registry.get(servePort)
  if (slot === undefined) {
    slot = { instances: new Set(), timer: undefined }
    registry.set(servePort, slot)
  }
  if (slot.timer !== undefined) {
    clearTimeout(slot.timer)
    slot.timer = undefined
  }
  slot.instances.add(instanceId)
}

function releaseServePort(servePort, instanceId, cleanup) {
  const registry = serveRegistry()
  const slot = registry.get(servePort)
  if (slot === undefined) return
  slot.instances.delete(instanceId)
  if (slot.instances.size > 0) return
  if (slot.timer !== undefined) clearTimeout(slot.timer)
  slot.timer = setTimeout(() => {
    const latest = registry.get(servePort)
    if (latest !== slot || latest.instances.size > 0) return
    registry.delete(servePort)
    void cleanup().catch((error) => {
      console.warn(`[tailscale-remote] could not remove the Tailscale Serve mapping: ${errorMessage(error)}`)
    })
  }, 1500)
  slot.timer.unref?.()
}

/** Remove our Serve mapping only when it still points at this gateway. */
async function removeServeMapping(bin, servePort, gatewayTarget) {
  const status = await runTailscale(bin, ['serve', 'status', '--json'])
  if (!status.ok) throw new Error(status.message || 'tailscale serve status failed')
  let parsed
  try {
    parsed = parseJson(status.stdout)
  } catch (error) {
    throw new Error(`could not read tailscale serve status: ${errorMessage(error)}`)
  }
  const web = parsed !== null && typeof parsed === 'object' && parsed.Web !== null && typeof parsed.Web === 'object'
    ? parsed.Web
    : {}
  const entries = Object.entries(web).filter(([key]) => key.toLowerCase().endsWith(`:${servePort}`))
  if (entries.length !== 1) return
  const [, entry] = entries[0]
  const handlers = entry?.Handlers
  if (handlers === null || typeof handlers !== 'object') return
  const keys = Object.keys(handlers)
  const root = keys.length === 1 && keys[0] === '/' ? handlers['/'] : undefined
  if (root === undefined || typeof root.Proxy !== 'string' || !sameProxy(root.Proxy, gatewayTarget)) return
  const off = await runTailscale(bin, ['serve', `--https=${servePort}`, 'off'])
  if (!off.ok) throw new Error(off.message || 'tailscale serve off failed')
}

/**
 * Start the gateway, manage the Serve mapping, and publish UI state.
 * @param ctx - Cordis context with webServer and connection.
 * @param rawConfig - optional gatewayPort, servePort, refreshSeconds, tailscaleBin.
 */
export function apply(ctx, rawConfig) {
  const config = readConfig(rawConfig)
  const bin = resolveTailscaleBin(config.tailscaleBin)
  const gatewayTarget = `http://${LOOPBACK_ADDRESS}:${config.gatewayPort}`
  const stableHost = `${LOOPBACK_ADDRESS}:${config.gatewayPort}`
  const stableOrigin = `http://${stableHost}`
  const instanceId = randomUUID()
  const refreshInterval = config.refreshSeconds * 1000

  const initialState = {
    phase: 'starting',
    gatewayPort: config.gatewayPort,
    servePort: config.servePort,
    dnsName: null,
    tailnetName: null,
    publicBaseUrl: null,
    url: null,
    qrSvg: null,
    qrError: null,
    error: null,
    updatedAt: null,
  }

  let state = initialState
  let allowedOrigin
  let disposed = false
  let refreshPromise
  let refreshTimer
  let gateway
  let gatewayPromise
  let qrCache

  function makeState(phase, extra = {}) {
    return {
      phase,
      gatewayPort: config.gatewayPort,
      servePort: config.servePort,
      dnsName: extra.dnsName ?? null,
      tailnetName: extra.tailnetName ?? null,
      publicBaseUrl: extra.publicBaseUrl ?? null,
      url: extra.url ?? null,
      qrSvg: extra.qrSvg ?? null,
      qrError: extra.qrError ?? null,
      error: extra.error ?? null,
      updatedAt: new Date().toISOString(),
    }
  }

  function publish(next) {
    state = next
    allowedOrigin = next.phase === 'ready' && next.publicBaseUrl !== null
      ? new URL(next.publicBaseUrl).origin
      : undefined
  }

  function snapshot() {
    return { ...state }
  }

  async function makeQr(url) {
    if (url === null) return { svg: null, error: null }
    if (qrCache?.url === url) return qrCache
    try {
      const svg = await QRCode.toString(url, QR_OPTIONS)
      qrCache = { url, svg, error: null }
    } catch (error) {
      qrCache = { url, svg: null, error: errorMessage(error) }
    }
    return qrCache
  }

  function upstreamTarget() {
    return new URL(ctx.webServer.getOrigin())
  }

  function requestFor(protocol) {
    return protocol === 'https:' ? requestHttps : requestHttp
  }

  function rejectSocket(socket, status, message) {
    if (socket.destroyed) return
    const body = `${message}\n`
    try {
      socket.end(
        `HTTP/1.1 ${status} ${status === 403 ? 'Forbidden' : 'Bad Gateway'}\r\n`
        + 'content-type: text/plain; charset=utf-8\r\n'
        + `content-length: ${Buffer.byteLength(body)}\r\n`
        + 'connection: close\r\n'
        + '\r\n'
        + body,
      )
    } catch {
      socket.destroy()
    }
  }

  function isLoginNavigation(req) {
    if (req.method !== 'GET' || typeof req.url !== 'string') return false
    const pathname = req.url.split('?', 1)[0]
    return pathname === '/' || pathname === '/index.html'
  }

  function requestAllowed(req) {
    // A login link may be opened from an external app or page, so its
    // top-level document navigation can carry Sec-Fetch-Site: cross-site.
    // DSH authenticates that index request with its launch token/cookie.
    // Every other cross-site request (API, status, upgrade, POST, ...) is
    // refused before the Host/Origin rewrite can hide its origin from DSH.
    if (req.headers['sec-fetch-site'] === 'cross-site' && !isLoginNavigation(req)) return false
    const origin = req.headers.origin
    return origin === undefined || origin === allowedOrigin
  }

  function handleRequest(req, res) {
    try {
      if (!requestAllowed(req)) {
        writeText(res, 403, 'forbidden\n')
        return
      }
      const target = upstreamTarget()
      const headers = { ...req.headers, host: stableHost }
      if (req.headers.origin !== undefined) headers.origin = stableOrigin
      const upstream = requestFor(target.protocol)({
        hostname: target.hostname,
        port: target.port || undefined,
        method: req.method,
        path: req.url,
        headers,
      })
      upstream.on('response', (response) => {
        const responseHeaders = { ...response.headers }
        delete responseHeaders.connection
        delete responseHeaders['keep-alive']
        const status = response.statusCode ?? 502
        if (response.statusMessage !== undefined) {
          res.writeHead(status, response.statusMessage, responseHeaders)
        } else {
          res.writeHead(status, responseHeaders)
        }
        response.pipe(res)
        response.on('error', () => { res.destroy() })
      })
      upstream.on('error', (error) => {
        if (!disposed) console.warn(`[tailscale-remote] upstream request failed: ${errorMessage(error)}`)
        if (!res.headersSent) writeText(res, 502, 'bad gateway\n')
        else res.destroy()
      })
      req.on('aborted', () => { upstream.destroy() })
      res.on('close', () => {
        if (!res.writableEnded) upstream.destroy()
      })
      req.pipe(upstream)
    } catch (error) {
      if (!disposed) console.warn(`[tailscale-remote] request failed: ${errorMessage(error)}`)
      if (!res.headersSent) writeText(res, 502, 'bad gateway\n')
      else res.destroy()
    }
  }

  function handleUpgrade(req, socket, head) {
    try {
      if (!requestAllowed(req)) {
        rejectSocket(socket, 403, 'forbidden')
        return
      }
      const target = upstreamTarget()
      const headers = { ...req.headers, host: stableHost }
      if (req.headers.origin !== undefined) headers.origin = stableOrigin
      const upstream = requestFor(target.protocol)({
        hostname: target.hostname,
        port: target.port || undefined,
        method: req.method,
        path: req.url,
        headers,
        agent: false,
      })
      upstream.on('upgrade', (response, upstreamSocket, upstreamHead) => {
        const status = response.statusCode ?? 101
        let headText = `HTTP/1.1 ${status} ${response.statusMessage ?? 'Switching Protocols'}\r\n`
        for (let i = 0; i < response.rawHeaders.length; i += 2) {
          headText += `${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}\r\n`
        }
        socket.write(`${headText}\r\n`)
        if (upstreamHead.length > 0) socket.write(upstreamHead)
        if (head.length > 0) upstreamSocket.write(head)
        socket.setNoDelay(true)
        upstreamSocket.setNoDelay(true)
        socket.pipe(upstreamSocket)
        upstreamSocket.pipe(socket)
        const close = () => {
          if (!socket.destroyed) socket.destroy()
          if (!upstreamSocket.destroyed) upstreamSocket.destroy()
        }
        socket.once('error', close)
        upstreamSocket.once('error', close)
        socket.once('close', close)
        upstreamSocket.once('close', close)
      })
      upstream.on('response', (response) => {
        const status = response.statusCode ?? 502
        let headText = `HTTP/1.1 ${status} ${response.statusMessage ?? 'Bad Gateway'}\r\n`
        for (let i = 0; i < response.rawHeaders.length; i += 2) {
          headText += `${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}\r\n`
        }
        socket.write(`${headText}\r\n`)
        response.pipe(socket)
        response.on('error', () => { socket.destroy() })
      })
      upstream.on('error', () => { rejectSocket(socket, 502, 'bad gateway') })
      upstream.end()
    } catch (error) {
      rejectSocket(socket, 502, 'bad gateway')
      if (!disposed) console.warn(`[tailscale-remote] upgrade failed: ${errorMessage(error)}`)
    }
  }

  async function startGateway() {
    if (disposed) return 'disposed'
    if (gateway?.listening) return null
    if (gateway !== undefined) {
      try {
        gateway.closeAllConnections?.()
        gateway.close()
      } catch {
        // The old listener may already be closed.
      }
      gateway = undefined
    }
    const candidate = createServer(handleRequest)
    candidate.on('upgrade', handleUpgrade)
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          candidate.off('listening', onListening)
          reject(error)
        }
        const onListening = () => {
          candidate.off('error', onError)
          resolve()
        }
        candidate.once('error', onError)
        candidate.once('listening', onListening)
        candidate.listen(config.gatewayPort, LOOPBACK_ADDRESS)
      })
    } catch (error) {
      try {
        candidate.close()
      } catch {
        // The failed listener is already closed.
      }
      return errorMessage(error)
    }
    if (disposed) {
      try {
        candidate.closeAllConnections?.()
        candidate.close()
      } catch {
        // Ignore a listener closed during shutdown.
      }
      return 'disposed'
    }
    candidate.on('error', (error) => {
      if (!disposed) console.warn(`[tailscale-remote] gateway error: ${errorMessage(error)}`)
      if (gateway === candidate) gateway = undefined
      try {
        candidate.closeAllConnections?.()
        candidate.close()
      } catch {
        // Ignore a listener that already closed.
      }
    })
    gateway = candidate
    return null
  }

  function ensureGateway() {
    if (gateway?.listening) return Promise.resolve(null)
    if (gatewayPromise !== undefined) return gatewayPromise
    const attempt = startGateway()
    gatewayPromise = attempt
    const settle = () => {
      if (gatewayPromise === attempt) gatewayPromise = undefined
    }
    void attempt.then(settle, settle)
    return attempt
  }

  async function refreshState() {
    if (refreshPromise !== undefined) return refreshPromise
    refreshPromise = (async () => {
      if (disposed) return

      const gatewayError = await ensureGateway()
      if (disposed) return
      if (gatewayError !== null) {
        publish(makeState('gateway-error', { error: gatewayError }))
        return
      }

      const statusResult = await runTailscale(bin, ['status', '--json'])
      if (disposed) return
      if (!statusResult.ok) {
        publish(makeState('tailscale-unavailable', { error: statusResult.message }))
        return
      }
      let statusJson
      try {
        statusJson = parseJson(statusResult.stdout)
      } catch (error) {
        publish(makeState('tailscale-unavailable', {
          error: `could not read tailscale status: ${errorMessage(error)}`,
        }))
        return
      }
      const backend = typeof statusJson?.BackendState === 'string' ? statusJson.BackendState : ''
      const rawDnsName = typeof statusJson?.Self?.DNSName === 'string' ? statusJson.Self.DNSName : ''
      const dnsName = rawDnsName.replace(/\.$/u, '').toLowerCase()
      const tailnetName = typeof statusJson?.CurrentTailnet?.Name === 'string'
        && statusJson.CurrentTailnet.Name.trim() !== ''
        ? statusJson.CurrentTailnet.Name.trim()
        : null
      if (backend !== 'Running' || dnsName === '') {
        publish(makeState('tailscale-stopped', {
          dnsName: dnsName !== '' ? dnsName : null,
          tailnetName,
        }))
        return
      }

      const serveResult = await runTailscale(bin, ['serve', 'status', '--json'])
      if (disposed) return
      if (!serveResult.ok) {
        publish(makeState('serve-error', { dnsName, tailnetName, error: serveResult.message }))
        return
      }
      let serveJson
      try {
        serveJson = parseJson(serveResult.stdout)
      } catch (error) {
        publish(makeState('serve-error', {
          dnsName,
          tailnetName,
          error: `could not read tailscale serve status: ${errorMessage(error)}`,
        }))
        return
      }

      let inspection = inspectServe(serveJson, dnsName, config.servePort, gatewayTarget)
      if (inspection.kind === 'conflict') {
        publish(makeState('serve-conflict', { dnsName, tailnetName, error: inspection.detail }))
        return
      }
      if (inspection.kind === 'missing') {
        const add = await runTailscale(bin, [
          'serve',
          '--bg',
          '--yes',
          `--https=${config.servePort}`,
          gatewayTarget,
        ])
        if (disposed) return
        if (!add.ok) {
          publish(makeState('serve-error', { dnsName, tailnetName, error: add.message }))
          return
        }
        const after = await runTailscale(bin, ['serve', 'status', '--json'])
        if (disposed) return
        if (!after.ok) {
          publish(makeState('serve-error', { dnsName, tailnetName, error: after.message }))
          return
        }
        try {
          inspection = inspectServe(parseJson(after.stdout), dnsName, config.servePort, gatewayTarget)
        } catch (error) {
          publish(makeState('serve-error', {
            dnsName,
            tailnetName,
            error: `could not verify the Tailscale Serve mapping: ${errorMessage(error)}`,
          }))
          return
        }
        if (inspection.kind !== 'ours') {
          publish(makeState('serve-error', {
            dnsName,
            tailnetName,
            error: inspection.kind === 'conflict'
              ? inspection.detail
              : 'Tailscale Serve did not report the new proxy mapping.',
          }))
          return
        }
      }

      const publicBaseUrl = publicBaseUrlFor(dnsName, config.servePort)
      let url
      try {
        url = ctx.connection.authenticatedUrl(publicBaseUrl)
      } catch (error) {
        publish(makeState('serve-error', {
          dnsName,
          tailnetName,
          error: `could not create the login link: ${errorMessage(error)}`,
        }))
        return
      }
      if (disposed) return
      const qr = await makeQr(url)
      if (disposed) return
      publish(makeState('ready', {
        dnsName,
        tailnetName,
        publicBaseUrl,
        url,
        qrSvg: qr.svg,
        qrError: qr.error,
      }))
    })().catch((error) => {
      if (!disposed) {
        publish(makeState('serve-error', { error: errorMessage(error) }))
      }
    }).finally(() => {
      refreshPromise = undefined
    })
    return refreshPromise
  }

  function authorized(req, res) {
    const admission = ctx.connection.admit(req)
    if ('rejection' in admission) {
      writeText(res, admission.rejection, admission.rejection === 401 ? 'unauthorized\n' : 'forbidden\n')
      return false
    }
    return true
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: STATUS_PATH,
    handler: (req, res) => {
      if (req.method !== 'GET') {
        res.writeHead(405, { allow: 'GET' })
        res.end()
        return
      }
      if (!authorized(req, res)) return
      writeJson(res, 200, snapshot())
    },
  }), 'tailscale-remote: status route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: REFRESH_PATH,
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        res.writeHead(405, { allow: 'POST' })
        res.end()
        return
      }
      if (!authorized(req, res)) return
      await refreshState()
      if (!disposed) writeJson(res, 200, snapshot())
    },
  }), 'tailscale-remote: refresh route')

  ctx.effect(() => {
    claimServePort(config.servePort, instanceId)
    void refreshState()
    refreshTimer = setInterval(() => {
      void refreshState()
    }, refreshInterval)
    refreshTimer.unref?.()
    return () => {
      disposed = true
      if (refreshTimer !== undefined) clearInterval(refreshTimer)
      refreshTimer = undefined
      if (gateway !== undefined) {
        try {
          gateway.closeAllConnections?.()
          gateway.close()
        } catch {
          // The gateway may already be closed.
        }
        gateway = undefined
      }
      gatewayPromise = undefined
      releaseServePort(config.servePort, instanceId, () =>
        removeServeMapping(bin, config.servePort, gatewayTarget))
    }
  }, 'tailscale-remote: lifecycle')
}
