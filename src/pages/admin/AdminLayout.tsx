import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  List,
  Moon,
  Sun,
  Television
} from '@phosphor-icons/react'
import { AdminConfettiButton } from '../../components/admin/AdminConfettiButton'
import { ADMIN_NAV_TABS, AdminNav } from '../../components/admin/AdminNav'
import { BrandMark } from '../../components/layout/BrandMark'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useConnectionStatus } from '../../hooks/useConnectionStatus'
import { ConnectionBanner } from '../../components/layout/ConnectionBanner'
import { useAdminRealtime } from '../../hooks/useAdminRealtime'
import { useAuth } from '../../lib/AuthContext'
import { prefetchAdminTab } from '../../lib/queryCache'
import { useTheme } from '../../lib/theme'
import { STORAGE_KEYS } from '../../lib/constants'
import type { AdminTab, Season } from '../../types'

interface AdminLayoutProps {
  currentTab: AdminTab
  onSelectTab: (tab: AdminTab) => void
  activeSeason: Season | null
  seasons: Season[]
  onSwitchSeason: (seasonId: string) => void
  children: React.ReactNode
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentTab,
  onSelectTab,
  activeSeason,
  seasons,
  onSwitchSeason,
  children
}) => {
  const { user, logout } = useAuth()
  const { onlineAdmins } = useAdminRealtime()
  const { online, realtimeOk } = useConnectionStatus()
  const { preference, resolvedTheme, setPreference } = useTheme()
  const navigate = useNavigate()
  const layoutRef = useRef<HTMLDivElement | null>(null)
  const mobileHeaderRef = useRef<HTMLDivElement | null>(null)
  const isConnectionBannerVisible = !online || !realtimeOk

  // Sidebar collapse state on desktop persisted in localStorage (safe try/catch, first-paint accurate)
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    try {
      return window.localStorage.getItem(STORAGE_KEYS.ADMIN_SIDEBAR_COLLAPSED) === 'true'
    } catch {
      return false
    }
  })

  // Mobile drawer state
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.ADMIN_SIDEBAR_COLLAPSED, String(isCollapsed))
    } catch {
      // Ignore storage write errors (e.g. private browsing restrictions)
    }
  }, [isCollapsed])

  // Keep the floating Confetti button clear of the sticky mobile header and connection banner
  useEffect(() => {
    const layoutEl = layoutRef.current
    if (!layoutEl) return

    const updateOffsets = () => {
      const mobileHeaderHeight = mobileHeaderRef.current?.getBoundingClientRect().height ?? 0
      if (mobileHeaderHeight > 0) {
        layoutEl.style.setProperty('--admin-mobile-header-h', `${Math.ceil(mobileHeaderHeight)}px`)
      }

      const bannerEl = layoutEl.querySelector<HTMLElement>(':scope > [role="status"]')
      const bannerHeight =
        isConnectionBannerVisible && bannerEl
          ? Math.ceil(bannerEl.getBoundingClientRect().height)
          : isConnectionBannerVisible
          ? 28
          : 0
      const desktopTop = bannerHeight > 0 ? Math.max(24, bannerHeight + 12) : 24
      layoutEl.style.setProperty('--admin-confetti-desktop-top', `${desktopTop}px`)
    }

    updateOffsets()

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateOffsets)
    if (mobileHeaderRef.current) {
      observer.observe(mobileHeaderRef.current)
    }
    const bannerEl = layoutEl.querySelector<HTMLElement>(':scope > [role="status"]')
    if (bannerEl) {
      observer.observe(bannerEl)
    }
    return () => observer.disconnect()
  }, [isConnectionBannerVisible])

  // Prevent scroll when mobile drawer is open
  useBodyScrollLock(isMobileDrawerOpen)

  const handleToggleQuickTheme = () => {
    setPreference(resolvedTheme === 'dark' ? 'light' : 'dark')
  }

  const handleSignOut = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div
      ref={layoutRef}
      className="relative min-h-dvh bg-bg text-text font-sans flex flex-col md:flex-row antialiased selection:bg-accent-bright selection:text-on-accent"
    >
      <ConnectionBanner />
      <style>{`
        @keyframes fieldrConfettiCooldownBar {
          0% {
            transform: scaleX(0);
          }
          100% {
            transform: scaleX(1);
          }
        }
        .admin-desktop-sidebar {
          background-color: var(--bg);
          background-color: color-mix(in srgb, var(--accent-bright) 2.5%, color-mix(in srgb, var(--bg) 88%, transparent));
          border-right-color: var(--border);
          border-right-color: color-mix(in srgb, var(--accent-bright) 10%, transparent);
          box-shadow: none;
        }
        .admin-confetti-floating {
          top: calc(env(safe-area-inset-top, 0px) + var(--admin-mobile-header-h, 120px) + 12px);
          right: calc(env(safe-area-inset-right, 0px) + 16px);
        }
        @media (min-width: 768px) {
          .admin-confetti-floating {
            top: calc(env(safe-area-inset-top, 0px) + var(--admin-confetti-desktop-top, 24px));
            right: calc(env(safe-area-inset-right, 0px) + 24px);
          }
        }
        @media (prefers-reduced-transparency: reduce) {
          .admin-desktop-sidebar {
            -webkit-backdrop-filter: none !important;
            backdrop-filter: none !important;
            background-color: color-mix(in srgb, var(--accent-bright) 2.5%, var(--bg)) !important;
          }
        }
      `}</style>

      {/* Desktop Frosted Sidebar (Collapsible 264px / 72px rail, persisted in localStorage) */}
      <aside
        className={`admin-desktop-sidebar hidden md:flex flex-col shrink-0 self-start sticky top-0 h-dvh backdrop-blur-[20px] backdrop-saturate-[1.35] border-r z-20 overflow-hidden ${
          isCollapsed ? 'w-[72px] px-3 py-4' : 'w-[264px] px-4 py-5'
        }`}
      >
        <AdminNav
          currentTab={currentTab}
          onSelectTab={onSelectTab}
          activeSeason={activeSeason}
          seasons={seasons}
          onSwitchSeason={onSwitchSeason}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
          preference={preference}
          resolvedTheme={resolvedTheme}
          onSetPreference={setPreference}
          onToggleQuickTheme={handleToggleQuickTheme}
          onSignOut={handleSignOut}
          userEmail={user?.email}
          onlineAdmins={onlineAdmins}
        />
      </aside>

      {/* Mobile Top Header */}
      <div
        ref={mobileHeaderRef}
        className="md:hidden flex flex-col frost border-b border-border sticky top-0 z-30"
      >
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              aria-label="Open navigation drawer"
              className="relative hit-44 p-2 rounded-xl bg-surface-2 border border-border text-text hover:border-accent-bright transition-colors"
            >
              <List size={20} weight="bold" />
            </button>
            <Link to="/" aria-label="Fieldr Home">
              <BrandMark showWordmark={false} size="sm" />
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleQuickTheme}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2 rounded-xl bg-surface-2 border border-border text-text hover:border-accent-bright transition-colors"
            >
              {resolvedTheme === 'dark' ? <Sun size={18} weight="bold" /> : <Moon size={18} weight="bold" />}
            </button>
            <Link
              to="/projector"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Launch Projector"
              className="p-2 rounded-xl bg-surface-2 border border-border text-text hover:border-accent-bright transition-colors"
            >
              <Television size={18} className="text-accent-bright" />
            </Link>
          </div>
        </div>

        {/* Horizontal Tab Bar on Mobile */}
        <div className="flex items-center gap-1.5 overflow-x-auto px-4 pb-3 scrollbar-none">
          {ADMIN_NAV_TABS.map((tab) => {
            const isActive = currentTab === tab.id
            const IconComponent = tab.icon
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                onMouseEnter={() => prefetchAdminTab(tab.id)}
                onFocus={() => prefetchAdminTab(tab.id)}
                onTouchStart={() => prefetchAdminTab(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap flex items-center gap-2 shrink-0 transition-colors ${
                  isActive
                    ? 'bg-surface-2 border border-accent-bright text-text font-semibold'
                    : 'bg-surface border border-border text-muted hover:text-text'
                }`}
              >
                <span className={isActive ? 'text-accent-bright' : 'text-muted'}>
                  <IconComponent size={18} weight="bold" />
                </span>
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Mobile Slide-in Drawer */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-scrim"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[82vw] frost-strong border-r border-border h-full p-5 flex flex-col z-10 overflow-y-auto">
            <AdminNav
              currentTab={currentTab}
              onSelectTab={onSelectTab}
              activeSeason={activeSeason}
              seasons={seasons}
              onSwitchSeason={onSwitchSeason}
              onCloseMobile={() => setIsMobileDrawerOpen(false)}
              preference={preference}
              resolvedTheme={resolvedTheme}
              onSetPreference={setPreference}
              onToggleQuickTheme={handleToggleQuickTheme}
              onSignOut={handleSignOut}
              userEmail={user?.email}
              onlineAdmins={onlineAdmins}
            />
          </div>
        </div>
      )}

      {/* Floating Confetti Action */}
      <AdminConfettiButton activeSeasonId={activeSeason?.id ?? null} />

      {/* Main Content Area */}
      <main className="relative flex-1 overflow-y-auto p-5 sm:p-8 lg:p-10 max-w-7xl mx-auto w-full">
        {children}
      </main>
    </div>
  )
}
