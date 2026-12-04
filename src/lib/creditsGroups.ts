import type { CreditPerson } from '../types'

/** True when a role reads "Tournament Organizer(s)" (also "organiser"), ignoring case and spacing. */
export function isOrganizerRole(role?: string | null): boolean {
  return /tournament\s+organi[sz]ers?/i.test(role ?? '')
}

export interface CreditGroups {
  core: CreditPerson[]
  organizers: CreditPerson[]
  contributors: CreditPerson[]
}

/**
 * Splits the credits list into the three public groups.
 * Core people always stay in Core team. Everyone else with an organizer role goes to
 * Tournament Organizers, and the rest go to Contributors. Input order is kept.
 */
export function groupCredits(people: CreditPerson[]): CreditGroups {
  const core: CreditPerson[] = []
  const organizers: CreditPerson[] = []
  const contributors: CreditPerson[] = []
  for (const person of people) {
    if (person.kind === 'core') core.push(person)
    else if (isOrganizerRole(person.role)) organizers.push(person)
    else contributors.push(person)
  }
  return { core, organizers, contributors }
}
