import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStudentAuth } from './student-auth.mjs'

const origin = 'https://campus.example'
const env = {
  SYNC_ORIGIN: origin,
  STUDENT_ENTRA_TENANT_ID: '11111111-1111-4111-8111-111111111111',
  STUDENT_ENTRA_CLIENT_ID: '22222222-2222-4222-8222-222222222222',
  STUDENT_ENTRA_CLIENT_SECRET: 'test client secret',
  STUDENT_SESSION_KEY: 'test signing key at least 32 characters',
}

async function request(auth, action, { method = 'GET', headers = {}, params = {} } = {}) {
  const response = { headers: {} }
  await auth.handle({ method, headers }, {
    setHeader(name, value) { response.headers[name] = value },
    writeHead(status, values) { response.status = status; Object.assign(response.headers, values) },
    end(body) { if (body) response.body = JSON.parse(body) },
  }, action, new URLSearchParams(params))
  return response
}

test('student sign-in requires a Bennett member and matching browser state', async t => {
  const auth = createStudentAuth(env)
  const start = await request(auth, 'start')
  const microsoft = new URL(start.headers.Location)
  const state = microsoft.searchParams.get('state')
  const flow = start.headers['Set-Cookie'].split(';')[0]
  assert.match(microsoft.pathname, new RegExp(env.STUDENT_ENTRA_TENANT_ID))
  assert.equal(microsoft.searchParams.get('code_challenge_method'), 'S256')
  assert.equal(microsoft.searchParams.get('scope'), 'https://graph.microsoft.com/User.Read')
  assert.match(start.headers['Set-Cookie'], /HttpOnly; SameSite=Lax; Max-Age=600; Secure/)
  assert.match((await request(auth, 'callback', {params: {state, code:'fake'}})).headers.Location, /expired/)
  assert.equal((await request(auth, 'status', {headers: {cookie: flow.replace('student_flow=', 'student=')}})).body.student, null)

  let mail = 'student@other.edu.in'
  let userType = 'Member'
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/token')) {
      assert.ok(options.body.get('code_verifier'))
      return Response.json({ access_token: 'test graph token' })
    }
    assert.match(url, /^https:\/\/graph\.microsoft\.com\/v1\.0\/me/)
    return Response.json({ id: env.STUDENT_ENTRA_CLIENT_ID, displayName: 'Bennett Student', mail, userType })
  })
  const callback = () => request(auth, 'callback', {headers: {cookie: flow}, params: {state, code:'fake'}})
  assert.match((await callback()).headers.Location, /bennett-only/)
  mail = 'student@BENNETT.EDU.IN'
  userType = 'Guest'
  assert.match((await callback()).headers.Location, /bennett-only/)
  userType = 'Member'
  const success = await callback()
  assert.equal(success.headers.Location, '/student-login/')
  const cookie = success.headers['Set-Cookie'][1].split(';')[0]
  assert.equal((await request(auth, 'status', {headers: {cookie}})).body.student.email, 'student@bennett.edu.in')
  assert.equal((await request(auth, 'logout', {method:'POST', headers: {cookie, origin:'https://foreign.example'}})).status, 403)
  assert.match((await request(auth, 'logout', {method:'POST', headers: {cookie, origin}})).headers['Set-Cookie'][0], /Max-Age=0/)
})
