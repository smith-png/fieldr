import { describe, expect, it } from 'vitest'
import { reelParticipantsToCsv, reelSubmissionsToCsv } from './reels'
import type { ReelSubmission } from '../../types'

function makeSubmission(overrides: Partial<ReelSubmission> = {}): ReelSubmission {
  return {
    id: 'sub-1',
    full_name: 'Asha Nair',
    roll_no: '23101',
    academic_year: '2nd',
    whatsapp: '9876543210',
    instagram: 'ashanair',
    participation: 'team',
    team_name: 'Frame Craft',
    team_members: [
      {
        name: 'Rohan Das',
        roll_no: '23102',
        academic_year: '3rd',
        whatsapp: '9123456789'
      },
      {
        name: 'Legacy Member',
        roll_no: '23103'
      }
    ],
    concept: 'Behind the scenes of practice week',
    ref_code: 'R-0001',
    reel_title: '',
    reel_url: '',
    category: 'General',
    description: '',
    music_credit: '',
    consent_original: true,
    consent_rules: true,
    consent_share: false,
    status: 'approved',
    admin_note: 'Confirmed on WhatsApp',
    created_at: '2026-12-08T10:00:00Z',
    reviewed_at: '2026-12-08T11:00:00Z',
    edited_at: '2026-12-08T12:30:00Z',
    edit_count: 2,
    ...overrides
  }
}

describe('reelSubmissionsToCsv', () => {
  it('keeps all original columns in order and appends the new registration columns', () => {
    const csv = reelSubmissionsToCsv([makeSubmission()])
    const [headerLine, rowLine] = csv.split('\r\n')

    expect(headerLine).toBe(
      [
        'Submitted',
        'Status',
        'Name',
        'Roll no',
        'Year',
        'WhatsApp',
        'Type',
        'Team name',
        'Team members',
        'Reel title',
        'Reel link',
        'Category',
        'Description',
        'Music credit',
        'Admin note',
        'Ref',
        'Instagram',
        'Concept',
        'Participants',
        'Reviewed',
        'Consent',
        'Edited at',
        'Edit count'
      ]
        .map((c) => `"${c}"`)
        .join(',')
    )

    expect(rowLine).toContain('"Rohan Das (23102, 3rd); Legacy Member (23103)"')
    expect(rowLine).toContain('"R-0001"')
    expect(rowLine).toContain('"ashanair"')
    expect(rowLine).toContain('"Behind the scenes of practice week"')
    expect(rowLine).toContain('"3"')
    expect(rowLine).toContain('"2026-12-08T11:00:00Z"')
    expect(rowLine).toContain('"original: yes, rules: yes, share: no"')
    expect(rowLine).toContain('"2026-12-08T12:30:00Z","2"')
  })

  it('neutralises spreadsheet formulas in user-supplied fields', () => {
    const csv = reelSubmissionsToCsv([
      makeSubmission({
        full_name: '=CMD()',
        concept: '+1+1'
      })
    ])
    expect(csv).toContain('"\'=CMD()"')
    expect(csv).toContain('"\'+1+1"')
  })
})

describe('reelParticipantsToCsv', () => {
  it('outputs one row per person with Lead and Member roles', () => {
    const solo = makeSubmission({
      id: 'sub-2',
      full_name: 'Kiran Rao',
      roll_no: '24010',
      academic_year: '1st',
      whatsapp: '9000011111',
      participation: 'solo',
      team_name: '',
      team_members: [],
      ref_code: 'R-0002',
      status: 'pending'
    })
    const csv = reelParticipantsToCsv([makeSubmission(), solo])
    const lines = csv.split('\r\n')

    expect(lines).toHaveLength(5)
    expect(lines[0]).toBe(
      '"Ref","Entrant","Role","Name","Roll","Year","WhatsApp","Category","Status"'
    )
    expect(lines[1]).toBe(
      '"R-0001","Frame Craft","Lead","Asha Nair","23101","2nd","9876543210","General","Confirmed"'
    )
    expect(lines[2]).toBe(
      '"R-0001","Frame Craft","Member","Rohan Das","23102","3rd","9123456789","General","Confirmed"'
    )
    expect(lines[3]).toBe(
      '"R-0001","Frame Craft","Member","Legacy Member","23103","","","General","Confirmed"'
    )
    expect(lines[4]).toBe(
      '"R-0002","Kiran Rao","Lead","Kiran Rao","24010","1st","9000011111","General","Pending"'
    )
  })
})
