"use client"

import { useEffect, useId, useState } from 'react'
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react'
import useMeasure from 'react-use-measure'
import { cn } from '@/lib/utils'

export type Logo = {
  src: string
  alt: string
  width?: number
  height?: number
}

export function LogoMarquee({ logos, className }: { logos: readonly Logo[]; className?: string }) {
  const titleId = useId()
  const trackId = useId()
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [measure, { width }] = useMeasure()
  const offset = useMotionValue(0)
  const reducedMotion = useReducedMotion()
  const canLoop = logos.length > 1
  const [animation, setAnimation] = useState<ReturnType<typeof animate>>()

  useEffect(() => {
    if (!canLoop || reducedMotion || !width) {
      offset.set(0)
      return
    }

    const controls = animate(offset, [-width, 0], { duration: 80, ease: 'linear', repeat: Infinity })
    setAnimation(controls)
    return () => controls.stop()
  }, [canLoop, offset, reducedMotion, width])

  useEffect(() => {
    if (!animation) return
    animation.speed = hovered ? 80 / 25 : 1
    if (paused) animation.pause()
    else animation.play()
  }, [animation, hovered, paused])

  if (!logos.length) return null

  return (
    <section className={cn('club-logo-marquee', className)} aria-labelledby={titleId}>
      <div className="club-logo-toolbar">
        <h2 id={titleId}>Bennett clubs</h2>
        <div className="club-logo-actions">
          {canLoop && !reducedMotion && <button type="button" aria-controls={trackId} onClick={() => setPaused(value => !value)}>
            {paused ? 'Play animation' : 'Pause animation'}
          </button>}
          <a href="/organizers/">Browse clubs <span aria-hidden="true">↗</span></a>
        </div>
      </div>
      <div className="club-logo-window">
        <motion.div id={trackId} className="club-logo-track" data-loop={canLoop} style={{ x: offset }}
          onHoverStart={() => setHovered(true)} onHoverEnd={() => setHovered(false)}>
          {Array.from({ length: canLoop ? 2 : 1 }, (_, index) => (
            <ul className="club-logo-group" ref={index === 0 ? measure : undefined} key={index} aria-hidden={index === 1 ? true : undefined}>
              {logos.map(logo => (
                <li className="club-logo-card" key={logo.src}>
                  <img src={logo.src} alt="" width={logo.width} height={logo.height} loading="lazy" decoding="async" />
                  <span>{logo.alt}</span>
                </li>
              ))}
            </ul>
          ))}
        </motion.div>
      </div>
    </section>
  )
}

export default LogoMarquee
