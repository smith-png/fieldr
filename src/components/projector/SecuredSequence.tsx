import React, { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { User } from '@phosphor-icons/react'
import { formatPlayingRoles } from '../../lib/utils'
import { FitText } from '../ui/FitText'

const BASELINE_DURATION_SECONDS = 5.6

interface SalePriceCountUpProps {
  targetPrice: number
  delayMs: number
  durationMs: number
  reduceMotion: boolean
}

const SalePriceCountUp: React.FC<SalePriceCountUpProps> = ({
  targetPrice,
  delayMs,
  durationMs,
  reduceMotion
}) => {
  const [displayPrice, setDisplayPrice] = useState(reduceMotion ? targetPrice : 0)

  useEffect(() => {
    if (reduceMotion) {
      setDisplayPrice(targetPrice)
      return
    }

    setDisplayPrice(0)
    const safeDuration = Math.max(100, durationMs)
    const safeDelay = Math.max(0, delayMs)
    let rafId = 0

    const delayTimer = setTimeout(() => {
      const startTime = performance.now()
      const step = (now: number) => {
        const elapsed = now - startTime
        const progress = Math.min(elapsed / safeDuration, 1)
        const easeOutQuart = 1 - Math.pow(1 - progress, 4)
        setDisplayPrice(Math.round(targetPrice * easeOutQuart))
        if (progress < 1) {
          rafId = requestAnimationFrame(step)
        }
      }
      rafId = requestAnimationFrame(step)
    }, safeDelay)

    return () => {
      clearTimeout(delayTimer)
      cancelAnimationFrame(rafId)
    }
  }, [targetPrice, delayMs, durationMs, reduceMotion])

  return <>{displayPrice.toLocaleString()}</>
}

export interface SecuredSequenceProps {
  playerName: string
  playerCode: string
  sport: string
  playingRole: string
  playingRole2?: string | null
  academicYearLabel?: string
  photoUrl?: string
  teamName?: string | null
  teamShortCode?: string | null
  teamColor?: string | null
  teamLogoUrl?: string | null
  price: number
  securedDurationSeconds: number
  priceCountupSeconds: number
  reduceMotion?: boolean
}

export const SecuredSequence: React.FC<SecuredSequenceProps> = ({
  playerName,
  playerCode,
  sport,
  playingRole,
  playingRole2,
  academicYearLabel,
  photoUrl,
  teamName,
  teamShortCode,
  teamColor,
  teamLogoUrl,
  price,
  securedDurationSeconds,
  priceCountupSeconds,
  reduceMotion: reduceMotionProp
}) => {
  const systemReducedMotion = Boolean(useReducedMotion())
  const shouldReduceMotion = reduceMotionProp ?? systemReducedMotion

  const clampedDuration = Math.min(15, Math.max(2, Number(securedDurationSeconds) || BASELINE_DURATION_SECONDS))
  const clampedCountup = Math.min(
    clampedDuration,
    Math.min(6, Math.max(0.3, Number(priceCountupSeconds) || 1.8))
  )

  // Scale factor relative to the 5.6s baseline
  const scale = clampedDuration / BASELINE_DURATION_SECONDS
  const accentColor = teamColor || '#10B981'

  // Ensure price count-up starts at the scaled reveal beat (or earlier if count-up is long) so it finishes within clampedDuration
  const scaledRevealDelaySec = 1.15 * scale
  const maxAllowedDelaySec = Math.max(0, clampedDuration - clampedCountup)
  const effectiveCountupDelaySec = Math.min(scaledRevealDelaySec, maxAllowedDelaySec)

  return (
    <div className="w-full py-8 sm:py-12 flex flex-col items-center justify-center relative overflow-hidden rounded-[32px]">
      {/* 1. Buying Team Colour Wash / Wipe Across Screen */}
      {shouldReduceMotion ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.16 }}
          transition={{ duration: 0.6 * scale }}
          className="fixed inset-0 pointer-events-none z-0"
          style={{ backgroundColor: `color-mix(in srgb, ${accentColor} 35%, transparent)` }}
        />
      ) : (
        <>
          <motion.div
            initial={{ x: '-105%', opacity: 0.85 }}
            animate={{ x: '105%', opacity: 0 }}
            transition={{ duration: 1.35 * scale, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 pointer-events-none z-20"
            style={{
              background: `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${accentColor} 65%, transparent) 50%, transparent 100%)`
            }}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 0.18, scale: 1 }}
            transition={{ duration: 1.1 * scale, ease: 'easeOut' }}
            className="fixed inset-0 pointer-events-none z-0"
            style={{
              backgroundColor: `color-mix(in srgb, ${accentColor} 30%, transparent)`
            }}
          />
        </>
      )}

      {/* 2. Thin Light Sweep & Soft Accent Line in Team Colour */}
      {!shouldReduceMotion && (
        <>
          <motion.div
            initial={{ x: '-140%', skewX: -20, opacity: 0 }}
            animate={{ x: '220%', skewX: -20, opacity: [0, 0.65, 0] }}
            transition={{
              duration: 1.6 * scale,
              delay: 0.55 * scale,
              ease: [0.22, 1, 0.36, 1]
            }}
            className="absolute inset-y-0 w-32 pointer-events-none z-20"
            style={{
              background: `linear-gradient(90deg, transparent, color-mix(in srgb, ${accentColor} 45%, transparent), rgba(255,255,255,0.4), transparent)`
            }}
          />
          <motion.div
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 0.75 }}
            transition={{
              duration: 0.9 * scale,
              delay: 0.25 * scale,
              ease: [0.16, 1, 0.3, 1]
            }}
            className="w-full max-w-5xl h-1 rounded-full mb-8 origin-center"
            style={{ backgroundColor: accentColor }}
          />
        </>
      )}

      {/* Main Sequence Content Container */}
      <div
        className="w-full max-w-6xl bg-surface border-[1.5px] rounded-[32px] p-8 sm:p-10 relative z-10 overflow-hidden"
        style={{
          borderColor: `color-mix(in srgb, ${accentColor} 45%, transparent)`
        }}
      >
        {/* Subtle Inset Accent Pill Inside Stage */}
        <motion.div
          initial={shouldReduceMotion ? { opacity: 0 } : { scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{
            duration: 0.8 * scale,
            delay: 0.3 * scale,
            ease: [0.16, 1, 0.3, 1]
          }}
          className="w-24 h-1.5 rounded-full mb-6 mx-auto lg:mx-0 origin-left"
          style={{ backgroundColor: accentColor }}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* 3. Player Photo & Name with Depth Effect */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left min-w-0">
            <div className="relative mb-6">
              {/* Depth Offset Frame */}
              <motion.div
                initial={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.88, x: 0, y: 0 }
                }
                animate={
                  shouldReduceMotion
                    ? { opacity: 0.35 }
                    : { opacity: 0.35, scale: 1.03, x: 12, y: 12 }
                }
                transition={{
                  duration: 0.75 * scale,
                  delay: 0.35 * scale,
                  ease: [0.16, 1, 0.3, 1]
                }}
                className="absolute inset-0 rounded-[24px] pointer-events-none"
                style={{ backgroundColor: accentColor }}
              />

              <motion.div
                initial={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.86, y: 24 }
                }
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{
                  duration: 0.7 * scale,
                  delay: 0.25 * scale,
                  ease: [0.16, 1, 0.3, 1]
                }}
                className="w-60 h-72 sm:w-72 sm:h-88 rounded-[24px] bg-surface-2 overflow-hidden relative z-10 flex items-center justify-center"
              >
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={playerName}
                    width={288}
                    height={352}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User size={88} weight="regular" className="text-muted" />
                )}
              </motion.div>
            </div>

            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.55 * scale,
                delay: 0.45 * scale,
                ease: [0.16, 1, 0.3, 1]
              }}
              className="flex flex-col items-center lg:items-start gap-2.5 w-full min-w-0"
            >
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-2 font-mono text-xs sm:text-sm font-semibold text-accent-bright tabular-nums">
                  #{playerCode}
                </span>
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-2 text-xs sm:text-sm font-medium text-text">
                  {sport}
                </span>
                {(() => {
                  const roleText = formatPlayingRoles(playingRole, playingRole2)
                  return (
                    <span
                      title={roleText}
                      className="inline-flex items-center max-w-full px-3 py-1 rounded-full bg-surface-2 text-xs sm:text-sm font-medium text-muted"
                    >
                      <span className="truncate">{roleText}</span>
                    </span>
                  )
                })()}
              </div>
              <FitText
                as="h2"
                maxLines={2}
                minFontPx={22}
                stepPx={2}
                className="w-full font-syne font-semibold text-4xl sm:text-5xl text-text tracking-tight leading-tight"
              >
                {playerName}
              </FitText>
              {academicYearLabel && (
                <div className="text-sm sm:text-base font-medium text-muted">{academicYearLabel}</div>
              )}
            </motion.div>
          </div>

          {/* 4. Large "SECURED" Word Settle + Team Logo & Name + 5. Price Count-Up */}
          <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left gap-6 min-w-0">
            {/* Large SECURED Stamp */}
            <motion.div
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 1.32, y: -18 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{
                duration: 0.5 * scale,
                delay: 0.7 * scale,
                ease: [0.16, 1, 0.3, 1]
              }}
              className="inline-flex items-center px-7 py-2.5 rounded-full border-[1.5px]"
              style={{
                borderColor: `color-mix(in srgb, ${accentColor} 45%, transparent)`,
                backgroundColor: `color-mix(in srgb, ${accentColor} 14%, var(--surface-2))`
              }}
            >
              <span
                className="font-syne font-extrabold text-4xl sm:text-6xl md:text-7xl tracking-tight uppercase"
                style={{ color: accentColor }}
              >
                SECURED
              </span>
            </motion.div>

            {/* Buying Team Logo & Name */}
            {teamName && (
              <motion.div
                initial={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 18, scale: 0.96 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.55 * scale,
                  delay: 1.0 * scale,
                  ease: [0.16, 1, 0.3, 1]
                }}
                className="flex flex-col sm:flex-row items-center gap-5 p-5 sm:p-6 rounded-[24px] bg-surface-2 w-full"
              >
                <div
                  className="w-20 h-20 rounded-[28%] flex items-center justify-center font-syne font-extrabold text-2xl text-white overflow-hidden shrink-0"
                  style={{ backgroundColor: accentColor }}
                >
                  {teamLogoUrl ? (
                    <img
                      src={teamLogoUrl}
                      alt={teamName}
                      width={80}
                      height={80}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{teamShortCode || 'TM'}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0 w-full">
                  <span className="text-xs sm:text-sm font-medium text-muted block">
                    Team
                  </span>
                  <FitText
                    as="h3"
                    maxLines={2}
                    minFontPx={20}
                    stepPx={2}
                    className="w-full font-syne font-semibold text-3xl sm:text-4xl md:text-5xl text-text tracking-tight leading-tight"
                  >
                    {teamName}
                  </FitText>
                </div>
              </motion.div>
            )}

            {/* Final Sale Price Count-Up from 0 */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45 * scale, delay: effectiveCountupDelaySec }}
              className="rounded-[24px] bg-surface-2 px-6 py-4 sm:px-7 sm:py-5 w-full sm:w-auto"
            >
              <span className="text-xs sm:text-sm font-medium text-muted block mb-1">
                Winning bid
              </span>
              <div className="flex items-baseline justify-center lg:justify-start gap-3">
                <span
                  className="font-mono font-bold text-6xl sm:text-7xl md:text-8xl tabular-nums leading-none"
                  style={{ color: accentColor }}
                >
                  <SalePriceCountUp
                    targetPrice={price}
                    delayMs={Math.round(effectiveCountupDelaySec * 1000)}
                    durationMs={Math.round(clampedCountup * 1000)}
                    reduceMotion={shouldReduceMotion}
                  />
                </span>
                <span className="font-mono text-2xl sm:text-3xl font-bold text-muted">
                  PTS
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  )
}
