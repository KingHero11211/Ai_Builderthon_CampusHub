"use client"

import { useId, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowDown, Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'

type MarqueeImage = string | { src: string; label: string }

interface AnimatedMarqueeHeroProps {
  tagline: string
  title: ReactNode
  description: string
  ctaText: string
  ctaHref?: string
  secondaryLink?: { href: string; label: string }
  images: readonly MarqueeImage[]
  feature?: ReactNode
  className?: string
}

export function AnimatedMarqueeHero({
  tagline, title, description, ctaText, ctaHref = '#opportunities', secondaryLink, images, feature, className,
}: AnimatedMarqueeHeroProps) {
  const titleId = useId()
  const reducedMotion = useReducedMotion()

  return (
    <section className={cn('marquee-hero relative overflow-hidden text-center', className)} aria-labelledby={titleId}>
      <motion.div
        className="marquee-copy relative mx-auto flex max-w-3xl flex-col items-center px-4"
        initial={reducedMotion ? false : { opacity: 0.75, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
      >
        <p className="marquee-tagline">{tagline}</p>
        <h1 id={titleId}>{title}</h1>
        <p className="marquee-description">{description}</p>
        <div className="marquee-actions flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <motion.a className="button hero-primary" href={ctaHref}
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}>
            {ctaText} <ArrowDown size={17} aria-hidden="true" />
          </motion.a>
          {secondaryLink && <a className="hero-secondary" href={secondaryLink.href}>{secondaryLink.label}</a>}
        </div>
      </motion.div>
      {feature}
      {images.length > 0 && <ClubMarquee images={images} />}
    </section>
  )
}

export function ClubMarquee({ images }: { images: readonly MarqueeImage[] }) {
  const stripId = useId()
  const [paused, setPaused] = useState(false)
  const canLoop = images.length > 1

  return (
      <div className="marquee-gallery">
        <div className="marquee-toolbar flex items-center justify-between">
          <h2>Bennett clubs</h2>
          {canLoop && <button className="marquee-toggle" type="button" aria-controls={stripId}
            onClick={() => setPaused(value => !value)}>
            {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
            {paused ? 'Play' : 'Pause'}
          </button>}
        </div>
        <div className="marquee-window" id={stripId} tabIndex={0} role="region" aria-label="Club images">
          <div className={cn('marquee-track flex w-max', canLoop && 'marquee-loop', paused && 'marquee-paused')}>
            {(canLoop ? [false, true] : [false]).map(copy =>
              <ul className="marquee-group flex" key={String(copy)} aria-hidden={copy || undefined}>
                {images.map((image, index) => {
                  const src = typeof image === 'string' ? image : image.src
                  const label = typeof image === 'string' ? undefined : image.label
                  return <li className="marquee-card" key={src + index}>
                    <div className="marquee-card-art">
                      <img src={src} alt={copy || label ? '' : 'Club showcase ' + (index + 1)}
                        loading="lazy" decoding="async" onError={event => { event.currentTarget.hidden = true }} />
                      {label && <span aria-hidden="true">{label.slice(0, 2).toUpperCase()}</span>}
                    </div>
                    {label && <span className="marquee-card-label">{label}</span>}
                  </li>
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
  )
}
