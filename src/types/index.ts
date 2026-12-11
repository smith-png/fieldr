import type {
  AdminTab,
  PlayerStatus,
  ProjectorAutoFilter,
  ProjectorMode,
  PurseTransactionType,
  UserRole
} from '../lib/constants'

export type {
  AdminTab,
  PlayerStatus,
  ProjectorAutoFilter,
  ProjectorMode,
  PurseTransactionType,
  UserRole
}

export interface AuthUser {
  id: string
  email: string
  role: UserRole
}

export interface Season {
  id: string
  name: string
  is_active: boolean
  start_date?: string
  end_date?: string
  description?: string
  created_at: string
}

export interface Athlete {
  id: string
  athlete_code: number
  name: string
  academic_year?: AcademicYear
  photo_url?: string
  photo_thumb_url?: string
  roll_no?: string
  notes?: string
  created_at?: string
  entries_count?: number
}

export interface Sport {
  id: string
  name: string
  roles: string[]
  image_path?: string
}

export interface Team {
  id: string
  season_id: string
  sport: string
  name: string
  short_code: string
  color: string
  logo_url?: string | null
  owner_display_name?: string | null
  owner_photo_url?: string | null
  owner_user_id?: string | null
  starting_purse: number
  current_purse: number
  created_at?: string
}

export interface PublicTeam {
  id: string
  season_id: string
  sport: string
  name: string
  short_code: string
  color: string
  logo_url?: string | null
  owner_display_name?: string | null
  owner_photo_url?: string | null
  created_at?: string
}

export interface TeamCoOwner {
  id: string
  team_id: string
  season_id: string
  name: string
  photo_url?: string | null
  sort_order: number
  created_at?: string
}

export type AcademicYear = '1st' | '2nd' | '3rd' | 'Final'

export interface Player {
  id: string
  season_id: string
  athlete_id?: string
  athlete_code?: number
  player_code: string
  name: string
  sport: string
  playing_role: string
  playing_role_2?: string | null
  academic_year: AcademicYear
  year_batch?: string
  roll_no?: string
  photo_url?: string
  photo_thumb_url?: string
  base_points: number
  status: PlayerStatus
  team_id?: string | null
  purchase_price?: number | null
  notes?: string
  created_at?: string
}

export interface PublicPlayer {
  id: string
  player_code: string
  athlete_code?: number
  athlete_id?: string
  name: string
  photo_thumb_url?: string
  photo_url?: string
  academic_year: AcademicYear
  sport: string
  playing_role: string
  playing_role_2?: string | null
  season_id: string
  status?: PlayerStatus
  team_id?: string | null
  base_points?: number
  purchase_price?: number | null
}

export interface AthleteCareerEntry {
  player_id: string
  season_id: string
  season_name: string
  is_season_active: boolean
  sport: string
  playing_role: string
  playing_role_2?: string | null
  academic_year: AcademicYear
  status: PlayerStatus
  team_id?: string | null
  team_name?: string | null
  team_short_code?: string | null
  team_color?: string | null
  base_points: number
  purchase_price?: number | null
}

export interface SeasonDeletionCounts {
  teams: number
  players: number
  purse_transactions: number
  carousel_items: number
}

export interface PurseTransaction {
  id: string
  season_id: string
  team_id: string
  type: PurseTransactionType
  amount: number
  balance_after: number
  reason?: string
  created_at: string
  created_by?: string
}

export interface ActivityLogEntry {
  occurred_at: string
  action: string
  player_name?: string | null
  team_name?: string | null
  amount?: number | null
  balance_after?: number | null
  note?: string | null
  actor?: string | null
}

export interface ProjectorState {
  season_id: string
  mode: ProjectorMode
  player_id?: string | null
  team_id?: string | null
  current_bid?: number | null
  sale_event_id?: string | null
  sale_player_id?: string | null
  sale_team_id?: string | null
  sale_price?: number | null
  sale_at?: string | null
  auto_sport?: string | null
  auto_filter?: ProjectorAutoFilter | null
  auto_interval_seconds?: number | null
  auto_started_at?: string | null
  broadcast_message?: string | null
  confetti_at?: string | null
  credits_skip_at?: string | null
  updated_at: string
}

export interface AuctionBid {
  id: string
  season_id?: string
  player_id: string
  team_id: string
  amount: number
  voided: boolean
  created_at: string
}

export interface AuctionSale {
  id: string
  season_id?: string
  player_id: string
  team_id: string
  price: number
  reversed_at?: string | null
  created_at: string
}

export interface AuctionSettings {
  season_id: string
  bid_increments: number[]
  max_squad_size: number | null
  secured_enabled: boolean
  secured_duration_seconds: number
  price_countup_seconds: number
  bid_update_ms: number
  catchup_window_seconds: number
}

export interface CarouselItem {
  id: string
  text: string
  sort_order: number
  active: boolean
  season_id?: string | null
  created_at?: string
}

export interface PageContentSetting {
  title: string
  body: string
}

export type PrimaryIconVariant = 'classic' | 'floodlights' | 'flames'

export type HomeLayoutVariant = 'classic' | 'loop'

export interface SiteSettings {
  help_page?: PageContentSetting
  about_page?: PageContentSetting
  rules_page?: PageContentSetting
  privacy_page?: PageContentSetting
  auction_timing?: {
    window_duration_seconds?: number
  }
  primary_icon?: PrimaryIconVariant
  home_layout?: HomeLayoutVariant
  hero_sweep?: boolean
  [key: string]: unknown
}

export type CreditKind = 'core' | 'contributor'

export interface CreditPerson {
  id: string
  kind: CreditKind
  name: string
  role?: string | null
  description?: string | null
  photo_url?: string | null
  sort_order: number
  created_at: string
}

export interface SupportContact {
  id: string
  name: string
  role?: string | null
  phone?: string | null
  whatsapp?: string | null
  sort_order: number
  created_at: string
}

export interface RulesDocument {
  id: string
  title: string
  file_path: string
  created_at: string
}

export type RegistrationStatus = 'pending' | 'approved' | 'rejected'

export interface RegistrationSportEntry {
  sport: string
  playing_role: string
  playing_role_2?: string | null
}

export interface PublicRegistrationSport {
  id: string
  name: string
  roles: string[]
}

export interface PublicRegistrationConfig {
  is_open: boolean
  reason: 'open' | 'closed' | 'before_open' | 'after_close' | 'no_season'
  season_id: string | null
  season_name: string | null
  opens_at: string | null
  closes_at: string | null
  accepted_sports: PublicRegistrationSport[]
  instructions_md: string
  confirmation_message: string
}

export interface AdminRegistrationSettings {
  is_open: boolean
  opens_at: string | null
  closes_at: string | null
  registration_code: string
  accepted_sports: string[]
  default_base_points: number
  instructions_md: string
  confirmation_message: string
  updated_at?: string | null
}

export interface AthleteRegistration {
  id: string
  season_id: string
  season_name: string | null
  full_name: string
  roll_no: string
  academic_year: AcademicYear
  sport_entries: RegistrationSportEntry[]
  consent_given: boolean
  pending_photo_path: string | null
  pending_thumb_path: string | null
  photo_uploaded: boolean
  status: RegistrationStatus
  rejection_reason: string | null
  approved_athlete_id: string | null
  reviewed_at: string | null
  created_at: string
  existing_athlete_id: string | null
  existing_athlete_code: number | null
  existing_athlete_name: string | null
  existing_athlete_photo_thumb_url: string | null
  existing_athlete_photo_url: string | null
}

export interface PublicPlayerRegistration {
  reg_code: string
  status: RegistrationStatus
  full_name: string
  academic_year: AcademicYear
  sport_entries: RegistrationSportEntry[]
  created_at: string
  reviewed_at: string | null
  rejection_reason: string | null
  player_code: number | string | null
}

export interface RegistrationContactStatus {
  id: string
  reg_code: string | null
  has_email: boolean
  notify_consent: boolean
  notified_at: string | null
  notify_error: string | null
}

export interface NotifyRegistrationResult {
  id: string
  status: 'sent' | 'skipped' | 'failed'
  reason?: string
}


export type ReelSubmissionStatus = 'pending' | 'approved' | 'rejected'
export type ReelParticipation = 'solo' | 'team'

export interface ReelPrize {
  place: string
  reward: string
}

export interface ReelCriterion {
  name: string
  weight: number
  description: string
}

export interface ReelKeyDate {
  label: string
  when: string
}

export interface ReelFaq {
  q: string
  a: string
}

export interface ReelSettings {
  is_visible: boolean
  is_open: boolean
  opens_at: string | null
  closes_at: string | null
  title: string
  tagline: string
  theme: string
  description_md: string
  rules_md: string
  eligibility_md: string
  instructions_md: string
  prizes: ReelPrize[]
  criteria: ReelCriterion[]
  key_dates: ReelKeyDate[]
  faqs: ReelFaq[]
  contact_text: string
  confirmation_message: string
  closed_message: string
  consent_text: string
  categories: string[]
  allowed_hosts: string[]
  max_per_roll: number
  max_team_size: number
  show_gallery: boolean
  updated_at: string | null
}

export type ReelPhase = 'hidden' | 'upcoming' | 'open' | 'closed' | 'ended'

export interface ReelTeamMember {
  name: string
  roll_no: string
  academic_year?: AcademicYear | ''
  whatsapp?: string
}

export interface ReelSubmission {
  id: string
  full_name: string
  roll_no: string
  academic_year: AcademicYear
  whatsapp: string
  instagram: string
  participation: ReelParticipation
  team_name: string
  team_members: ReelTeamMember[]
  concept: string
  ref_code: string | null
  reel_title: string
  reel_url: string
  category: string
  description: string
  music_credit: string
  consent_original: boolean
  consent_rules: boolean
  consent_share: boolean
  status: ReelSubmissionStatus
  admin_note: string
  created_at: string
  reviewed_at: string | null
  edited_at: string | null
  edit_count: number
}

export interface PublicReelRegistration {
  ref_code: string
  status: ReelSubmissionStatus
  full_name: string
  roll_no: string
  academic_year: AcademicYear
  whatsapp: string
  instagram: string
  participation: ReelParticipation
  team_name: string
  team_members: ReelTeamMember[]
  category: string
  concept: string
  created_at: string
  reviewed_at: string | null
  edited_at: string | null
  can_edit: boolean
}

export interface PublicReelGalleryItem {
  id: string
  reel_title: string
  full_name: string
  participation: ReelParticipation
  team_name: string
  category: string
  reel_url: string
}
