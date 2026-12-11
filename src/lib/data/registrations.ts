import type {
  AcademicYear,
  AdminRegistrationSettings,
  AthleteRegistration,
  NotifyRegistrationResult,
  PublicPlayerRegistration,
  PublicRegistrationConfig,
  PublicRegistrationSport,
  RegistrationContactStatus,
  RegistrationSportEntry
} from '../../types'
import { AppError } from '../errors'
import { isRecord, normalizeSecondaryRole } from '../utils'
import { THUMB_MAX_WIDTH, THUMB_QUALITY, createThumbnailBlob } from '../imageCompression'
import { markLocalMutation, supabase } from './client'
import { broadcastAdminSync } from '../adminRealtime'
import { invalidateRegistrationStatus } from '../registrationStatusStore'

const REGISTRATION_PENDING_BUCKET = 'registration-pending'

const REGISTRATION_ROLL_NUMBER_REGEX = /^[0-9]{5}$/
export const REGISTRATION_ROLL_NUMBER_ERROR = 'Roll number must be exactly 5 digits.'
const REGISTRATION_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const NOTIFY_REGISTRATION_BATCH_SIZE = 25

export function isValidRegistrationRollNo(value: string): boolean {
  return REGISTRATION_ROLL_NUMBER_REGEX.test(value)
}

export function isValidOptionalEmail(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return true
  return trimmed.length <= 254 && REGISTRATION_EMAIL_REGEX.test(trimmed)
}

/** Normalises reel reference input on blur (R-0005, r5, 5 -> R-0005). */
export function normaliseReelRefCode(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const match = /^(?:r[\s-]*)?0*(\d{1,6})$/i.exec(trimmed)
  if (!match) return trimmed
  const num = parseInt(match[1], 10)
  if (!Number.isFinite(num) || num <= 0) return trimmed
  return `R-${String(num).padStart(4, '0')}`
}

/** Normalises P-prefixed player registration codes (p42 -> P-0042), preserving Player IDs (#0001, 1) as-is. */
export function normalisePlayerLookupCode(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const match = /^p[\s-]*0*(\d{1,6})$/i.exec(trimmed)
  if (!match) return trimmed
  const num = parseInt(match[1], 10)
  if (!Number.isFinite(num) || num <= 0) return trimmed
  return `P-${String(num).padStart(4, '0')}`
}

export function chunkIds(ids: string[], size = NOTIFY_REGISTRATION_BATCH_SIZE): string[][] {
  const safeSize = Math.max(1, Math.floor(size))
  const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)))
  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += safeSize) {
    chunks.push(unique.slice(i, i + safeSize))
  }
  return chunks
}

export function isDailyEmailLimitReason(message?: string | null): boolean {
  if (!message) return false
  return /daily[\s_-]*limit|limit[\s_-]*reached|try again tomorrow/i.test(message)
}

export const DEFAULT_CONFIRMATION_MESSAGE = 'Submitted. An admin will review your entry.'
export const DEFAULT_INSTRUCTIONS_MD =
  'Complete your details below, select every sport you are entering, and upload a recent portrait photo. Have the registration code from the organizers ready.'

const CLOSED_FALLBACK_CONFIG: PublicRegistrationConfig = {
  is_open: false,
  reason: 'closed',
  season_id: null,
  season_name: null,
  opens_at: null,
  closes_at: null,
  accepted_sports: [],
  instructions_md: DEFAULT_INSTRUCTIONS_MD,
  confirmation_message: DEFAULT_CONFIRMATION_MESSAGE
}

function parsePublicConfig(raw: unknown): PublicRegistrationConfig {
  if (!isRecord(raw)) return { ...CLOSED_FALLBACK_CONFIG }

  const rawSports = Array.isArray(raw.accepted_sports) ? raw.accepted_sports : []
  const accepted_sports: PublicRegistrationSport[] = rawSports
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      id: String(item.id || '').trim(),
      name: String(item.name || '').trim(),
      roles: Array.isArray(item.roles)
        ? item.roles.map((r) => String(r).trim()).filter(Boolean)
        : []
    }))
    .filter((s) => s.id.length > 0 && s.name.length > 0)

  const rawReason = String(raw.reason || 'closed')
  const reason: PublicRegistrationConfig['reason'] =
    rawReason === 'open' ||
    rawReason === 'before_open' ||
    rawReason === 'after_close' ||
    rawReason === 'no_season'
      ? rawReason
      : 'closed'

  return {
    is_open: Boolean(raw.is_open),
    reason,
    season_id: typeof raw.season_id === 'string' ? raw.season_id : null,
    season_name: typeof raw.season_name === 'string' ? raw.season_name : null,
    opens_at: typeof raw.opens_at === 'string' ? raw.opens_at : null,
    closes_at: typeof raw.closes_at === 'string' ? raw.closes_at : null,
    accepted_sports,
    instructions_md:
      typeof raw.instructions_md === 'string' && raw.instructions_md.trim()
        ? raw.instructions_md
        : DEFAULT_INSTRUCTIONS_MD,
    confirmation_message:
      typeof raw.confirmation_message === 'string' && raw.confirmation_message.trim()
        ? raw.confirmation_message
        : DEFAULT_CONFIRMATION_MESSAGE
  }
}

function parseSportEntries(raw: unknown): RegistrationSportEntry[] {
  if (!Array.isArray(raw)) return []
  const result: RegistrationSportEntry[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const sport = String(item.sport || '').trim()
    const playing_role = String(item.playing_role || '').trim()
    if (!sport || !playing_role) continue
    const secondRole = normalizeSecondaryRole(
      playing_role,
      typeof item.playing_role_2 === 'string' ? item.playing_role_2 : null
    )
    const entry: RegistrationSportEntry = { sport, playing_role }
    if (secondRole) {
      entry.playing_role_2 = secondRole
    }
    result.push(entry)
  }
  return result
}

function sanitizeSportEntriesForRpc(
  entries: RegistrationSportEntry[]
): RegistrationSportEntry[] {
  return entries.map((entry) => {
    const sport = entry.sport.trim()
    const playing_role = entry.playing_role.trim()
    const rawSecond =
      typeof entry.playing_role_2 === 'string' ? entry.playing_role_2.trim() : ''
    if (rawSecond && rawSecond.toLowerCase() === playing_role.toLowerCase()) {
      throw new AppError('Second playing role must be different from the primary role.')
    }
    const clean: RegistrationSportEntry = { sport, playing_role }
    if (rawSecond) {
      clean.playing_role_2 = rawSecond
    }
    return clean
  })
}

function parseRegistrationRow(raw: Record<string, unknown>): AthleteRegistration {
  const statusVal = String(raw.status || 'pending')
  const status: AthleteRegistration['status'] =
    statusVal === 'approved' || statusVal === 'rejected' ? statusVal : 'pending'

  const yearVal = String(raw.academic_year || '1st')
  const academic_year: AcademicYear =
    yearVal === '2nd' || yearVal === '3rd' || yearVal === 'Final' ? yearVal : '1st'

  return {
    id: String(raw.id || ''),
    season_id: String(raw.season_id || ''),
    season_name: typeof raw.season_name === 'string' ? raw.season_name : null,
    full_name: String(raw.full_name || ''),
    roll_no: String(raw.roll_no || ''),
    academic_year,
    sport_entries: parseSportEntries(raw.sport_entries),
    consent_given: Boolean(raw.consent_given),
    pending_photo_path:
      typeof raw.pending_photo_path === 'string' ? raw.pending_photo_path : null,
    pending_thumb_path:
      typeof raw.pending_thumb_path === 'string' ? raw.pending_thumb_path : null,
    photo_uploaded: Boolean(raw.photo_uploaded),
    status,
    rejection_reason:
      typeof raw.rejection_reason === 'string' ? raw.rejection_reason : null,
    approved_athlete_id:
      typeof raw.approved_athlete_id === 'string' ? raw.approved_athlete_id : null,
    reviewed_at: typeof raw.reviewed_at === 'string' ? raw.reviewed_at : null,
    created_at: String(raw.created_at || new Date().toISOString()),
    existing_athlete_id:
      typeof raw.existing_athlete_id === 'string' ? raw.existing_athlete_id : null,
    existing_athlete_code:
      typeof raw.existing_athlete_code === 'number'
        ? raw.existing_athlete_code
        : raw.existing_athlete_code != null && Number.isFinite(Number(raw.existing_athlete_code))
        ? Number(raw.existing_athlete_code)
        : null,
    existing_athlete_name:
      typeof raw.existing_athlete_name === 'string' ? raw.existing_athlete_name : null,
    existing_athlete_photo_thumb_url:
      typeof raw.existing_athlete_photo_thumb_url === 'string'
        ? raw.existing_athlete_photo_thumb_url
        : null,
    existing_athlete_photo_url:
      typeof raw.existing_athlete_photo_url === 'string'
        ? raw.existing_athlete_photo_url
        : null
  }
}

export async function fetchPublicRegistrationConfigStrict(): Promise<PublicRegistrationConfig> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase.rpc('get_public_registration_config')
  if (error) {
    const code = typeof error.code === 'string' ? error.code : ''
    // Explicit RPC-not-found means registration is unavailable on this backend
    if (code === 'PGRST202' || code === '42883') {
      return { ...CLOSED_FALLBACK_CONFIG }
    }
    throw new AppError(error.message || 'Failed to load registration configuration.', {
      original: error
    })
  }

  return parsePublicConfig(data)
}

export interface SubmitPublicRegistrationParams {
  fullName: string
  rollNo: string
  academicYear: AcademicYear
  sportEntries: RegistrationSportEntry[]
  consent: boolean
  registrationCode: string
  email?: string | null
  notifyConsent?: boolean
  photoBlob: Blob
  thumbBlob: Blob
  honeypot: string
  elapsedMs: number
  onStepChange?: (step: 'submitting' | 'uploading' | 'finalizing') => void
}

export interface SubmitPublicRegistrationResult {
  registrationId: string
  regCode: string | null
  receiptFailed: boolean
}

export async function setRegistrationReceipt(params: {
  registrationId: string
  email?: string | null
  notifyConsent?: boolean
}): Promise<{ reg_code: string }> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const trimmedEmail = typeof params.email === 'string' ? params.email.trim() : ''
  const cleanEmail = trimmedEmail.length > 0 ? trimmedEmail : null
  const cleanConsent = Boolean(cleanEmail && params.notifyConsent)

  const { data, error } = await supabase.rpc('set_registration_receipt', {
    p_registration_id: params.registrationId,
    p_email: cleanEmail,
    p_notify_consent: cleanConsent
  })

  if (error) {
    throw new AppError(error.message || 'Could not save registration receipt.', {
      original: error
    })
  }

  if (!isRecord(data) || data.ok !== true || typeof data.reg_code !== 'string' || !data.reg_code.trim()) {
    const serverMsg =
      isRecord(data) && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : 'Could not generate a registration reference code.'
    throw new AppError(serverMsg)
  }

  return { reg_code: data.reg_code.trim() }
}

export async function getPlayerRegistration(params: {
  code: string
  rollNo: string
}): Promise<PublicPlayerRegistration> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase.rpc('get_player_registration', {
    p_code: params.code.trim(),
    p_roll_no: params.rollNo.trim()
  })

  if (error) {
    throw new AppError(error.message || 'Could not check your registration.', {
      original: error
    })
  }

  if (!isRecord(data) || data.ok !== true || !isRecord(data.registration)) {
    const serverMsg =
      isRecord(data) && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : 'No registration matched those details.'
    throw new AppError(serverMsg)
  }

  const raw = data.registration
  const statusVal = String(raw.status || 'pending')
  const status: PublicPlayerRegistration['status'] =
    statusVal === 'approved' || statusVal === 'rejected' ? statusVal : 'pending'

  const yearVal = String(raw.academic_year || '1st')
  const academic_year: AcademicYear =
    yearVal === '2nd' || yearVal === '3rd' || yearVal === 'Final' ? yearVal : '1st'

  const playerCode =
    typeof raw.player_code === 'number' && Number.isFinite(raw.player_code)
      ? raw.player_code
      : typeof raw.player_code === 'string' && raw.player_code.trim()
      ? raw.player_code.trim()
      : null

  return {
    reg_code: typeof raw.reg_code === 'string' ? raw.reg_code.trim() : '',
    status,
    full_name: String(raw.full_name || '').trim(),
    academic_year,
    sport_entries: parseSportEntries(raw.sport_entries),
    created_at: String(raw.created_at || ''),
    reviewed_at: typeof raw.reviewed_at === 'string' ? raw.reviewed_at : null,
    rejection_reason:
      typeof raw.rejection_reason === 'string' && raw.rejection_reason.trim()
        ? raw.rejection_reason.trim()
        : null,
    player_code: playerCode
  }
}

export async function adminGetRegistrationContacts(
  ids: string[]
): Promise<RegistrationContactStatus[]> {
  const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)))
  if (uniqueIds.length === 0) return []

  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase.rpc('admin_get_registration_contacts', {
    p_ids: uniqueIds
  })

  if (error) {
    throw new AppError(error.message || 'Failed to load email notification status.', {
      original: error
    })
  }

  if (!Array.isArray(data)) return []

  return data
    .filter((row): row is Record<string, unknown> => isRecord(row) && typeof row.id === 'string')
    .map((row) => ({
      id: String(row.id),
      reg_code: typeof row.reg_code === 'string' && row.reg_code.trim() ? row.reg_code.trim() : null,
      has_email: Boolean(row.has_email),
      notify_consent: Boolean(row.notify_consent),
      notified_at: typeof row.notified_at === 'string' ? row.notified_at : null,
      notify_error:
        typeof row.notify_error === 'string' && row.notify_error.trim()
          ? row.notify_error.trim()
          : null
    }))
}

export async function notifyRegistrations(params: {
  registrationIds: string[]
  force?: boolean
}): Promise<NotifyRegistrationResult[]> {
  const cleanIds = Array.from(new Set(params.registrationIds.map((id) => id.trim()).filter(Boolean)))
  if (cleanIds.length === 0) return []
  if (cleanIds.length > NOTIFY_REGISTRATION_BATCH_SIZE) {
    throw new AppError(`Cannot notify more than ${NOTIFY_REGISTRATION_BATCH_SIZE} registrations per call.`)
  }

  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const body: { registration_ids: string[]; force?: boolean } = {
    registration_ids: cleanIds
  }
  if (params.force !== undefined) {
    body.force = params.force
  }

  const { data, error } = await supabase.functions.invoke('notify-registration', { body })

  if (error) {
    let msg = error.message || 'Email notification failed.'
    const dataError = isRecord(data) && typeof data.error === 'string' ? data.error : undefined
    const errorContext = (error as { context?: { json?: () => Promise<unknown> } }).context
    if (dataError) {
      msg = dataError
    } else if (errorContext && typeof errorContext.json === 'function') {
      try {
        const parsed = await errorContext.json()
        if (isRecord(parsed) && typeof parsed.error === 'string' && parsed.error.trim()) {
          msg = parsed.error.trim()
        }
      } catch {
        // Ignore non-JSON error body
      }
    }
    throw new AppError(msg, { original: error })
  }

  if (!isRecord(data) || data.ok !== true) {
    const serverMsg =
      isRecord(data) && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : 'Email notification failed.'
    throw new AppError(serverMsg)
  }

  const rawResults = Array.isArray(data.results) ? data.results : []
  return rawResults
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.id === 'string')
    .map((item) => {
      const statusVal = String(item.status || 'failed')
      const status: NotifyRegistrationResult['status'] =
        statusVal === 'sent' || statusVal === 'skipped' ? statusVal : 'failed'
      const result: NotifyRegistrationResult = {
        id: String(item.id),
        status
      }
      if (typeof item.reason === 'string' && item.reason.trim()) {
        result.reason = item.reason.trim()
      }
      return result
    })
}

export async function submitPublicRegistration(
  params: SubmitPublicRegistrationParams
): Promise<SubmitPublicRegistrationResult> {
  const {
    fullName,
    rollNo,
    academicYear,
    sportEntries,
    consent,
    registrationCode,
    email,
    notifyConsent,
    photoBlob,
    thumbBlob,
    honeypot,
    elapsedMs,
    onStepChange
  } = params

  if (honeypot.trim().length > 0) {
    throw new AppError('Registration could not be submitted.')
  }
  if (elapsedMs < 4000) {
    throw new AppError('Please review your details before submitting.')
  }
  if (!consent) {
    throw new AppError('You must confirm consent before submitting.')
  }
  const trimmedRollNo = rollNo.trim()
  if (!isValidRegistrationRollNo(trimmedRollNo)) {
    throw new AppError(REGISTRATION_ROLL_NUMBER_ERROR)
  }

  onStepChange?.('submitting')

  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const sanitizedEntries = sanitizeSportEntriesForRpc(sportEntries)

  // Step 1: Server-validated insert via SECURITY DEFINER RPC (checks window, code, rate limit, duplicates)
  const { data: rpcData, error: rpcError } = await supabase.rpc('submit_athlete_registration', {
    p_full_name: fullName.trim(),
    p_roll_no: trimmedRollNo,
    p_academic_year: academicYear,
    p_sport_entries: sanitizedEntries,
    p_consent: consent,
    p_registration_code: registrationCode.trim(),
    p_honeypot: honeypot,
    p_elapsed_ms: Math.max(0, Math.round(elapsedMs))
  })

  if (rpcError) {
    throw new AppError(rpcError.message || 'Registration submission failed.', {
      original: rpcError
    })
  }

  if (!isRecord(rpcData) || rpcData.ok !== true || typeof rpcData.registration_id !== 'string') {
    const serverMessage =
      isRecord(rpcData) && typeof rpcData.error === 'string'
        ? rpcData.error
        : 'Registration could not be submitted.'
    throw new AppError(serverMessage)
  }

  const registrationId = rpcData.registration_id

  // Step 1b: Generate receipt code and save optional email notification preference before photo upload.
  // Never fail the registration if this call fails.
  let regCode: string | null = null
  let receiptFailed = false
  try {
    const receipt = await setRegistrationReceipt({
      registrationId,
      email: email ?? null,
      notifyConsent: Boolean(notifyConsent)
    })
    regCode = receipt.reg_code
  } catch {
    receiptFailed = true
  }

  const photoPath = `${registrationId}/photo.jpg`
  const thumbPath = `${registrationId}/thumb.jpg`

  // Step 2: Upload compressed 4:5 JPEG + 400px thumbnail in parallel to private registration-pending bucket
  onStepChange?.('uploading')

  const [photoRes, thumbRes] = await Promise.all([
    supabase.storage.from(REGISTRATION_PENDING_BUCKET).upload(photoPath, photoBlob, {
      contentType: 'image/jpeg',
      upsert: false
    }),
    supabase.storage.from(REGISTRATION_PENDING_BUCKET).upload(thumbPath, thumbBlob, {
      contentType: 'image/jpeg',
      upsert: false
    })
  ])

  const uploadedPaths: string[] = []
  if (!photoRes.error) uploadedPaths.push(photoPath)
  if (!thumbRes.error) uploadedPaths.push(thumbPath)

  const cleanupUploaded = async () => {
    if (uploadedPaths.length === 0 || !supabase) return
    try {
      await supabase.storage.from(REGISTRATION_PENDING_BUCKET).remove(uploadedPaths)
    } catch {
      // Best-effort cleanup; ignore storage removal errors
    }
  }

  if (photoRes.error) {
    await cleanupUploaded()
    throw new AppError(`Photo upload failed: ${photoRes.error.message}`, {
      original: photoRes.error
    })
  }

  if (thumbRes.error) {
    await cleanupUploaded()
    throw new AppError(`Thumbnail upload failed: ${thumbRes.error.message}`, {
      original: thumbRes.error
    })
  }

  // Step 3: Attach uploaded photo paths to the pending registration
  onStepChange?.('finalizing')

  const { error: attachErr } = await supabase.rpc('attach_registration_photo', {
    p_registration_id: registrationId,
    p_photo_path: photoPath,
    p_thumb_path: thumbPath
  })

  if (attachErr) {
    await cleanupUploaded()
    throw new AppError(attachErr.message || 'Failed to finalize registration photo.', {
      original: attachErr
    })
  }

  return { registrationId, regCode, receiptFailed }
}

export async function getAdminRegistrationSettings(): Promise<AdminRegistrationSettings> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase
    .from('registration_settings')
    .select(
      'is_open, opens_at, closes_at, registration_code, accepted_sports, default_base_points, instructions_md, confirmation_message, updated_at'
    )
    .eq('id', 1)
    .maybeSingle()

  if (error) {
    throw new AppError(error.message, { original: error })
  }

  if (!data) {
    return {
      is_open: false,
      opens_at: null,
      closes_at: null,
      registration_code: '',
      accepted_sports: [],
      default_base_points: 100,
      instructions_md: DEFAULT_INSTRUCTIONS_MD,
      confirmation_message: DEFAULT_CONFIRMATION_MESSAGE,
      updated_at: null
    }
  }

  return {
    is_open: Boolean(data.is_open),
    opens_at: typeof data.opens_at === 'string' ? data.opens_at : null,
    closes_at: typeof data.closes_at === 'string' ? data.closes_at : null,
    registration_code: typeof data.registration_code === 'string' ? data.registration_code : '',
    accepted_sports: Array.isArray(data.accepted_sports)
      ? data.accepted_sports.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [],
    default_base_points:
      typeof data.default_base_points === 'number' && Number.isFinite(data.default_base_points)
        ? data.default_base_points
        : 100,
    instructions_md:
      typeof data.instructions_md === 'string' ? data.instructions_md : DEFAULT_INSTRUCTIONS_MD,
    confirmation_message:
      typeof data.confirmation_message === 'string' && data.confirmation_message.trim()
        ? data.confirmation_message
        : DEFAULT_CONFIRMATION_MESSAGE,
    updated_at: typeof data.updated_at === 'string' ? data.updated_at : null
  }
}

export async function saveAdminRegistrationSettings(
  settings: AdminRegistrationSettings
): Promise<AdminRegistrationSettings> {
  const payload = {
    id: 1,
    is_open: Boolean(settings.is_open),
    opens_at: settings.opens_at || null,
    closes_at: settings.closes_at || null,
    registration_code: settings.registration_code.trim(),
    accepted_sports: settings.accepted_sports,
    default_base_points: Math.max(0, Math.round(Number(settings.default_base_points) || 0)),
    instructions_md: settings.instructions_md.trim(),
    confirmation_message: settings.confirmation_message.trim() || DEFAULT_CONFIRMATION_MESSAGE,
    updated_at: new Date().toISOString()
  }

  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase
    .from('registration_settings')
    .upsert(payload, { onConflict: 'id' })
    .select(
      'is_open, opens_at, closes_at, registration_code, accepted_sports, default_base_points, instructions_md, confirmation_message, updated_at'
    )
    .single()

  if (error) {
    throw new AppError(error.message, { original: error })
  }

  invalidateRegistrationStatus()
  broadcastAdminSync('registrations', 'settings_update')

  return {
    is_open: Boolean(data.is_open),
    opens_at: typeof data.opens_at === 'string' ? data.opens_at : null,
    closes_at: typeof data.closes_at === 'string' ? data.closes_at : null,
    registration_code: typeof data.registration_code === 'string' ? data.registration_code : '',
    accepted_sports: Array.isArray(data.accepted_sports)
      ? data.accepted_sports.map((s: unknown) => String(s))
      : [],
    default_base_points:
      typeof data.default_base_points === 'number' ? data.default_base_points : 100,
    instructions_md: typeof data.instructions_md === 'string' ? data.instructions_md : '',
    confirmation_message:
      typeof data.confirmation_message === 'string'
        ? data.confirmation_message
        : DEFAULT_CONFIRMATION_MESSAGE,
    updated_at: typeof data.updated_at === 'string' ? data.updated_at : null
  }
}

export async function getPendingRegistrationsCount(): Promise<number> {
  if (!supabase) {
    return 0
  }

  const { data, error } = await supabase.rpc('get_pending_registrations_count')
  if (error) {
    return 0
  }
  return typeof data === 'number' ? data : Number(data) || 0
}

export async function listAdminRegistrations(): Promise<AthleteRegistration[]> {
  if (!supabase) {
    return []
  }

  const { data, error } = await supabase.rpc('list_admin_registrations')
  if (error) {
    throw new AppError(error.message, { original: error })
  }

  if (!Array.isArray(data)) return []
  return data
    .filter((row): row is Record<string, unknown> => isRecord(row))
    .map(parseRegistrationRow)
}

export async function getPendingPhotoSignedUrls(
  paths: string[]
): Promise<Record<string, string>> {
  const uniquePaths = Array.from(new Set(paths.map((p) => p.trim()).filter(Boolean)))
  if (uniquePaths.length === 0) return {}

  if (!supabase) {
    return {}
  }

  const { data, error } = await supabase.storage
    .from(REGISTRATION_PENDING_BUCKET)
    .createSignedUrls(uniquePaths, 1800)

  if (error || !Array.isArray(data)) {
    return {}
  }

  const map: Record<string, string> = {}
  for (const item of data) {
    if (item.path && item.signedUrl) {
      map[item.path] = item.signedUrl
    }
  }
  return map
}

export interface ApproveRegistrationParams {
  registration: AthleteRegistration
  overrides?: {
    fullName: string
    rollNo: string
    academicYear: AcademicYear
    sportEntries: RegistrationSportEntry[]
  }
  replacePhoto?: boolean
}

export interface ApproveRegistrationResult {
  athlete_id: string
  athlete_code: number
  created_athlete: boolean
  players_created: number
  players_skipped: number
}

export async function approveRegistration(
  params: ApproveRegistrationParams
): Promise<ApproveRegistrationResult> {
  const { registration, overrides, replacePhoto = false } = params
  const fullName = (overrides?.fullName ?? registration.full_name).trim()
  const rollNo = (overrides?.rollNo ?? registration.roll_no).trim()
  const academicYear = overrides?.academicYear ?? registration.academic_year
  const rawSportEntries = overrides?.sportEntries ?? registration.sport_entries

  if (!fullName) throw new AppError('Athlete name is required.')
  if (!isValidRegistrationRollNo(rollNo)) throw new AppError(REGISTRATION_ROLL_NUMBER_ERROR)
  if (!rawSportEntries || rawSportEntries.length === 0) {
    throw new AppError('At least one sport entry is required.')
  }
  const sportEntries = sanitizeSportEntriesForRpc(rawSportEntries)

  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  // Decide whether we need to copy pending photo & thumbnail into fieldr-assets
  const isExisting = Boolean(registration.existing_athlete_id)
  const shouldCopyPhoto =
    Boolean(registration.pending_photo_path) && (!isExisting || replacePhoto)

  let uploadedOrigPath: string | null = null
  let uploadedThumbPath: string | null = null
  let publicPhotoUrl: string | null = null
  let publicThumbUrl: string | null = null

  if (shouldCopyPhoto && registration.pending_photo_path) {
    const { data: photoData, error: dlPhotoErr } = await supabase.storage
      .from(REGISTRATION_PENDING_BUCKET)
      .download(registration.pending_photo_path)

    if (dlPhotoErr || !photoData) {
      throw new AppError(
        `Could not download pending photo: ${dlPhotoErr?.message || 'File not found'}`
      )
    }

    let thumbBlob: Blob | null = null
    if (registration.pending_thumb_path) {
      const { data: thumbData } = await supabase.storage
        .from(REGISTRATION_PENDING_BUCKET)
        .download(registration.pending_thumb_path)
      if (thumbData) {
        thumbBlob = thumbData
      }
    }
    if (!thumbBlob) {
      const photoFile = new File([photoData], 'photo.jpg', { type: 'image/jpeg' })
      thumbBlob = await createThumbnailBlob(photoFile, THUMB_MAX_WIDTH, THUMB_QUALITY)
    }

    // Match exact fieldr-assets paths used by uploadPlayerPhotos in src/lib/data/storage.ts
    const timestamp = Date.now()
    const rand = Math.random().toString(36).substring(2, 8)
    uploadedOrigPath = `players/originals/v2-${timestamp}-${rand}.jpg`
    uploadedThumbPath = `players/thumbnails/v2-${timestamp}-${rand}.jpg`

    const { error: upOrigErr } = await supabase.storage
      .from('fieldr-assets')
      .upload(uploadedOrigPath, photoData, {
        contentType: 'image/jpeg',
        upsert: false,
        cacheControl: '31536000'
      })

    if (upOrigErr) {
      throw new AppError(`Failed to publish athlete photo: ${upOrigErr.message}`, {
        original: upOrigErr
      })
    }

    const { error: upThumbErr } = await supabase.storage
      .from('fieldr-assets')
      .upload(uploadedThumbPath, thumbBlob, {
        contentType: 'image/jpeg',
        upsert: false,
        cacheControl: '31536000'
      })

    if (upThumbErr) {
      await supabase.storage.from('fieldr-assets').remove([uploadedOrigPath]).catch(() => {})
      throw new AppError(`Failed to publish athlete thumbnail: ${upThumbErr.message}`, {
        original: upThumbErr
      })
    }

    publicPhotoUrl = supabase.storage.from('fieldr-assets').getPublicUrl(uploadedOrigPath)
      .data.publicUrl
    publicThumbUrl = supabase.storage.from('fieldr-assets').getPublicUrl(uploadedThumbPath)
      .data.publicUrl
  }

  // Execute ONE atomic database transaction
  markLocalMutation(['athletes', 'players'])
  const { data: rpcData, error: rpcError } = await supabase.rpc('approve_athlete_registration', {
    p_registration_id: registration.id,
    p_full_name: fullName,
    p_roll_no: rollNo,
    p_academic_year: academicYear,
    p_sport_entries: sportEntries,
    p_photo_url: publicPhotoUrl,
    p_photo_thumb_url: publicThumbUrl,
    p_replace_photo: shouldCopyPhoto
  })

  if (rpcError || !isRecord(rpcData)) {
    // Roll back any newly uploaded fieldr-assets files if transaction failed
    const rollbackPaths = [uploadedOrigPath, uploadedThumbPath].filter((p): p is string =>
      Boolean(p)
    )
    if (rollbackPaths.length > 0) {
      await supabase.storage.from('fieldr-assets').remove(rollbackPaths).catch(() => {})
    }
    throw new AppError(rpcError?.message || 'Approval transaction failed.', {
      original: rpcError
    })
  }

  // Clean up pending photo files from private bucket after transaction succeeds
  const pendingToRemove = [
    registration.pending_photo_path,
    registration.pending_thumb_path
  ].filter((p): p is string => Boolean(p))
  if (pendingToRemove.length > 0) {
    await supabase.storage
      .from(REGISTRATION_PENDING_BUCKET)
      .remove(pendingToRemove)
      .catch(() => {})
  }

  markLocalMutation(['athletes', 'players'])
  broadcastAdminSync('registrations', 'approve')
  broadcastAdminSync('athletes', 'approve_registration')

  return {
    athlete_id: String(rpcData.athlete_id || ''),
    athlete_code: Number(rpcData.athlete_code || 0),
    created_athlete: Boolean(rpcData.created_athlete),
    players_created: Number(rpcData.players_created || 0),
    players_skipped: Number(rpcData.players_skipped || 0)
  }
}

export async function rejectRegistration(
  registrationId: string,
  reason?: string
): Promise<void> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { error } = await supabase.rpc('reject_athlete_registration', {
    p_registration_id: registrationId,
    p_reason: reason?.trim() || null
  })

  if (error) {
    throw new AppError(error.message, { original: error })
  }
  broadcastAdminSync('registrations', 'reject')
}

function isStorageNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const record = err as Record<string, unknown>
  const status = record.status ?? record.statusCode
  if (status === 404 || status === '404') return true
  const message = typeof record.message === 'string' ? record.message : ''
  return /not[\s_-]*found|no such|404/i.test(message)
}

async function removePendingRegistrationPaths(paths: string[]): Promise<number> {
  if (!supabase) return 0
  const uniquePaths = Array.from(
    new Set(paths.map((p) => String(p || '').trim()).filter(Boolean))
  )
  if (uniquePaths.length === 0) return 0

  let filesRemoved = 0
  const BATCH_SIZE = 100
  for (let i = 0; i < uniquePaths.length; i += BATCH_SIZE) {
    const batch = uniquePaths.slice(i, i + BATCH_SIZE)
    try {
      const { data: removedData, error: rmErr } = await supabase.storage
        .from(REGISTRATION_PENDING_BUCKET)
        .remove(batch)
      if (!rmErr) {
        filesRemoved += Array.isArray(removedData) ? removedData.length : batch.length
      } else if (!isStorageNotFoundError(rmErr)) {
        for (const path of batch) {
          try {
            const { data: singleData, error: singleErr } = await supabase.storage
              .from(REGISTRATION_PENDING_BUCKET)
              .remove([path])
            if (!singleErr) {
              filesRemoved += Array.isArray(singleData) ? singleData.length : 1
            }
          } catch {
            // Ignore missing or already-removed storage objects
          }
        }
      }
    } catch {
      // Ignore storage cleanup errors after database rows are removed
    }
  }
  return filesRemoved
}

function parseClearRpcResult(data: unknown): {
  deletedCount: number
  storagePaths: string[]
} {
  const row = Array.isArray(data) ? data[0] : data
  const deletedCount = isRecord(row) ? Number(row.deleted_count || 0) : 0
  const storagePaths =
    isRecord(row) && Array.isArray(row.storage_paths)
      ? row.storage_paths.map((p) => String(p).trim()).filter(Boolean)
      : []
  return { deletedCount, storagePaths }
}

export type ClearRegistrationHistoryScope = 'approved' | 'all'

export async function clearRegistrationHistory(
  scope: ClearRegistrationHistoryScope
): Promise<{
  deletedCount: number
  filesRemoved: number
}> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  let { data, error } = await supabase.rpc('clear_registration_history', {
    p_scope: scope
  })

  if (error && error.code === 'PGRST202') {
    const retry = await supabase.rpc('clear_registration_history', {
      scope
    })
    data = retry.data
    error = retry.error
  }

  if (error) {
    throw new AppError(error.message, { original: error })
  }

  const { deletedCount, storagePaths } = parseClearRpcResult(data)
  const filesRemoved = await removePendingRegistrationPaths(storagePaths)
  broadcastAdminSync('registrations', 'clear_history')

  return { deletedCount, filesRemoved }
}

export async function deleteReviewedRegistrationEntry(
  registration: AthleteRegistration
): Promise<{ filesRemoved: number }> {
  if (registration.status === 'pending') {
    throw new AppError('Pending registrations cannot be deleted from history.')
  }
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { error } = await supabase
    .from('registrations')
    .delete()
    .eq('id', registration.id)
    .in('status', ['approved', 'rejected'])

  if (error) {
    throw new AppError(error.message, { original: error })
  }

  const paths = [registration.pending_photo_path, registration.pending_thumb_path].filter(
    (p): p is string => Boolean(p)
  )
  const filesRemoved = await removePendingRegistrationPaths(paths)
  broadcastAdminSync('registrations', 'delete_entry')

  return { filesRemoved }
}

export async function purgeRejectedAndIncompleteRegistrations(): Promise<{
  deletedCount: number
  filesRemoved: number
}> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase.rpc('purge_registrations')
  if (error) {
    throw new AppError(error.message, { original: error })
  }

  const { deletedCount, storagePaths } = parseClearRpcResult(data)
  const filesRemoved = await removePendingRegistrationPaths(storagePaths)
  broadcastAdminSync('registrations', 'purge')

  return { deletedCount, filesRemoved }
}
