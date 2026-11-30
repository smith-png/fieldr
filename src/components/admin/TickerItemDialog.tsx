import React from 'react'
import { Button, Dialog } from '../ui'
import type { CarouselItem } from '../../types'

interface TickerItemDialogProps {
  isOpen: boolean
  editingItem: CarouselItem | null
  itemText: string
  isSaving: boolean
  onItemTextChange: (value: string) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void | Promise<void>
}

export const TickerItemDialog: React.FC<TickerItemDialogProps> = ({
  isOpen,
  editingItem,
  itemText,
  isSaving,
  onItemTextChange,
  onClose,
  onSubmit
}) => {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => {
        if (!isSaving) {
          onClose()
        }
      }}
      title={editingItem ? 'Edit Ticker Item' : 'New Ticker Item'}
      size="md"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="setup-ticker-item-text"
              className="text-sm font-medium text-text"
            >
              Ticker text
            </label>
            <span
              className={`font-mono text-xs tabular-nums ${
                itemText.length > 80 ? 'text-error' : 'text-muted'
              }`}
            >
              {itemText.length} / 80
            </span>
          </div>
          <input
            id="setup-ticker-item-text"
            type="text"
            maxLength={80}
            value={itemText}
            onChange={(e) => onItemTextChange(e.target.value)}
            placeholder="e.g. SQUAD REGISTRATIONS CLOSING SOON"
            required
            autoFocus
            disabled={isSaving}
            className="w-full min-h-[44px] bg-bg border border-border rounded-2xl px-4 py-2.5 text-sm text-text focus:outline-none focus:border-accent-bright disabled:opacity-50"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isSaving}
            onClick={onClose}
            className="rounded-full"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isSaving}
            isLoading={isSaving}
            className="rounded-full px-4"
          >
            Save item
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
