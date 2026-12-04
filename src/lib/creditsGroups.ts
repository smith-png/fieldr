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
 * Anyone with an organizer role goes to Tournament Organizers, whether they were added as a
 * main person or a contributor. Other main people go to Core team, and the rest to Contributors.
 * Input order is kept.
 */
export function groupCredits(people: CreditPerson[]): CreditGroups {
  const core: CreditPerson[] = []
  const organizers: CreditPerson[] = []
  const contributors: CreditPerson[] = []
  for (const person of people) {
    if (isOrganizerRole(person.role)) organizers.push(person)
    else if (person.kind === 'core') core.push(person)
    else contributors.push(person)
  }
  return { core, organizers, contributors }
}
