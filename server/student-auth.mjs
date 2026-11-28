import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const domain = /^[^@\s]+@bennett\.edu\.in$/i
const guid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const page = '/student-login/'
const route = '/api/student-auth/'
const microsoftScopes = 'https://graph.microsoft.com/User.Read'
const transactionSeconds = 600
const sessionSeconds = 8 * 60 * 60
const random = () => randomBytes(32).toString('base64url')

function cookieValue(req, name) {
  return req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(name + '='))?.slice(name.length + 1)
}

export function createStudentAuth(env = process.env) {
  const tenant = env.STUDENT_ENTRA_TENANT_ID
  const client = env.STUDENT_ENTRA_CLIENT_ID
  const secret = env.STUDENT_ENTRA_CLIENT_SECRET
  const signingKey = env.STUDENT_SESSION_KEY
  const origin = env.SYNC_ORIGIN || (env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL : 'http://localhost:5173')
  const secure = origin.startsWith('https://')
  const ready = Boolean(guid.test(tenant || '') && guid.test(client || '') && secret && signingKey?.length >= 32 &&
    (secure || /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)))
  const issuer = 'https://login.microsoftonline.com/' + tenant + '/oauth2/v2.0'
  const callback = origin + route + 'callback'
  const sessionName = secure ? '__Host-bennett_student' : 'bennett_student'
  const flowName = secure ? '__Host-bennett_student_flow' : 'bennett_student_flow'

  const sign = (name, value) => createHmac('sha256', signingKey).update(name + '.' + value).digest()
  const signed = (name, data, seconds) => {
    const payload = Buffer.from(JSON.stringify({ ...data, expires: Date.now() + seconds * 1000 })).toString('base64url')
    return payload + '.' + sign(name, payload).toString('base64url')
  }
  function read(req, name) {
    const [payload, signature, extra] = (cookieValue(req, name) || '').split('.')
    if (!payload || !signature || extra !== undefined || payload.length > 3500) return
    const expected = sign(name, payload)
    const actual = Buffer.from(signature, 'base64url')
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url'))
      if (data.expires > Date.now()) return data
    } catch {}
  }
  const cookie = (name, value, seconds) =>
    name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + seconds + (secure ? '; Secure' : '')

  async function handle(req, res, action, params) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    const redirect = location => {
      res.writeHead(303, { Location: location })
      res.end()
    }
    const fail = code => redirect(page + '?error=' + code)

    if (action === 'status' && req.method === 'GET') {
      const session = ready && read(req, sessionName)
      return json(200, { ready, student: session ? { email: session.email, name: session.name } : null })
    }
    if (action === 'logout' && req.method === 'POST') {
      if (req.headers.origin !== origin) return json(403, { error: 'Invalid request origin.' })
      res.setHeader('Set-Cookie', [cookie(sessionName, '', 0), cookie(flowName, '', 0)])
      return redirect(page)
    }
    if (req.method !== 'GET' || !['start', 'callback'].includes(action)) return json(404, { error: 'Unknown student login action.' })
    if (!ready) return fail('unconfigured')

    if (action === 'start') {
      const state = random()
      const verifier = random()
      res.setHeader('Set-Cookie', cookie(flowName, signed(flowName, { state, verifier }, transactionSeconds), transactionSeconds))
      const query = new URLSearchParams({
        client_id: client, redirect_uri: callback, response_type: 'code', response_mode: 'query',
        scope: microsoftScopes, state, prompt: 'select_account',
        code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
      })
      return redirect(issuer + '/authorize?' + query)
    }

    const transaction = read(req, flowName)
    res.setHeader('Set-Cookie', cookie(flowName, '', 0))
    if (!transaction?.state || params.get('state') !== transaction.state) return fail('expired')
    if (params.has('error') || !params.get('code')) return fail('denied')
    try {
      const tokenResponse = await fetch(issuer + '/token', {
        method: 'POST',
        body: new URLSearchParams({
          client_id: client, client_secret: secret, grant_type: 'authorization_code',
          code: params.get('code'), redirect_uri: callback, code_verifier: transaction.verifier,
          scope: microsoftScopes,
        }),
        signal: AbortSignal.timeout(12000), redirect: 'error',
      })
      if (!tokenResponse.ok) return fail('denied')
      const { access_token: token } = await tokenResponse.json()
      if (typeof token !== 'string' || !token) return fail('unavailable')
      const profileResponse = await fetch('https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userType', {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(12000), redirect: 'error',
      })
      if (!profileResponse.ok) return fail('unavailable')
      const profile = await profileResponse.json()
      if (profile.userType !== 'Member' || !guid.test(profile.id || '') || typeof profile.mail !== 'string' ||
          profile.mail.length > 254 || !domain.test(profile.mail)) return fail('bennett-only')
      const session = signed(sessionName, {
        id: profile.id, tenant, email: profile.mail.toLowerCase(),
        name: typeof profile.displayName === 'string' ? profile.displayName.slice(0, 120) : '',
      }, sessionSeconds)
      res.setHeader('Set-Cookie', [cookie(flowName, '', 0), cookie(sessionName, session, sessionSeconds)])
      return redirect(page)
    } catch {
      return fail('unavailable')
    }
  }

  return {
    handle,
    middleware(req, res, next) {
      const url = new URL(req.url, 'http://localhost')
      if (!url.pathname.startsWith(route)) return next()
      return handle(req, res, url.pathname.slice(route.length), url.searchParams)
    },
  }
}
