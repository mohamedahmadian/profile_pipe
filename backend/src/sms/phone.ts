const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** Normalizes Iranian mobiles to 09xxxxxxxxx; other numbers must be international (+countrycode...). */
export function normalizePhone(raw: string): string | null {
  let value = raw
    .trim()
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[\s\-()]/g, '')
  if (!value) return null

  if (value.startsWith('+98')) value = `0${value.slice(3)}`
  else if (value.startsWith('0098')) value = `0${value.slice(4)}`
  else if (/^98\d{10}$/.test(value)) value = `0${value.slice(2)}`
  else if (/^9\d{9}$/.test(value)) value = `0${value}`

  if (/^09\d{9}$/.test(value)) return value
  if (/^\+[1-9]\d{6,14}$/.test(value)) return value
  return null
}

export function splitRecipients(input: string | string[]): string[] {
  const parts = Array.isArray(input) ? input : input.split(/[\n\r,;،؛]+/)
  return parts.map((p) => p.trim()).filter(Boolean)
}
