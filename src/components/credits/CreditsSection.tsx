import { logError } from '../../lib/logger'
import React, { useEffect, useState } from 'react'
import { getCreditsPeople } from '../../lib/data/credits'
import { hasDataChanged, publicCache } from '../../lib/publicCache'
import type { CreditPerson } from '../../types'
import { MAX_CORE_PEOPLE } from '../../lib/creditsConfig'
import { groupCredits } from '../../lib/creditsGroups'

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

function renderTiles(list: CreditPerson[]): React.ReactNode {
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {list.map((person) => (
        <div
          key={person.id}
          className="w-[calc(50%_-_0.375rem)] md:w-[calc((100%_-_1.5rem)/3)] lg:w-[calc((100%_-_2.25rem)/4)] bg-bg border border-border rounded-2xl px-3 py-4 flex flex-col items-center text-center gap-2.5 min-w-0"
        >
          <CreditAvatar
            name={person.name}
            photoUrl={person.photo_url}
            className="w-14 h-14 rounded-full shrink-0"
            initialsClassName="text-base"
          />
          <div className="min-w-0 w-full">
            <div className="font-syne font-bold text-sm text-text tracking-tight leading-snug break-words [text-wrap:balance]">
              {person.name}
            </div>
            {person.role && (
              <div className="text-xs font-sans font-normal text-muted leading-snug mt-0.5 break-words [text-wrap:balance]">
                {person.role}
              </div>
            )}
          </div>
        </div>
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

  if (!loaded) return <>{loadingFallback}</>
  if (corePeople.length === 0 && organizers.length === 0 && contributors.length === 0) return <>{emptyFallback}</>

  const visiblePeople = [...corePeople, ...organizers, ...contributors]
  const action = renderAction ? renderAction(visiblePeople) : null

  return (
    <section
      aria-labelledby={showHeading ? 'credits-section-heading' : undefined}
      aria-label={showHeading ? undefined : 'Credits'}
      className={`${className} bg-surface border border-border rounded-3xl p-6 sm:p-8 space-y-8 min-w-0`}
    >
      {(showHeading || action) && (
        <div className="pb-5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          {showHeading ? (
            <h2
              id="credits-section-heading"
              className="font-syne font-bold text-xl text-text tracking-tight"
            >
              Credits
            </h2>
          ) : (
            <span />
          )}
          {action}
        </div>
      )}

      {corePeople.length > 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-syne font-bold text-lg text-text tracking-tight">Core team</h3>
            {renderSectionAction?.('core', visiblePeople)}
          </div>
          <div className="flex flex-wrap justify-center gap-5">
            {corePeople.map((person) => (
              <div
                key={person.id}
                className="w-full sm:w-[calc(50%_-_0.625rem)] lg:w-[calc((100%_-_2.5rem)/3)] bg-bg border border-border rounded-3xl p-5 sm:p-6 flex flex-col items-center text-center gap-4 min-w-0"
              >
                <CreditAvatar
                  name={person.name}
                  photoUrl={person.photo_url}
                  className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl shrink-0"
                  initialsClassName="text-3xl sm:text-4xl"
                />

                <div className="flex flex-col items-center gap-2 flex-1 min-w-0 w-full">
                  <h3 className="font-syne font-bold text-lg text-text tracking-tight leading-snug break-words [text-wrap:balance] max-w-full">
                    {person.name}
                  </h3>
                  {person.role && (
                    <span className="inline-flex max-w-full px-3 py-1 rounded-full border border-accent-bright/30 bg-accent-bright/10 text-xs font-sans font-medium text-accent-bright leading-snug break-words">
                      {person.role}
                    </span>
                  )}
                  {person.description && (
                    <p className="text-xs sm:text-sm font-sans font-light text-muted leading-relaxed mt-1 whitespace-pre-wrap">
                      {person.description}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {organizers.length > 0 && (
        <div
          className={`space-y-4 ${corePeople.length > 0 ? 'pt-2 border-t border-border' : ''}`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-3 ${
              corePeople.length > 0 ? 'pt-4' : ''
            }`}
          >
            <h3 className="font-syne font-bold text-lg text-text tracking-tight">
              Tournament Organizers
            </h3>
            {renderSectionAction?.('organizers', visiblePeople)}
          </div>
          {renderTiles(organizers)}
        </div>
      )}

      {contributors.length > 0 && (
        <div
          className={`space-y-4 ${
            corePeople.length > 0 || organizers.length > 0 ? 'pt-2 border-t border-border' : ''
          }`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-3 ${
              corePeople.length > 0 || organizers.length > 0 ? 'pt-4' : ''
            }`}
          >
            <h3 className="font-syne font-bold text-lg text-text tracking-tight">
              Contributors
            </h3>
            {renderSectionAction?.('contributors', visiblePeople)}
          </div>
          {renderTiles(contributors)}
        </div>
      )}
    </section>
  )
}
