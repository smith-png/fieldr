import { logError } from '../../lib/logger'
import React, { useEffect, useRef, useState } from 'react'
import { getCreditsPeople } from '../../lib/data/credits'
import { hasDataChanged, publicCache } from '../../lib/publicCache'
import type { CreditPerson } from '../../types'
import { MAX_CORE_PEOPLE } from '../../lib/creditsConfig'
import { groupCredits } from '../../lib/creditsGroups'
import { SkeletonReveal } from '../ui'

function getPersonInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export const CreditAvatar: React.FC<{
  name: string
  photoUrl?: string | null
  className?: string
  initialsClassName?: string
}> = ({ name, photoUrl, className = '', initialsClassName = 'text-xl' }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const cleanUrl = photoUrl?.trim() || ''
  const showImage = Boolean(cleanUrl) && failedUrl !== cleanUrl

  return (
    <div
      className={`bg-surface-2 border border-border overflow-hidden flex items-center justify-center relative select-none ${className}`}
    >
      {showImage ? (
        <img
          src={cleanUrl}
          alt={name}
          width={320}
          height={336}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(cleanUrl)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className={`font-syne font-bold text-muted tracking-tight uppercase ${initialsClassName}`}
        >
          {getPersonInitials(name)}
        </span>
      )}
    </div>
  )
}

/** Fades and lifts its children in once they scroll into view. Shows instantly with reduced motion. */
const Reveal: React.FC<{
  index?: number
  className?: string
  children: React.ReactNode
}> = ({ index = 0, className = '', children }) => {
  const ref = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${Math.min(index, 8) * 70}ms` }}
      className={`credits-reveal ${shown ? 'credits-reveal-in' : ''} ${className}`}
    >
      {children}
    </div>
  )
}

const SectionHeading: React.FC<{
  number: string
  title: string
  action?: React.ReactNode
}> = ({ number, title, action }) => (
  <Reveal>
    <div className="flex items-center gap-3 pb-3 border-b border-border">
      <span className="font-dot text-[11px] uppercase tracking-[0.18em] text-accent-bright">
        {number}
      </span>
      <h2 className="font-syne font-semibold text-xl text-text tracking-tight flex-1 min-w-0">
        {title}
      </h2>
      {action}
    </div>
  </Reveal>
)

function renderCore(list: CreditPerson[]): React.ReactNode {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
      {list.map((person, index) => (
        <Reveal key={person.id} index={index % 3}>
          <article className="h-full bg-surface border border-border rounded-[20px] p-2.5 pb-4 flex flex-col min-w-0">
            <CreditAvatar
              name={person.name}
              photoUrl={person.photo_url}
              className="w-full aspect-[10/11] rounded-[14px]"
              initialsClassName="text-5xl sm:text-6xl opacity-40"
            />
            <h3 className="font-syne font-semibold text-base text-text tracking-tight leading-tight mt-3 px-0.5 break-words [text-wrap:balance]">
              {person.name}
            </h3>
            {person.role && (
              <span className="self-start mt-1.5 mx-0.5 inline-flex max-w-full px-2.5 py-0.5 rounded-full border border-accent-bright/35 bg-accent-bright/10 text-[11px] font-sans font-medium text-accent-bright leading-snug break-words">
                {person.role}
              </span>
            )}
          </article>
        </Reveal>
      ))}
    </div>
  )
}

function renderOrganizers(list: CreditPerson[]): React.ReactNode {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {list.map((person, index) => (
        <Reveal key={person.id} index={index % 4}>
          <article className="h-full bg-surface border border-border rounded-2xl p-2 flex flex-col gap-2 min-w-0">
            <CreditAvatar
              name={person.name}
              photoUrl={person.photo_url}
              className="w-full aspect-square rounded-xl"
              initialsClassName="text-3xl opacity-40"
            />
            <div className="px-0.5 pb-1 min-w-0">
              <h3 className="font-syne font-semibold text-[13px] text-text leading-tight break-words">
                {person.name}
              </h3>
              {person.role && (
                <p className="font-dot text-[9px] uppercase tracking-[0.12em] text-muted mt-1 break-words">
                  {person.role}
                </p>
              )}
            </div>
          </article>
        </Reveal>
      ))}
    </div>
  )
}

function renderContributors(list: CreditPerson[]): React.ReactNode {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-2 gap-y-5">
      {list.map((person, index) => (
        <Reveal key={person.id} index={index % 6}>
          <div className="flex flex-col items-center gap-1.5 text-center min-w-0">
            <CreditAvatar
              name={person.name}
              photoUrl={person.photo_url}
              className="w-full max-w-16 aspect-square rounded-full"
              initialsClassName="text-lg opacity-40"
            />
            <span className="font-syne font-medium text-[11px] text-text leading-tight break-words [text-wrap:balance] w-full">
              {person.name}
            </span>
          </div>
        </Reveal>
      ))}
    </div>
  )
}

interface CreditsSectionProps {
  /** Hide the in-card "Credits" heading when the page already has its own title. */
  showHeading?: boolean
  /** Rendered in the header row (for example an export button) once people have loaded. */
  renderAction?: (people: CreditPerson[]) => React.ReactNode
  /** Rendered next to each non-empty section heading (core, organizers, contributors). */
  renderSectionAction?: (
    section: 'core' | 'organizers' | 'contributors',
    people: CreditPerson[]
  ) => React.ReactNode
  /** Shown while loading. Defaults to nothing. */
  loadingFallback?: React.ReactNode
  /** Shown when loading finished and nobody is listed. Defaults to nothing. */
  emptyFallback?: React.ReactNode
  className?: string
}

export const CreditsSection: React.FC<CreditsSectionProps> = ({
  showHeading = true,
  renderAction,
  renderSectionAction,
  loadingFallback = null,
  emptyFallback = null,
  className = 'mt-8'
}) => {
  const [people, setPeople] = useState<CreditPerson[]>(
    publicCache.creditsPeople.loaded ? publicCache.creditsPeople.value : []
  )
  const [loaded, setLoaded] = useState<boolean>(publicCache.creditsPeople.loaded)

  useEffect(() => {
    let mounted = true
    getCreditsPeople()
      .then((rows) => {
        const prev = publicCache.creditsPeople.value
        const wasLoaded = publicCache.creditsPeople.loaded
        const changed = !wasLoaded || hasDataChanged(prev, rows)
        publicCache.creditsPeople = { loaded: true, value: rows }
        if (mounted) {
          if (changed) {
            setPeople(rows)
          }
          setLoaded(true)
        }
      })
      .catch((err) => {
        logError('Failed to load credits:', err)
        if (mounted && !publicCache.creditsPeople.loaded) {
          setPeople([])
          setLoaded(true)
        }
      })

    return () => {
      mounted = false
    }
  }, [])

  const groups = groupCredits(people)
  const corePeople = groups.core.slice(0, MAX_CORE_PEOPLE)
  const organizers = groups.organizers
  const contributors = groups.contributors

  const hasCredits =
    corePeople.length > 0 || organizers.length > 0 || contributors.length > 0
  const visiblePeople = [...corePeople, ...organizers, ...contributors]
  const action = renderAction ? renderAction(visiblePeople) : null

  const blocks: Array<{
    key: 'core' | 'organizers' | 'contributors'
    title: string
    list: CreditPerson[]
    body: React.ReactNode
  }> = []
  if (corePeople.length > 0) {
    blocks.push({ key: 'core', title: 'Core team', list: corePeople, body: renderCore(corePeople) })
  }
  if (organizers.length > 0) {
    blocks.push({
      key: 'organizers',
      title: 'Tournament Organizers',
      list: organizers,
      body: renderOrganizers(organizers)
    })
  }
  if (contributors.length > 0) {
    blocks.push({
      key: 'contributors',
      title: 'Contributors',
      list: contributors,
      body: renderContributors(contributors)
    })
  }

  return (
    <SkeletonReveal isLoading={!loaded} skeleton={loadingFallback}>
      {!hasCredits ? (
        <>{emptyFallback}</>
      ) : (
        <section
          aria-labelledby={showHeading ? 'credits-section-heading' : undefined}
          aria-label={showHeading ? undefined : 'Credits'}
          className={`${className} space-y-14 min-w-0`}
        >
          {(showHeading || action) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {showHeading ? (
                <h2
                  id="credits-section-heading"
                  className="font-syne font-semibold text-xl text-text tracking-tight"
                >
                  Credits
                </h2>
              ) : (
                <span />
              )}
              {action}
            </div>
          )}

          {blocks.map((block, index) => (
            <div key={block.key} className="space-y-5">
              <SectionHeading
                number={String(index + 1).padStart(2, '0')}
                title={block.title}
                action={renderSectionAction?.(block.key, visiblePeople)}
              />
              {block.body}
            </div>
          ))}
        </section>
      )}
    </SkeletonReveal>
  )
}
