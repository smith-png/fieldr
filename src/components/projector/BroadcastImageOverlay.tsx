import React, { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import FooterMark from '../layout/FooterMark'
import type { ProjectorImageDisplay } from '../../lib/data/projectorImage'

const OVERLAY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

interface BroadcastImageOverlayProps {
  image: ProjectorImageDisplay | null
  reducedMotion?: boolean
  onImageError?: (id: string) => void
}

interface BroadcastImageSlideProps {
  image: ProjectorImageDisplay
  reducedMotion: boolean
  onImageError?: (id: string) => void
}

const BroadcastImageSlide: React.FC<BroadcastImageSlideProps> = ({
  image,
  reducedMotion,
  onImageError
}) => {
  const [isPortrait, setIsPortrait] = useState(Boolean(image.isPortrait))

  const caption = image.caption?.trim() || ''
  const hasCaption = caption.length > 0
  const useSplitPortraitLayout = isPortrait && hasCaption

  const countdown = useMemo(() => {
    if (image.durationSec === null || image.durationSec <= 0) {
      return null
    }
    const durationMs = image.durationSec * 1000
    const parsedSentAt = Date.parse(image.sentAt)
    const rawElapsedMs = Number.isFinite(parsedSentAt) ? Date.now() - parsedSentAt : 0
    // Guard against cross-device clock skew while still honoring real delivery latency
    const maxTrustSkewMs = Math.min(2000, durationMs * 0.25)
    const clampedElapsedMs =
      rawElapsedMs > 0 && rawElapsedMs <= maxTrustSkewMs ? rawElapsedMs : 0
    const remainingMs = Math.max(100, durationMs - clampedElapsedMs)
    return {
      startScale: remainingMs / durationMs,
      remainingSec: remainingMs / 1000
    }
  }, [image.durationSec, image.sentAt])

  const imageSizingClass = !hasCaption
    ? 'max-h-[88vh] max-w-[90vw]'
    : useSplitPortraitLayout
    ? 'max-h-[58vh] md:max-h-[84vh] max-w-[88vw] md:max-w-[54vw]'
    : 'max-h-[66vh] sm:max-h-[72vh] max-w-[90vw]'

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        transition: {
          duration: reducedMotion ? 0.2 : 0.35,
          ease: OVERLAY_EASE
        }
      }}
      className="absolute inset-0 flex items-center justify-center"
    >
      {/* Ambient blurred backdrop */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{
          opacity: 1,
          transition: {
            duration: reducedMotion ? 0.2 : 0.4,
            ease: OVERLAY_EASE
          }
        }}
        className="absolute inset-0 overflow-hidden"
      >
        <img
          src={image.src}
          alt=""
          decoding="async"
          className="w-full h-full object-cover scale-110 blur-[60px]"
        />
        <div className="absolute inset-0 bg-black/60" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/45" />
      </motion.div>

      {/* Main centered presentation stage */}
      <div
        className={`relative z-10 w-full h-full flex items-center justify-center ${
          hasCaption
            ? 'px-5 sm:px-10 md:px-14 pt-16 pb-10 sm:pt-20 sm:pb-12'
            : 'px-4 sm:px-8 py-8'
        }`}
      >
        <div
          className={
            useSplitPortraitLayout
              ? 'flex flex-col md:flex-row items-center justify-center gap-6 md:gap-12 lg:gap-16 max-w-[90vw]'
              : 'flex flex-col items-center justify-center gap-6 sm:gap-8 max-w-[90vw]'
          }
        >
          {/* Sharp hero image */}
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: {
                duration: reducedMotion ? 0.2 : 0.5,
                ease: OVERLAY_EASE
              }
            }}
            className="relative inline-flex shrink-0 rounded-[28px] overflow-hidden shadow-[0_32px_96px_rgba(0,0,0,0.65)]"
          >
            <img
              src={image.src}
              alt={caption || 'Announcement image'}
              decoding="async"
              onLoad={(e) => {
                const el = e.currentTarget
                if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                  setIsPortrait(el.naturalHeight > el.naturalWidth)
                }
              }}
              onError={() => onImageError?.(image.id)}
              className={`block w-auto h-auto object-contain ${imageSizingClass}`}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[28px] ring-1 ring-inset ring-white/15"
            />
          </motion.div>

          {/* Optional plain-text caption */}
          {hasCaption && (
            <motion.p
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: {
                  duration: reducedMotion ? 0.2 : 0.4,
                  delay: reducedMotion ? 0 : 0.15,
                  ease: OVERLAY_EASE
                }
              }}
              className={`font-syne font-bold text-white leading-[1.12] tracking-tight line-clamp-3 [text-wrap:balance] [text-shadow:0_2px_20px_rgba(0,0,0,0.65)] text-[clamp(1.5rem,5.5vw,2.25rem)] sm:text-[clamp(2rem,4vw,4.5rem)] break-words ${
                useSplitPortraitLayout
                  ? 'text-center md:text-left max-w-[min(88vw,560px)] md:max-w-[36vw]'
                  : 'text-center max-w-[min(88vw,1240px)]'
              }`}
            >
              {caption}
            </motion.p>
          )}
        </div>
      </div>

      {/* Bottom countdown progress line (timed broadcasts only) */}
      {countdown && (
        <div
          aria-hidden="true"
          className="absolute bottom-0 inset-x-0 z-20 h-[3px] sm:h-1 bg-white/10 overflow-hidden"
        >
          <motion.div
            initial={{ scaleX: countdown.startScale }}
            animate={{ scaleX: 0 }}
            transition={{ duration: countdown.remainingSec, ease: 'linear' }}
            className="h-full w-full origin-left bg-accent-bright"
          />
        </div>
      )}
    </motion.div>
  )
}

export const BroadcastImageOverlay: React.FC<BroadcastImageOverlayProps> = ({
  image,
  reducedMotion = false,
  onImageError
}) => {
  return (
    <AnimatePresence>
      {image && (
        <motion.div
          key="projector-broadcast-image-overlay"
          data-theme="dark"
          initial={{ opacity: 0 }}
          animate={{
            opacity: 1,
            transition: {
              duration: reducedMotion ? 0.2 : 0.4,
              ease: OVERLAY_EASE
            }
          }}
          exit={{
            opacity: 0,
            transition: {
              duration: reducedMotion ? 0.2 : 0.3,
              ease: OVERLAY_EASE
            }
          }}
          className="fixed inset-0 z-40 overflow-hidden bg-[#060907] pointer-events-none select-none"
        >
          {/* Quiet top-left brand & label */}
          <div
            aria-hidden="true"
            className="absolute top-5 left-5 sm:top-8 sm:left-10 z-20 flex items-center gap-3"
          >
            <FooterMark size={26} eggEnabled={false} staticOnly={reducedMotion} />
            <span className="font-sans font-medium text-[11px] sm:text-xs uppercase tracking-[0.22em] text-white/65">
              Announcement
            </span>
          </div>

          {/* Synchronized crossfade container for image replacements */}
          <AnimatePresence>
            <BroadcastImageSlide
              key={image.id}
              image={image}
              reducedMotion={reducedMotion}
              onImageError={onImageError}
            />
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
