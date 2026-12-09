import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, X } from '@phosphor-icons/react'
import { AnimatePresence, motion, useMotionValue, useSpring } from 'motion/react'
import type { PublicPlayer } from '../../types'
import { formatAthleteCode } from '../../lib/data/client'
import { prefetchRoute } from '../../lib/queryCache'
import { formatPlayingRoles, formatPoints, getInitials } from '../../lib/utils'
import { PhotoPlaceholder } from '../roster/PhotoPlaceholder'
import { SkeletonBlock } from '../ui/Skeleton'
import {
  CLOSED_STACK_ALL_EDGES,
  DECK_CARD_SIZE_CLASS,
  DECK_CONTROLS_ROW_BASE_CLASS,
  HERO_DECK_STAGE_CLASS,
  SECTION_DECK_STAGE_CLASS
} from './athleteDeckUtils'

export interface AthleteCardBackProps {
  label?: string
  className?: string
  ariaHidden?: boolean
}

export const AthleteCardBack: React.FC<AthleteCardBackProps> = ({
  label,
  className = '',
  ariaHidden
}) => (
  <div
    aria-hidden={ariaHidden}
    className={`athlete-card-back-bg athlete-card-rim athlete-card-back rounded-2xl overflow-hidden flex items-center justify-center ${className}`}
  >
    <div
      aria-hidden="true"
      className="athlete-card-back-lockup relative z-10 w-full flex flex-col items-center justify-center gap-2 pointer-events-none"
    >
      <span className="athlete-card-back-f font-syne font-extrabold syne-display text-[64px] sm:text-[88px] leading-none select-none">
        F
      </span>
    </div>
    {label && (
      <span className="pointer-events-none absolute inset-x-4 bottom-5 z-10 flex justify-center">
        <span className="px-3 py-1 rounded-full border athlete-card-back-pill font-dot text-[10px] sm:text-[11px] uppercase tracking-[0.16em]">
          {label}
        </span>
      </span>
    )}
  </div>
)

export interface AthleteCardProps {
  player: PublicPlayer
  isCenter: boolean
  isFaceUp: boolean
  initialFaceUp?: boolean
  isOpen: boolean
  interactive?: boolean
  sheenTrigger: number
  enableHoverTilt: boolean
  reducedMotion: boolean
  flipDelay?: number
  tabIndex?: number
  buttonRef?: (el: HTMLButtonElement | null) => void
  onSelect: () => void
  onCloseDetails: () => void
}

const TILT_SPRING = { stiffness: 260, damping: 24, mass: 0.5 } as const

export const AthleteCard: React.FC<AthleteCardProps> = React.memo(
  ({
    player,
    isCenter,
    isFaceUp,
    initialFaceUp = false,
    isOpen,
    interactive = true,
    sheenTrigger,
    enableHoverTilt,
    reducedMotion,
    flipDelay = 0,
    tabIndex = 0,
    buttonRef,
    onSelect,
    onCloseDetails
  }) => {
    const thumbSrc = player.photo_thumb_url || ''
    const fullSrc = player.photo_url || ''
    const [failedThumbSrc, setFailedThumbSrc] = useState<string | null>(null)
    const [failedFullSrc, setFailedFullSrc] = useState<string | null>(null)
    const useThumb = Boolean(thumbSrc) && failedThumbSrc !== thumbSrc
    const photoSrc = useThumb
      ? thumbSrc
      : fullSrc && failedFullSrc !== fullSrc
        ? fullSrc
        : ''
    const showPhoto = Boolean(photoSrc)

    const handlePhotoError = () => {
      if (useThumb) {
        setFailedThumbSrc(thumbSrc)
        if (fullSrc === thumbSrc) {
          setFailedFullSrc(fullSrc)
        }
      } else if (fullSrc) {
        setFailedFullSrc(fullSrc)
      }
    }

    const formattedCode = formatAthleteCode(player.athlete_code ?? player.player_code)
    const profileHref = `/players/${player.athlete_code || formattedCode}`

    const rawRotateX = useMotionValue(0)
    const rawRotateY = useMotionValue(0)
    const rawShadowX = useMotionValue(0)
    const rawShadowY = useMotionValue(0)

    const tiltX = useSpring(rawRotateX, TILT_SPRING)
    const tiltY = useSpring(rawRotateY, TILT_SPRING)
    const shadowX = useSpring(rawShadowX, TILT_SPRING)
    const shadowY = useSpring(rawShadowY, TILT_SPRING)

    const resetTilt = useCallback(() => {
      rawRotateX.set(0)
      rawRotateY.set(0)
      rawShadowX.set(0)
      rawShadowY.set(0)
    }, [rawRotateX, rawRotateY, rawShadowX, rawShadowY])

    useEffect(() => {
      if (!enableHoverTilt) {
        resetTilt()
      }
    }, [enableHoverTilt, resetTilt])

    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (!enableHoverTilt || e.pointerType !== 'mouse') return
        const rect = e.currentTarget.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
        rawRotateY.set(nx * 6.5)
        rawRotateX.set(-ny * 5.5)
        rawShadowX.set(-nx * 8)
        rawShadowY.set(-ny * 8)
      },
      [enableHoverTilt, rawRotateX, rawRotateY, rawShadowX, rawShadowY]
    )

    const roleText = formatPlayingRoles(player.playing_role, player.playing_role_2)
    const hasBasePrice =
      typeof player.base_points === 'number' &&
      Number.isFinite(player.base_points) &&
      player.base_points > 0
    const accessibleLabel = `${player.name}, ${player.sport}, ${roleText}`

    return (
      <div
        className="athlete-card-perspective relative w-full aspect-[5/7] select-none"
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
      >
        {/* Subtle depth shadow layer shifted via transform only on desktop hover */}
        {!reducedMotion && (
          <motion.div
            aria-hidden="true"
            style={enableHoverTilt ? { x: shadowX, y: shadowY } : undefined}
            className={`pointer-events-none absolute inset-2 rounded-2xl transition-opacity duration-200 ${
              isCenter ? 'opacity-100 shadow-2xl' : 'opacity-45 shadow-lg'
            }`}
          />
        )}

        {/* 3D tilt + face-down/face-up flip wrapper */}
        <motion.div
          className="athlete-card-3d relative w-full h-full"
          style={enableHoverTilt ? { rotateX: tiltX, rotateY: tiltY } : undefined}
        >
          <motion.div
            className="athlete-card-3d relative w-full h-full"
            initial={reducedMotion || initialFaceUp ? { rotateY: 0 } : { rotateY: 180 }}
            animate={{ rotateY: reducedMotion || isFaceUp ? 0 : 180 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : {
                    type: 'spring',
                    stiffness: 220,
                    damping: 24,
                    delay: isFaceUp && !initialFaceUp ? flipDelay : 0
                  }
            }
          >
            {/* CARD FRONT */}
            <div
              className={`athlete-card-face athlete-card-rim athlete-card-rim-framed absolute inset-0 rounded-2xl overflow-hidden bg-surface transition-colors duration-200 ${
                isCenter && interactive ? 'athlete-card-rim-active' : ''
              }`}
            >
              {/* Primary accessible card trigger */}
              <button
                ref={buttonRef}
                type="button"
                disabled={!interactive}
                tabIndex={interactive ? tabIndex : -1}
                onClick={onSelect}
                aria-label={accessibleLabel}
                aria-expanded={isCenter ? isOpen : undefined}
                className="group relative flex flex-col w-full h-full p-2 sm:p-2.5 text-left rounded-[10px] overflow-hidden bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-inset cursor-pointer disabled:cursor-default"
              >
                {/* Inset portrait photo or silhouette placeholder framed by the flat card surface */}
                <div className="athlete-card-photo-frame relative flex-1 min-h-0 w-full rounded-[6px] overflow-hidden bg-surface-2">
                  <PhotoPlaceholder />
                  {showPhoto ? (
                    <img
                      src={photoSrc}
                      alt=""
                      aria-hidden="true"
                      width={250}
                      height={350}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={handlePhotoError}
                      className="athlete-card-photo relative z-[1] w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="relative z-[1] w-full h-full flex items-center justify-center"
                    >
                      <span className="font-syne font-bold text-4xl text-muted/40 tracking-tight">
                        {getInitials(player.name)}
                      </span>
                    </div>
                  )}

                  {/* Theme-aware top and bottom readability scrims */}
                  <div
                    aria-hidden="true"
                    className="athlete-card-scrim-top pointer-events-none absolute inset-x-0 top-0 h-20 z-[2]"
                  />
                  <div
                    aria-hidden="true"
                    className="athlete-card-scrim-bottom pointer-events-none absolute inset-x-0 bottom-0 h-32 z-[2]"
                  />

                  {/* Top row: Fieldr F tile (left) & academic year (right) */}
                  <div className="athlete-card-top-row pointer-events-none absolute inset-x-2.5 top-2.5 z-[4] flex items-center justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className="athlete-card-badge w-[22px] h-[22px] rounded-[22%] bg-accent text-white font-syne font-extrabold syne-display text-[13px] leading-none flex items-center justify-center shrink-0"
                    >
                      F
                    </span>
                    {player.academic_year && (
                      <span className="athlete-card-year font-sans text-[12px] leading-tight text-muted text-right truncate">
                        {player.academic_year} Year
                      </span>
                    )}
                  </div>

                  {/* Bottom identity block: role, Syne ExtraBold name, muted sport */}
                  <div className="athlete-card-bottom-block pointer-events-none absolute inset-x-3 bottom-2.5 z-[4] flex flex-col items-start text-left gap-0.5">
                    <span
                      title={roleText}
                      className="athlete-card-role font-sans font-medium text-[13px] leading-snug text-points max-w-full truncate"
                    >
                      {roleText}
                    </span>
                    <span className="athlete-card-name font-syne font-extrabold syne-display text-lg sm:text-xl text-text leading-tight tracking-tight line-clamp-2">
                      {player.name}
                    </span>
                    <span className="athlete-card-sport font-sans text-[13px] leading-snug text-muted max-w-full truncate">
                      {player.sport}
                    </span>
                  </div>

                  {/* Subtle 1px inner border in card accent colour at low opacity */}
                  <span
                    aria-hidden="true"
                    className="athlete-card-photo-border pointer-events-none absolute inset-0 rounded-[inherit] z-[5]"
                  />
                </div>

                {/* Footer strip below the photo, separated by a 1px hairline */}
                <div className="athlete-card-footer shrink-0 mt-2 pt-1.5 border-t border-border flex items-center justify-between gap-2 px-0.5">
                  <span className="athlete-card-id font-dot text-[11px] sm:text-[12px] leading-none tracking-[0.08em] text-muted uppercase tabular-nums">
                    #{formattedCode}
                  </span>
                  {hasBasePrice && (
                    <span className="athlete-card-pts font-dot text-[11px] sm:text-[12px] leading-none tracking-[0.08em] text-points uppercase tabular-nums shrink-0">
                      {formatPoints(player.base_points)} PTS
                    </span>
                  )}
                </div>

                {/* Black-and-white foil sheen sweep when card becomes centered */}
                {!reducedMotion && isCenter && isFaceUp && sheenTrigger > 0 && (
                  <span
                    key={sheenTrigger}
                    aria-hidden="true"
                    className="athlete-card-foil pointer-events-none absolute inset-y-0 -left-1/3 w-2/3 z-[6]"
                  />
                )}
              </button>

              {/* Details panel overlay (sibling to button to keep interactive HTML valid) */}
              <AnimatePresence>
                {isCenter && isOpen && (
                  <motion.div
                    role="region"
                    aria-label={`${player.name} details`}
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                    }
                    className="frost-strong absolute inset-0 z-10 rounded-[10px] p-4 flex flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block font-mono text-[11px] font-semibold tracking-[0.14em] text-accent-bright uppercase tabular-nums">
                          #{formattedCode}
                        </span>
                        <h3 className="font-syne font-bold text-lg sm:text-xl text-text leading-tight tracking-tight mt-1 line-clamp-2">
                          {player.name}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={onCloseDetails}
                        aria-label={`Close ${player.name} details`}
                        className="hit-44 relative w-8 h-8 rounded-full bg-surface border border-border text-text hover:border-accent-bright flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright cursor-pointer"
                      >
                        <X size={15} weight="bold" aria-hidden="true" />
                      </button>
                    </div>

                    <dl className="my-auto py-3 border-y border-border space-y-2.5 text-xs">
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="font-dot text-[10px] uppercase tracking-[0.14em] text-muted">
                          Sport
                        </dt>
                        <dd className="font-sans font-medium text-text text-right truncate">
                          {player.sport}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="font-dot text-[10px] uppercase tracking-[0.14em] text-muted">
                          Role
                        </dt>
                        <dd
                          title={roleText}
                          className="font-sans font-medium text-text text-right truncate"
                        >
                          {roleText}
                        </dd>
                      </div>
                      {player.academic_year && (
                        <div className="flex items-baseline justify-between gap-3">
                          <dt className="font-dot text-[10px] uppercase tracking-[0.14em] text-muted">
                            Year
                          </dt>
                          <dd className="font-sans font-medium text-text text-right truncate">
                            {player.academic_year} Year
                          </dd>
                        </div>
                      )}
                    </dl>

                    <Link
                      to={profileHref}
                      onMouseEnter={() => prefetchRoute(profileHref)}
                      onFocus={() => prefetchRoute(profileHref)}
                      onTouchStart={() => prefetchRoute(profileHref)}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-btn-bg text-btn-fg hover:opacity-90 active:scale-[0.985] transition-[opacity,transform] duration-150 motion-reduce:transition-none font-sans font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg whitespace-nowrap"
                    >
                      <span>View full profile</span>
                      <ArrowUpRight size={15} weight="bold" aria-hidden="true" />
                    </Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* CARD BACK */}
            <AthleteCardBack
              ariaHidden
              className="athlete-card-face athlete-card-face-back absolute inset-0"
            />
          </motion.div>
        </motion.div>
      </div>
    )
  }
)

AthleteCard.displayName = 'AthleteCard'

export interface AthleteDeckSkeletonProps {
  variant?: 'section' | 'hero'
  centered?: boolean
}

export const AthleteDeckSkeleton: React.FC<AthleteDeckSkeletonProps> = ({
  variant = 'section',
  centered = false
}) => {
  const isHeroCentered = variant === 'hero' && centered

  return (
    <div aria-busy="true" aria-label="Loading featured athletes deck">
      <div
        className={
          isHeroCentered
            ? 'home-loop-deck-stage relative flex items-center justify-center touch-pan-y'
            : variant === 'hero'
              ? HERO_DECK_STAGE_CLASS
              : SECTION_DECK_STAGE_CLASS
        }
      >
        <div className="flex items-center justify-center">
          <div
            className={`relative ${
              isHeroCentered ? 'home-loop-deck-card aspect-[5/7]' : DECK_CARD_SIZE_CLASS
            }`}
          >
            {CLOSED_STACK_ALL_EDGES.slice()
              .reverse()
              .map((edge, i) => (
                <div
                  key={i}
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(${edge.x}px, ${edge.y}px, 0) rotate(${edge.rotate ?? 0}deg)`,
                    opacity: edge.opacity
                  }}
                  className="athlete-card-rim athlete-card-back athlete-card-back-stack-shadow absolute inset-0 rounded-2xl"
                />
              ))}
            <div className="athlete-card-rim athlete-card-back athlete-card-back-shadow relative w-full h-full rounded-2xl p-5 flex flex-col items-center justify-center gap-5 overflow-hidden">
              <SkeletonBlock className="w-16 h-16 rounded-2xl athlete-card-back-skeleton-block" />
              <SkeletonBlock className="w-24 h-6 rounded-full athlete-card-back-skeleton-block" />
            </div>
          </div>
        </div>

        {variant !== 'hero' && (
          <div aria-hidden="true" className="hidden md:flex flex-col items-start gap-4 pl-6 lg:pl-12">
            <SkeletonBlock className="h-3.5 w-36 rounded-md" />
            <SkeletonBlock className="h-8 lg:h-9 w-64 rounded-xl" />
            <div className="space-y-2 w-full max-w-[34ch]">
              <SkeletonBlock className="h-4 w-full rounded-md" />
              <SkeletonBlock className="h-4 w-4/5 rounded-md" />
            </div>
            <div className="flex flex-wrap gap-2">
              <SkeletonBlock className="h-7 w-16 rounded-full" />
              <SkeletonBlock className="h-7 w-16 rounded-full" />
              <SkeletonBlock className="h-7 w-20 rounded-full" />
            </div>
            <SkeletonBlock className="h-12 w-36 rounded-full" />
          </div>
        )}
      </div>

      <div
        aria-hidden="true"
        className={`${
          isHeroCentered
            ? 'home-loop-deck-controls mt-4 h-11 min-h-[44px] flex items-center gap-4'
            : `${DECK_CONTROLS_ROW_BASE_CLASS} min-h-[44px]`
        } ${variant === 'hero' && !centered ? 'justify-end' : 'justify-center'}`}
      >
        {variant === 'hero' ? (
          <SkeletonBlock className="w-11 h-11 rounded-full shrink-0" />
        ) : (
          <SkeletonBlock className="md:hidden h-11 w-48 rounded-full" />
        )}
      </div>
    </div>
  )
}
