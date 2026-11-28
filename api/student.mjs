import { createStudentAuth } from '../server/student-auth.mjs'

const auth = createStudentAuth()

export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const action = url.pathname.startsWith('/api/student-auth/')
    ? url.pathname.slice('/api/student-auth/'.length)
    : req.query?.action
  return auth.handle(req, res, action, url.searchParams)
}
