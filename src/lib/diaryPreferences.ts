import type { Staff } from './dispatchData'
import { engineerName } from './dispatchMap'

export type DiaryPreferences = {
  order: string[]
  visibility: Record<string, boolean>
}
export const diaryPreferenceKey = 'whitfieldos.diary.preferences.v1'
export const emptyPreferences: DiaryPreferences = { order: [], visibility: {} }
const rank = (staff: Staff) => {
  const name = engineerName(staff.name).toLowerCase()
  return name.startsWith('george ') || name === 'george'
    ? 0
    : /^(jove|joe)(\s|$)/.test(name)
      ? 1
      : 2
}
const placeholder = (staff: Staff) => {
  const name = engineerName(staff.name).trim()
  return (
    !name ||
    /^[-\s]+$/.test(name) ||
    /^(office|maps tv|maps)$/i.test(name) ||
    /^\(office\)/i.test(staff.name)
  )
}
export const defaultVisible = (staff: Staff) =>
  !staff.hidden && !placeholder(staff)
export function orderedStaff(staff: Staff[], preferences: DiaryPreferences) {
  const positions = new Map(preferences.order.map((id, i) => [id, i]))
  return [...staff].sort(
    (a, b) =>
      (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity) ||
      rank(a) - rank(b) ||
      engineerName(a.name).localeCompare(engineerName(b.name)),
  )
}
export function visibleStaff(staff: Staff[], preferences: DiaryPreferences) {
  return orderedStaff(staff, preferences).filter(
    (s) => preferences.visibility[s.id] ?? defaultVisible(s),
  )
}
export function moveStaff(
  staff: Staff[],
  preferences: DiaryPreferences,
  id: string,
  offset: -1 | 1,
): DiaryPreferences {
  const order = orderedStaff(staff, preferences).map((s) => s.id)
  const i = order.indexOf(id),
    next = i + offset
  if (i < 0 || next < 0 || next >= order.length) return preferences
  ;[order[i], order[next]] = [order[next], order[i]]
  return {
    ...preferences,
    order: [...order, ...preferences.order.filter((x) => !order.includes(x))],
  }
}
export function loadDiaryPreferences(): DiaryPreferences {
  try {
    const raw = JSON.parse(localStorage.getItem(diaryPreferenceKey) || 'null')
    if (
      !raw ||
      !Array.isArray(raw.order) ||
      !raw.visibility ||
      typeof raw.visibility !== 'object'
    )
      return emptyPreferences
    return {
      order: [
        ...new Set<string>(
          raw.order.filter((x: unknown): x is string => typeof x === 'string'),
        ),
      ],
      visibility: Object.fromEntries(
        Object.entries(raw.visibility).filter(
          (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
        ),
      ),
    }
  } catch {
    return emptyPreferences
  }
}
export function saveDiaryPreferences(value: DiaryPreferences) {
  try {
    localStorage.setItem(diaryPreferenceKey, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
