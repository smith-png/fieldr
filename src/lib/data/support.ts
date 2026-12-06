import type { SupportContact } from '../../types'
import { broadcastAdminSync } from '../adminRealtime'
import { AppError } from '../errors'
import { supabase } from './client'

const SUPPORT_SELECT_COLUMNS =
  'id, name, role, phone, whatsapp, sort_order, created_at'

const PHONE_ALLOWED_REGEX = /^[0-9+\-\s]+$/

export function isValidSupportNumber(value?: string | null): boolean {
  const trimmed = (value ?? '').trim()
  if (!trimmed) return true
  return PHONE_ALLOWED_REGEX.test(trimmed) && /\d/.test(trimmed)
}

export function formatSupportTelHref(phone?: string | null): string | null {
  const trimmed = (phone ?? '').trim()
  if (!trimmed) return null
  const hasLeadingPlus = trimmed.startsWith('+')
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return null
  return `tel:${hasLeadingPlus ? '+' : ''}${digits}`
}

export function formatSupportWhatsAppHref(whatsapp?: string | null): string | null {
  const digits = (whatsapp ?? '').replace(/\D/g, '')
  if (!digits) return null
  const normalized = digits.length === 10 ? `91${digits}` : digits
  return `https://wa.me/${normalized}`
}

export interface CreateSupportContactInput {
  name: string
  role?: string | null
  phone?: string | null
  whatsapp?: string | null
  sort_order?: number
}

export interface UpdateSupportContactInput {
  name?: string
  role?: string | null
  phone?: string | null
  whatsapp?: string | null
  sort_order?: number
}

function normalizeOptionalField(value?: string | null): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}

function validateContactFields(input: {
  name?: string
  requireName: boolean
  role?: string | null
  phone?: string | null
  whatsapp?: string | null
}): void {
  if (input.requireName || input.name !== undefined) {
    const trimmedName = (input.name ?? '').trim()
    if (!trimmedName) {
      throw new AppError('Name is required.')
    }
    if (trimmedName.length > 100) {
      throw new AppError('Name must be at most 100 characters.')
    }
  }

  if (input.role !== undefined) {
    const trimmedRole = (input.role ?? '').trim()
    if (trimmedRole.length > 100) {
      throw new AppError('Role must be at most 100 characters.')
    }
  }

  if (input.phone !== undefined && !isValidSupportNumber(input.phone)) {
    throw new AppError('Phone number may contain digits, spaces, + and - only.')
  }

  if (input.whatsapp !== undefined && !isValidSupportNumber(input.whatsapp)) {
    throw new AppError('WhatsApp number may contain digits, spaces, + and - only.')
  }
}

export async function listSupportContacts(): Promise<SupportContact[]> {
  if (!supabase) {
    return []
  }

  const { data, error } = await supabase
    .from('support_contacts')
    .select(SUPPORT_SELECT_COLUMNS)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) {
    throw new AppError(error.message, { code: error.code, original: error })
  }

  return Array.isArray(data) ? (data as SupportContact[]) : []
}

export async function createSupportContact(
  input: CreateSupportContactInput
): Promise<SupportContact> {
  if (!supabase) throw new AppError('Supabase not configured')

  validateContactFields({
    name: input.name,
    requireName: true,
    role: input.role,
    phone: input.phone,
    whatsapp: input.whatsapp
  })

  const payload = {
    name: input.name.trim(),
    role: normalizeOptionalField(input.role),
    phone: normalizeOptionalField(input.phone),
    whatsapp: normalizeOptionalField(input.whatsapp),
    sort_order: typeof input.sort_order === 'number' ? input.sort_order : 0
  }

  const { data, error } = await supabase
    .from('support_contacts')
    .insert([payload])
    .select(SUPPORT_SELECT_COLUMNS)
    .single()

  if (error) {
    throw new AppError(error.message, { code: error.code, original: error })
  }

  broadcastAdminSync('support', 'create')
  return data as SupportContact
}

export async function updateSupportContact(
  id: string,
  updates: UpdateSupportContactInput
): Promise<SupportContact> {
  if (!supabase) throw new AppError('Supabase not configured')

  validateContactFields({
    name: updates.name,
    requireName: false,
    role: updates.role,
    phone: updates.phone,
    whatsapp: updates.whatsapp
  })

  const payload: Record<string, unknown> = {}

  if (updates.name !== undefined) {
    payload.name = updates.name.trim()
  }
  if (updates.role !== undefined) {
    payload.role = normalizeOptionalField(updates.role)
  }
  if (updates.phone !== undefined) {
    payload.phone = normalizeOptionalField(updates.phone)
  }
  if (updates.whatsapp !== undefined) {
    payload.whatsapp = normalizeOptionalField(updates.whatsapp)
  }
  if (updates.sort_order !== undefined) {
    payload.sort_order = updates.sort_order
  }

  const { data, error } = await supabase
    .from('support_contacts')
    .update(payload)
    .eq('id', id)
    .select(SUPPORT_SELECT_COLUMNS)
    .single()

  if (error) {
    throw new AppError(error.message, { code: error.code, original: error })
  }

  broadcastAdminSync('support', 'update')
  return data as SupportContact
}

export async function deleteSupportContact(id: string): Promise<void> {
  if (!supabase) throw new AppError('Supabase not configured')

  const { error } = await supabase.from('support_contacts').delete().eq('id', id)
  if (error) {
    throw new AppError(error.message, { code: error.code, original: error })
  }

  broadcastAdminSync('support', 'delete')
}

export async function reorderSupportContacts(ids: string[]): Promise<void> {
  if (!supabase) throw new AppError('Supabase not configured')

  for (let index = 0; index < ids.length; index++) {
    const { error } = await supabase
      .from('support_contacts')
      .update({ sort_order: index })
      .eq('id', ids[index])

    if (error) {
      throw new AppError(error.message, { code: error.code, original: error })
    }
  }

  broadcastAdminSync('support', 'reorder')
}
