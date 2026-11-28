import { useEffect, useState } from 'react'
import { GraduationCap } from 'lucide-react'

type StudentStatus = {
  ready: boolean
  student: { email: string; name: string } | null
}

const errors: Record<string, string> = {
  'bennett-only': 'Sign in with a Bennett University Microsoft account ending in @bennett.edu.in.',
  denied: 'Microsoft did not complete sign-in. Try again or check with Bennett IT about app access.',
  expired: 'This sign-in attempt expired. Start a new sign-in.',
  unavailable: 'Microsoft sign-in is temporarily unavailable. Try again.',
  unconfigured: 'Microsoft sign-in is awaiting Bennett University setup.',
}

export function StudentLogin() {
  const [status, setStatus] = useState<StudentStatus>()
  const [failed, setFailed] = useState(false)
  const error = new URLSearchParams(window.location.search).get('error') || ''

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/student-auth/status', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Sign-in status unavailable')
      setStatus(await response.json())
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [])

  return <section className="student-login">
    <GraduationCap size={30} aria-hidden="true" />
    <h1>{status?.student ? 'Your Bennett account' : 'Student sign in'}</h1>
    {status?.student ? <>
      {status.student.name && <p>{status.student.name}</p>}
      <p>{status.student.email}</p>
      <div className="student-login-actions">
        <a className="button primary" href="/">Explore Campus Hub</a>
        <form method="post" action="/api/student-auth/logout">
          <button className="button secondary" type="submit">Sign out</button>
        </form>
      </div>
    </> : <>
      <p>Use your <strong>@bennett.edu.in</strong> Microsoft account to get started.</p>
      {error && Object.hasOwn(errors, error) && <p role="alert">{errors[error]}</p>}
      {failed ? <p role="alert">Could not check sign-in availability. Reload this page to retry.</p>
        : status?.ready ? <a className="button primary" href="/api/student-auth/start">Continue with Microsoft</a>
        : <p role="status">{status ? 'Microsoft sign-in will be available after Bennett University configuration.' : 'Checking sign-in availability…'}</p>}
    </>}
  </section>
}
