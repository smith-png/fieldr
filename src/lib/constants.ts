export type PlayerStatus = 'available' | 'sold' | 'unsold'

export const PROJECTOR_MODES = {
  IDLE: 'idle',
  SUMMARY: 'summary',
  CREDITS: 'credits',
  HOLO: 'holo',
  TEAMS: 'teams',
  PLAYER: 'player',
  ROSTER: 'roster',
  PLAYER_AUTO: 'player_auto',
  ROSTER_AUTO: 'roster_auto',
  AUCTION: 'auction',
  SOLD: 'sold',
  UNSOLD: 'unsold'
} as const

export type ProjectorMode = (typeof PROJECTOR_MODES)[keyof typeof PROJECTOR_MODES]

export const PROJECTOR_AUTO_FILTERS = {
  ALL: 'all',
  AVAILABLE: 'available',
  SOLD: 'sold',
  UNSOLD: 'unsold'
} as const

export type ProjectorAutoFilter =
  (typeof PROJECTOR_AUTO_FILTERS)[keyof typeof PROJECTOR_AUTO_FILTERS]

export const PROJECTOR_AUTO_INTERVAL = {
  MIN: 3,
  MAX: 120,
  DEFAULT: 8,
  CHIPS: [5, 8, 10, 15] as const
} as const

export type PurseTransactionType =
  | 'initial'
  | 'add'
  | 'deduct'
  | 'set'
  | 'purchase'
  | 'refund'

export const PUBLIC_PLAYER_SELECT_COLUMNS =
  'id, player_code, athlete_code, name, photo_thumb_url, photo_url, academic_year, sport, playing_role, playing_role_2, season_id, athlete_id' as const

export const PUBLIC_SQUAD_SELECT_COLUMNS =
  'player_id, season_id, sport, player_code, name, photo_thumb_url, photo_url, academic_year, playing_role, playing_role_2, purchase_price, team_id, team_name, team_short_code, team_color, team_logo_url' as const

export type UserRole = 'admin' | 'projector' | 'owner'

export type AdminTab =
  | 'dashboard'
  | 'athletes'
  | 'players'
  | 'teams'
  | 'auction'
  | 'purses'
  | 'logs'
  | 'accounts'
  | 'seasons'
  | 'projector'
  | 'support'
  | 'setup'

export const STORAGE_KEYS = {
  THEME: 'fieldr-theme',
  PROJECTOR_THEME: 'fieldr-projector-theme',
  ADMIN_SIDEBAR_COLLAPSED: 'fieldr_admin_sidebar_collapsed'
} as const
