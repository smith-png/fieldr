import { describe, expect, it } from 'vitest'
import { ACADEMIC_YEARS, ACADEMIC_YEAR_VALUES, getAcademicYearLabel } from './academicYears'

describe('getAcademicYearLabel', () => {
  it('returns the label for each known year', () => {
    expect(getAcademicYearLabel('1st')).toBe('1st Year')
    expect(getAcademicYearLabel('2nd')).toBe('2nd Year')
    expect(getAcademicYearLabel('3rd')).toBe('3rd Year')
    expect(getAcademicYearLabel('Final')).toBe('Final Year')
  })
  it('returns unknown and empty values unchanged', () => {
    expect(getAcademicYearLabel('4th')).toBe('4th')
    expect(getAcademicYearLabel('')).toBe('')
    expect(getAcademicYearLabel('final')).toBe('final')
  })
})

describe('academic year constants', () => {
  it('keeps the values list in sync with the definitions', () => {
    expect(ACADEMIC_YEARS.map((y) => y.value)).toEqual([...ACADEMIC_YEAR_VALUES])
  })
})
