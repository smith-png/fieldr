import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowSquareOut,
  ArrowUp,
  Headset,
  PencilSimple,
  Plus,
  Trash
} from '@phosphor-icons/react'
import type { SupportContact } from '../../types'
import {
  createSupportContact,
  deleteSupportContact,
  isValidSupportNumber,
  listSupportContacts,
  reorderSupportContacts,
  updateSupportContact
} from '../../lib/data/support'
import { useAdminRealtimeTopics } from '../../hooks/useAdminRealtime'
import { getErrorMessage } from '../../lib/errors'
import { useToast } from '../../lib/ToastContext'
import {
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  ErrorState,
  SkeletonTableRow
} from '../../components/ui'
import { SwapText } from '../../components/SwapText'
import {
  ADMIN_CARD,
  ADMIN_COUNT_PILL,
  ADMIN_DIALOG_CLASS,
  ADMIN_ICON_BTN,
  ADMIN_ICON_BTN_DANGER,
  ADMIN_INPUT,
  ADMIN_LABEL,
  ADMIN_PAGE_HEADER,
  ADMIN_PAGE_TITLE,
  ADMIN_PAGE_WRAPPER,
  ADMIN_TABLE_SHELL
} from '../../components/admin/adminStyles'

interface ContactFormState {
  name: string
  role: string
  phone: string
  whatsapp: string
  sameAsPhone: boolean
}

interface ContactFormErrors {
  name?: string
  role?: string
  phone?: string
  whatsapp?: string
}

const EMPTY_FORM: ContactFormState = {
  name: '',
  role: '',
  phone: '',
  whatsapp: '',
  sameAsPhone: false
}

export const AdminSupport: React.FC = () => {
  const { success, error: showError } = useToast()

  const [contacts, setContacts] = useState<SupportContact[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [reorderingId, setReorderingId] = useState<string | null>(null)

  // Add / Edit dialog state
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingContact, setEditingContact] = useState<SupportContact | null>(null)
  const [form, setForm] = useState<ContactFormState>(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<ContactFormErrors>({})

  // Delete confirmation dialog state
  const [contactToDelete, setContactToDelete] = useState<SupportContact | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const isMountedRef = useRef(true)
  const latestReqIdRef = useRef(0)

  const loadContacts = useCallback(async (options?: { silent?: boolean }) => {
    const reqId = ++latestReqIdRef.current
    if (!options?.silent) {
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
      setLoadError(getErrorMessage(err, 'Could not load support contacts.'))
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    void loadContacts()
    return () => {
      isMountedRef.current = false
    }
  }, [loadContacts])

  useAdminRealtimeTopics(['support'], () => {
    void loadContacts({ silent: true })
  })

  const openAddDialog = () => {
    setEditingContact(null)
    setForm(EMPTY_FORM)
    setFormErrors({})
    setIsFormOpen(true)
  }

  const openEditDialog = (contact: SupportContact) => {
    const phone = contact.phone?.trim() ?? ''
    const whatsapp = contact.whatsapp?.trim() ?? ''
    const sameAsPhone = Boolean(phone && whatsapp && phone === whatsapp)
    setEditingContact(contact)
    setForm({
      name: contact.name,
      role: contact.role ?? '',
      phone,
      whatsapp,
      sameAsPhone
    })
    setFormErrors({})
    setIsFormOpen(true)
  }

  const closeFormDialog = () => {
    if (isSaving) return
    setIsFormOpen(false)
    setEditingContact(null)
    setFormErrors({})
  }

  const validateForm = (state: ContactFormState): ContactFormErrors => {
    const next: ContactFormErrors = {}
    const trimmedName = state.name.trim()
    if (!trimmedName) {
      next.name = 'Name is required.'
    } else if (trimmedName.length > 100) {
      next.name = 'Name must be at most 100 characters.'
    }

    if (state.role.trim().length > 100) {
      next.role = 'Role must be at most 100 characters.'
    }

    if (!isValidSupportNumber(state.phone)) {
      next.phone = 'Use digits, spaces, + and - only.'
    }

    const effectiveWhatsapp = state.sameAsPhone ? state.phone : state.whatsapp
    if (!state.sameAsPhone && !isValidSupportNumber(effectiveWhatsapp)) {
      next.whatsapp = 'Use digits, spaces, + and - only.'
    }

    return next
  }

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSaving) return

    const errors = validateForm(form)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    const effectiveWhatsapp = form.sameAsPhone ? form.phone : form.whatsapp

    setIsSaving(true)
    try {
      if (editingContact) {
        const updated = await updateSupportContact(editingContact.id, {
          name: form.name,
          role: form.role,
          phone: form.phone,
          whatsapp: effectiveWhatsapp
        })
        if (!isMountedRef.current) return
        setContacts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
        setIsFormOpen(false)
        setEditingContact(null)
        success(`Updated ${updated.name}`)
      } else {
        const nextOrder =
          contacts.length > 0
            ? Math.max(...contacts.map((c) => c.sort_order ?? 0)) + 1
            : 0
        const created = await createSupportContact({
          name: form.name,
          role: form.role,
          phone: form.phone,
          whatsapp: effectiveWhatsapp,
          sort_order: nextOrder
        })
        if (!isMountedRef.current) return
        setContacts((prev) => [...prev, created])
        setIsFormOpen(false)
        success(`Added ${created.name}`)
      }
    } catch (err: unknown) {
      showError(getErrorMessage(err, 'Failed to save contact.'))
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false)
      }
    }
  }

  const handleConfirmDelete = async () => {
    if (!contactToDelete || isDeleting) return
    const target = contactToDelete
    setIsDeleting(true)
    try {
      await deleteSupportContact(target.id)
      if (!isMountedRef.current) return
      setContacts((prev) => prev.filter((c) => c.id !== target.id))
      setContactToDelete(null)
      success(`Deleted ${target.name}`)
    } catch (err: unknown) {
      showError(getErrorMessage(err, 'Failed to delete contact.'))
    } finally {
      if (isMountedRef.current) {
        setIsDeleting(false)
      }
    }
  }

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    if (reorderingId !== null || isSaving) return
    const swapIndex = direction === 'up' ? index - 1 : index + 1
    if (swapIndex < 0 || swapIndex >= contacts.length) return

    const previous = contacts
    const reordered = contacts.slice()
    const [moved] = reordered.splice(index, 1)
    reordered.splice(swapIndex, 0, moved)

    const withOrders = reordered.map((item, idx) => ({
      ...item,
      sort_order: idx
    }))

    setContacts(withOrders)
    setReorderingId(moved.id)

    try {
      await reorderSupportContacts(withOrders.map((item) => item.id))
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setContacts(previous)
      }
      showError(getErrorMessage(err, 'Failed to reorder contacts.'))
    } finally {
      if (isMountedRef.current) {
        setReorderingId(null)
      }
    }
  }

  const isBusy = isSaving || reorderingId !== null || isDeleting

  return (
    <div className={ADMIN_PAGE_WRAPPER}>
      {/* Header */}
      <header className={ADMIN_PAGE_HEADER}>
        <div className="space-y-1.5 min-w-0">
          <h1 className={ADMIN_PAGE_TITLE}>Support</h1>
          <p className="text-sm text-muted">
            Manage contacts shown on the public Support page. Changes go live immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/support"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-full bg-surface border border-border text-xs sm:text-sm font-medium text-muted hover:text-text hover:bg-surface-2 transition-colors whitespace-nowrap"
          >
            <span>View public page</span>
            <ArrowSquareOut size={15} weight="regular" aria-hidden="true" />
          </Link>

          <Button
            type="button"
            variant="primary"
            size="md"
            leftIcon={Plus}
            disabled={isBusy}
            onClick={openAddDialog}
            className="min-h-[42px]"
          >
            Add contact
          </Button>
        </div>
      </header>

      {/* Main fixed-height card matching Logs / Teams style */}
      <section
        aria-label="Support Contacts"
        className={`${ADMIN_CARD} space-y-0! flex flex-col gap-5 h-[580px] overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="font-syne font-bold text-lg sm:text-xl text-text tracking-tight truncate">
              Support Contacts
            </h2>
            <span className={ADMIN_COUNT_PILL}>{contacts.length}</span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted hidden sm:inline">
            Shared across seasons
          </span>
        </div>

        <div className={`${ADMIN_TABLE_SHELL} flex-1 min-h-0 flex flex-col`}>
          {isLoading ? (
            <div className="flex-1 min-h-0 overflow-hidden">
              <table className="w-full text-left border-collapse text-sm font-sans">
                <thead className="sticky top-0 z-10 bg-surface-2 border-b border-border text-muted uppercase tracking-wider text-[11px] font-mono">
                  <tr>
                    <th className="py-3.5 px-4 font-normal w-12">#</th>
                    <th className="py-3.5 px-4 font-normal">Name &amp; Role</th>
                    <th className="py-3.5 px-4 font-normal">Phone</th>
                    <th className="py-3.5 px-4 font-normal">WhatsApp</th>
                    <th className="py-3.5 px-4 font-normal text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {Array.from({ length: 5 }, (_, i) => (
                    <SkeletonTableRow key={i} columns={5} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : loadError ? (
            <div className="flex-1 min-h-0 flex items-center justify-center p-6">
              <ErrorState
                title="Could not load support contacts"
                message={loadError}
                onRetry={() => void loadContacts()}
                isRetrying={isLoading}
                className="w-full max-w-md"
              />
            </div>
          ) : contacts.length === 0 ? (
            <div className="flex-1 min-h-0 flex items-center justify-center p-6">
              <EmptyState
                icon={Headset}
                title="No support contacts yet"
                description="Add a contact so visitors can call or message someone for help."
                actionLabel="Add contact"
                onAction={openAddDialog}
                className="w-full max-w-md"
              />
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto overscroll-contain thin-scrollbar">
              <table className="w-full min-w-[640px] text-left border-collapse text-sm font-sans">
                <thead className="sticky top-0 z-10 bg-surface-2 border-b border-border text-muted uppercase tracking-wider text-[11px] font-mono">
                  <tr>
                    <th className="py-3.5 px-4 font-normal w-12">#</th>
                    <th className="py-3.5 px-4 font-normal">Name &amp; Role</th>
                    <th className="py-3.5 px-4 font-normal">Phone</th>
                    <th className="py-3.5 px-4 font-normal">WhatsApp</th>
                    <th className="py-3.5 px-4 font-normal text-right whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {contacts.map((contact, index) => {
                    const phone = contact.phone?.trim() || ''
                    const whatsapp = contact.whatsapp?.trim() || ''
                    const isSameAsPhone = Boolean(phone && whatsapp && phone === whatsapp)

                    return (
                      <tr
                        key={contact.id}
                        className="hover:bg-surface-2/50 transition-colors"
                      >
                        <td className="py-3.5 px-4 font-mono text-xs text-muted tabular-nums align-top">
                          {index + 1}
                        </td>
                        <td className="py-3.5 px-4 min-w-[200px] align-top">
                          <div className="font-medium text-text break-words leading-snug">
                            {contact.name}
                          </div>
                          {contact.role?.trim() && (
                            <div className="text-xs text-muted mt-0.5 break-words leading-snug">
                              {contact.role}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-text whitespace-nowrap align-top">
                          {phone || <span className="text-muted">—</span>}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-text whitespace-nowrap align-top">
                          {whatsapp ? (
                            <div className="flex items-center gap-2">
                              <span>{whatsapp}</span>
                              {isSameAsPhone && (
                                <span className="text-[10px] uppercase tracking-wider text-muted">
                                  Same
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              title="Move up"
                              aria-label={`Move ${contact.name} up`}
                              disabled={isBusy || index === 0}
                              onClick={() => void handleMove(index, 'up')}
                              className={ADMIN_ICON_BTN}
                            >
                              <ArrowUp size={14} weight="bold" />
                            </button>
                            <button
                              type="button"
                              title="Move down"
                              aria-label={`Move ${contact.name} down`}
                              disabled={isBusy || index === contacts.length - 1}
                              onClick={() => void handleMove(index, 'down')}
                              className={ADMIN_ICON_BTN}
                            >
                              <ArrowDown size={14} weight="bold" />
                            </button>
                            <button
                              type="button"
                              title="Edit contact"
                              aria-label={`Edit ${contact.name}`}
                              disabled={isBusy}
                              onClick={() => openEditDialog(contact)}
                              className={ADMIN_ICON_BTN}
                            >
                              <PencilSimple size={14} weight="regular" />
                            </button>
                            <button
                              type="button"
                              title="Delete contact"
                              aria-label={`Delete ${contact.name}`}
                              disabled={isBusy}
                              onClick={() => setContactToDelete(contact)}
                              className={ADMIN_ICON_BTN_DANGER}
                            >
                              <Trash size={14} weight="regular" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* ADD / EDIT CONTACT DIALOG */}
      <Dialog
        isOpen={isFormOpen}
        onClose={closeFormDialog}
        title={editingContact ? 'Edit Support Contact' : 'Add Support Contact'}
        size="md"
        className={ADMIN_DIALOG_CLASS}
      >
        <form onSubmit={(e) => void handleSaveContact(e)} noValidate className="space-y-4">
          <div>
            <label htmlFor="support-contact-name" className={`${ADMIN_LABEL} block mb-1.5`}>
              Name <span className="text-error">*</span>
            </label>
            <input
              id="support-contact-name"
              type="text"
              value={form.name}
              onChange={(e) => {
                const value = e.target.value
                setForm((prev) => ({ ...prev, name: value }))
                if (formErrors.name) {
                  setFormErrors((prev) => ({ ...prev, name: undefined }))
                }
              }}
              placeholder="Full name"
              disabled={isSaving}
              aria-invalid={Boolean(formErrors.name)}
              className={`${ADMIN_INPUT} ${formErrors.name ? 'border-error focus:border-error' : ''}`}
            />
            {formErrors.name && (
              <p className="mt-1 text-xs text-error" role="alert">
                {formErrors.name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="support-contact-role" className={`${ADMIN_LABEL} block mb-1.5`}>
              Role
            </label>
            <input
              id="support-contact-role"
              type="text"
              value={form.role}
              onChange={(e) => {
                const value = e.target.value
                setForm((prev) => ({ ...prev, role: value }))
                if (formErrors.role) {
                  setFormErrors((prev) => ({ ...prev, role: undefined }))
                }
              }}
              placeholder="e.g. Tournament Coordinator, Registration Desk"
              disabled={isSaving}
              aria-invalid={Boolean(formErrors.role)}
              className={`${ADMIN_INPUT} ${formErrors.role ? 'border-error focus:border-error' : ''}`}
            />
            {formErrors.role && (
              <p className="mt-1 text-xs text-error" role="alert">
                {formErrors.role}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="support-contact-phone" className={`${ADMIN_LABEL} block mb-1.5`}>
              Phone
            </label>
            <input
              id="support-contact-phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => {
                const value = e.target.value
                setForm((prev) => ({
                  ...prev,
                  phone: value,
                  whatsapp: prev.sameAsPhone ? value : prev.whatsapp
                }))
                if (formErrors.phone || formErrors.whatsapp) {
                  setFormErrors((prev) => ({
                    ...prev,
                    phone: undefined,
                    whatsapp: form.sameAsPhone ? undefined : prev.whatsapp
                  }))
                }
              }}
              placeholder="+91 98765 43210"
              disabled={isSaving}
              aria-invalid={Boolean(formErrors.phone)}
              className={`${ADMIN_INPUT} font-mono ${
                formErrors.phone ? 'border-error focus:border-error' : ''
              }`}
            />
            {formErrors.phone && (
              <p className="mt-1 text-xs text-error" role="alert">
                {formErrors.phone}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="support-contact-whatsapp" className={ADMIN_LABEL}>
                WhatsApp number
              </label>
              <Checkbox
                checked={form.sameAsPhone}
                disabled={isSaving}
                onChange={(checked) => {
                  setForm((prev) => ({
                    ...prev,
                    sameAsPhone: checked,
                    whatsapp: checked ? prev.phone : prev.whatsapp
                  }))
                  if (checked && formErrors.whatsapp) {
                    setFormErrors((prev) => ({ ...prev, whatsapp: undefined }))
                  }
                }}
                className="text-xs text-muted !gap-2"
              >
                <span>Same as phone</span>
              </Checkbox>
            </div>

            <input
              id="support-contact-whatsapp"
              type="tel"
              inputMode="tel"
              value={form.sameAsPhone ? form.phone : form.whatsapp}
              onChange={(e) => {
                const value = e.target.value
                setForm((prev) => ({ ...prev, whatsapp: value }))
                if (formErrors.whatsapp) {
                  setFormErrors((prev) => ({ ...prev, whatsapp: undefined }))
                }
              }}
              placeholder="10-digit number or with country code"
              disabled={isSaving || form.sameAsPhone}
              aria-invalid={Boolean(formErrors.whatsapp)}
              className={`${ADMIN_INPUT} font-mono ${
                formErrors.whatsapp ? 'border-error focus:border-error' : ''
              }`}
            />
            {formErrors.whatsapp && (
              <p className="mt-1 text-xs text-error" role="alert">
                {formErrors.whatsapp}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSaving}
              onClick={closeFormDialog}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSaving}
              disabled={isSaving}
            >
              <SwapText
                text={
                  isSaving
                    ? 'Saving...'
                    : editingContact
                    ? 'Save changes'
                    : 'Add contact'
                }
                labels={
                  editingContact
                    ? ['Save changes', 'Saving...']
                    : ['Add contact', 'Saving...']
                }
              />
            </Button>
          </div>
        </form>
      </Dialog>

      {/* DELETE CONFIRMATION DIALOG */}
      <Dialog
        isOpen={Boolean(contactToDelete)}
        onClose={() => !isDeleting && setContactToDelete(null)}
        title="Delete Support Contact"
        size="sm"
        className={ADMIN_DIALOG_CLASS}
      >
        <div className="space-y-5">
          <p className="text-sm text-text leading-relaxed">
            Remove <strong className="font-semibold">{contactToDelete?.name}</strong> from the
            public Support page?
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isDeleting}
              onClick={() => setContactToDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="md"
              isLoading={isDeleting}
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              Delete
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
