import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Headset, Phone, WhatsappLogo } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { SiteFooter } from '../../components/layout/SiteFooter'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_BTN_PRIMARY,
  PUBLIC_BTN_SECONDARY,
  PUBLIC_MAIN_NARROW,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE
} from '../../components/public/publicStyles'
import { EmptyState, ErrorState, SkeletonText } from '../../components/ui'
import {
  formatSupportTelHref,
  formatSupportWhatsAppHref,
  listSupportContacts
} from '../../lib/data/support'
import { getErrorMessage } from '../../lib/errors'
import { prefetchRoute } from '../../lib/queryCache'
import type { SupportContact } from '../../types'

export const SupportPage: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [contacts, setContacts] = useState<SupportContact[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const isMountedRef = useRef(true)
  const latestReqIdRef = useRef(0)
  const lastReturnFetchAtRef = useRef(0)

  const fetchContacts = useCallback(async (options?: { showLoading?: boolean }) => {
    const reqId = ++latestReqIdRef.current
    if (options?.showLoading) {
      setIsLoading(true)
    }
    setLoadError(null)

    try {
      const rows = await listSupportContacts()
      if (!isMountedRef.current || reqId !== latestReqIdRef.current) return
      setContacts(rows)
      setIsLoading(false)
    } catch (err: unknown) {
      if (!isMountedRef.current || reqId !== latestReqIdRef.current) return
      setLoadError(getErrorMessage(err, 'Unable to load support contacts.'))
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    lastReturnFetchAtRef.current = Date.now()
    void fetchContacts({ showLoading: true })

    const triggerReturnFetch = () => {
      const now = Date.now()
      if (now - lastReturnFetchAtRef.current < 1000) return
      lastReturnFetchAtRef.current = now
      void fetchContacts()
    }

    const handleFocus = () => {
      triggerReturnFetch()
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerReturnFetch()
      }
    }

    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      isMountedRef.current = false
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [fetchContacts])

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className={PUBLIC_MAIN_NARROW}>
        <div className="mb-6">
          <Link
            to="/"
            onMouseEnter={() => prefetchRoute('/')}
            onFocus={() => prefetchRoute('/')}
            onTouchStart={() => prefetchRoute('/')}
            className={PUBLIC_BACK_LINK}
          >
            <ArrowLeft size={14} weight="regular" />
            <span>Return Home</span>
          </Link>
        </div>

        <div className="pb-5 mb-6 border-b border-border">
          <h1 className={PUBLIC_PAGE_TITLE}>Support</h1>
          <p className="mt-2 text-sm text-muted">
            Need help? Reach out to any of these people.
          </p>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-h-[40dvh]">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="bg-surface border border-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <SkeletonText width="w-2/3" className="h-5" />
                  <SkeletonText width="w-1/2" className="h-3.5" />
                  <SkeletonText width="w-2/5" className="h-3.5" />
                </div>
                <div className="flex items-center gap-2.5 pt-2">
                  <div className="h-11 w-24 rounded-full bg-surface-2 animate-pulse" />
                  <div className="h-11 w-32 rounded-full bg-surface-2 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <ErrorState
            title="Could not load support contacts"
            message={loadError}
            onRetry={() => void fetchContacts({ showLoading: true })}
            isRetrying={isLoading}
          />
        ) : contacts.length === 0 ? (
          <EmptyState
            icon={Headset}
            title="Support"
            description="Support contacts will appear here soon."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {contacts.map((contact) => {
              const telHref = formatSupportTelHref(contact.phone)
              const waHref = formatSupportWhatsAppHref(contact.whatsapp)
              const displayPhone = contact.phone?.trim() || null
              const displayRole = contact.role?.trim() || null

              return (
                <article
                  key={contact.id}
                  className="bg-surface border border-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0"
                >
                  <div className="min-w-0">
                    <h2
                      className="font-syne font-semibold text-lg tracking-tight text-text leading-snug break-words"
                      style={{ textWrap: 'balance' }}
                    >
                      {contact.name}
                    </h2>

                    {displayRole && (
                      <p className="mt-1 text-sm text-muted leading-snug break-words">
                        {displayRole}
                      </p>
                    )}

                    {displayPhone && telHref && (
                      <a
                        href={telHref}
                        className="inline-block mt-2.5 font-mono text-sm tabular-nums text-text/90 hover:text-accent-bright underline-offset-4 hover:underline transition-colors break-all"
                      >
                        {displayPhone}
                      </a>
                    )}
                  </div>

                  {(telHref || waHref) && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {telHref && (
                        <a
                          href={telHref}
                          className={`${PUBLIC_BTN_PRIMARY} px-4 py-2 text-xs sm:text-sm whitespace-nowrap`}
                        >
                          <Phone size={15} weight="regular" aria-hidden="true" />
                          <span>Call</span>
                        </a>
                      )}

                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${PUBLIC_BTN_SECONDARY} px-4 py-2 text-xs sm:text-sm whitespace-nowrap`}
                        >
                          <WhatsappLogo size={16} weight="regular" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
