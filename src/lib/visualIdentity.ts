// Presentation only: names are already loaded for the diary. Unknown engineers
// use their stable provider ID, never display order or status.
export function engineerTone(id: string, name = '') {
  if (/\bgeorge\b/i.test(name)) return 'var(--w-engineer-george)'
  if (/\bjove\b/i.test(name)) return 'var(--w-engineer-jove)'
  if (!id) return 'var(--w-neutral-strong)'
  let hash = 0
  for (const ch of id) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0
  return 'var(--w-engineer-' + (3 + (hash % 6)) + ')'
}
