import { describe, expect, it } from 'vitest'
import { groupCredits, isOrganizerRole } from './creditsGroups'
import type { CreditPerson } from '../types'

const person = (id: string, kind: CreditPerson['kind'], role?: string): CreditPerson => ({
  id,
  kind,
  name: id,
  role,
  sort_order: 0,
  created_at: ''
})

describe('credits groups', () => {
  it('matches organizer roles loosely', () => {
    expect(isOrganizerRole('Tournament Organizers')).toBe(true)
    expect(isOrganizerRole('  tournament   organiser ')).toBe(true)
    expect(isOrganizerRole('Organizer')).toBe(false)
    expect(isOrganizerRole(null)).toBe(false)
  })

  it('puts organizer roles first, then core, then contributors', () => {
    const groups = groupCredits([
      person('a', 'core', 'Tournament Organizers'),
      person('b', 'contributor', 'Tournament Organizers'),
      person('c', 'contributor', 'Photographer'),
      person('d', 'contributor'),
      person('e', 'core', 'Head Organizer')
    ])
    expect(groups.core.map((p) => p.id)).toEqual(['e'])
    expect(groups.organizers.map((p) => p.id)).toEqual(['a', 'b'])
    expect(groups.contributors.map((p) => p.id)).toEqual(['c', 'd'])
  })
})
