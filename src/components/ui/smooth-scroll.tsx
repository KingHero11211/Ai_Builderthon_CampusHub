'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ReactLenis, type LenisRef } from 'lenis/react'
import 'lenis/dist/lenis.css'

const options = { lerp: 0.12 }

export function SmoothScroll({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false)
  const lenis = useRef<LenisRef>(null)

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: no-preference)')
    const update = () => setEnabled(preference.matches)
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const intro = document.querySelector<HTMLElement>('.home-scroll-intro')
    const header = document.querySelector<HTMLElement>('.site-header')
    const home = intro?.parentElement
    if (!intro || !header || !home) return

    const updateInset = () => {
      // On a short viewport, let the entire intro scroll into view before it sticks.
      const inset = Math.min(header.offsetHeight, window.innerHeight - intro.offsetHeight)
      intro.style.setProperty('--home-scroll-inset', inset + 'px')
      home.style.setProperty('--home-anchor-inset', (header.offsetHeight + 12) + 'px')
    }
    const releaseScroll = (event: MouseEvent) => {
      const link = event.target instanceof Element && event.target.closest('a[href^="#"]')
      if (!link) return
      // Hand in-page navigation back to the browser, even during wheel inertia.
      const engine = lenis.current?.lenis
      engine?.stop()
      engine?.start()
    }

    const observer = new ResizeObserver(updateInset)
    observer.observe(intro)
    observer.observe(header)
    window.addEventListener('resize', updateInset)
    document.addEventListener('click', releaseScroll, true)
    updateInset()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateInset)
      document.removeEventListener('click', releaseScroll, true)
      intro.style.removeProperty('--home-scroll-inset')
      home.style.removeProperty('--home-anchor-inset')
    }
  }, [])

  return <>
    {enabled && <ReactLenis ref={lenis} root options={options} />}
    {children}
  </>
}
