export const heatingFields = [
  {
    key: 'make',
    label: 'Manufacturer',
    placeholder: 'e.g. Worcester Bosch',
    max: 100,
  },
  {
    key: 'model',
    label: 'Model',
    placeholder: 'e.g. Greenstar 2000',
    max: 100,
  },
  {
    key: 'installationYear',
    label: 'Installation year (approximate)',
    placeholder: 'e.g. 2020',
    max: 4,
  },
  { key: 'fuel', label: 'Fuel', placeholder: '', max: 40 },
  { key: 'boilerType', label: 'Boiler type', placeholder: '', max: 40 },
  { key: 'outputKw', label: 'Output (kW)', placeholder: 'e.g. 25', max: 12 },
  {
    key: 'serialNumber',
    label: 'Serial number',
    placeholder: 'If known',
    max: 100,
  },
  {
    key: 'notes',
    label: 'Other details',
    placeholder: 'Anything else about your boiler',
    max: 500,
  },
] as const
export type HeatingKey = (typeof heatingFields)[number]['key']
export type HeatingDetails = Record<HeatingKey, string>
export type HeatingRecord = {
  details: HeatingDetails
  updatedAt: string
  version: string
  source: 'customer'
}
export const emptyHeating = (): HeatingDetails =>
  Object.fromEntries(
    heatingFields.map(({ key }) => [key, '']),
  ) as HeatingDetails
export const heatingName = (details: HeatingDetails) =>
  [details.make, details.model].filter(Boolean).join(' ')
export const fuelOptions = ['Natural gas', 'LPG', 'Oil', 'Electric', 'Other']
export const boilerTypes = ['Combi', 'System', 'Regular / heat-only', 'Other']
export function validateHeating(
  input: unknown,
): { details: HeatingDetails } | { error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return { error: 'Enter your boiler details.' }
  const data = input as Record<string, unknown>
  if (
    Object.keys(data).some(
      (key) => !heatingFields.some((field) => field.key === key),
    )
  )
    return { error: 'Unrecognised boiler detail.' }
  const details = emptyHeating()
  for (const field of heatingFields) {
    const value = data[field.key] ?? ''
    if (
      typeof value !== 'string' ||
      value.length > field.max ||
      // eslint-disable-next-line no-control-regex -- deliberately reject non-printing characters.
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)
    )
      return { error: 'Check ' + field.label.toLowerCase() + '.' }
    details[field.key] = value.trim()
  }
  if (!Object.values(details).some(Boolean))
    return { error: 'Enter at least one boiler detail.' }
  if (
    details.installationYear &&
    (!/^\d{4}$/.test(details.installationYear) ||
      Number(details.installationYear) < 1900 ||
      Number(details.installationYear) > new Date().getFullYear())
  )
    return { error: 'Enter a valid installation year or leave it blank.' }
  if (
    details.outputKw &&
    (!/^\d+(\.\d{1,2})?$/.test(details.outputKw) ||
      Number(details.outputKw) <= 0 ||
      Number(details.outputKw) > 10000)
  )
    return { error: 'Enter a valid output in kW or leave it blank.' }
  if (details.fuel && !fuelOptions.includes(details.fuel))
    return { error: 'Choose a fuel from the list.' }
  if (details.boilerType && !boilerTypes.includes(details.boilerType))
    return { error: 'Choose a boiler type from the list.' }
  return { details }
}
