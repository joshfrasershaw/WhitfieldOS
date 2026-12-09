import { describe, expect, it } from 'vitest'
import { emptyPreferences, moveStaff, visibleStaff } from './diaryPreferences'
import type { Staff } from './dispatchData'
const staff: Staff[] = [
  '(3) - -',
  '(Office) -',
  'Maps TV',
  '(2) - Jove Roberts',
  '(1) - George Whitfield',
].map((name, i) => ({
  id: String(i),
  name,
  point: null,
  locationAt: '',
  status: '',
}))
describe('diary display preferences', () => {
  it('defaults to George, then Jove, without office placeholders', () => {
    expect(visibleStaff(staff, emptyPreferences).map((s) => s.id)).toEqual([
      '4',
      '3',
    ])
  })
  it('supports custom order, hiding and restoring without deleting staff', () => {
    const next = moveStaff(staff, emptyPreferences, '3', -1)
    expect(visibleStaff(staff, next).map((s) => s.id)).toEqual(['3', '4'])
    expect(
      visibleStaff(staff, {
        ...next,
        visibility: { '4': false, '2': true },
      }).map((s) => s.id),
    ).toEqual(['3', '2'])
    expect(staff).toHaveLength(5)
  })
})
