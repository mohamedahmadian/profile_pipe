/** Persian number formatting helpers shared by the sales screens. */

export const toLatinDigits = (text: string) =>
  text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

/** Text typed as a number -> plain JS number text: Persian digits and the Persian decimal point «٫» are converted, «٬» and «,» removed. */
export const toNumberText = (text: string) => toLatinDigits(text).replace(/٫/g, '.').replace(/[٬,\s]/g, '')

/** 1234567 -> «۱٬۲۳۴٬۵۶۷». */
export const formatNumber = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('fa-IR'))

/** 1234567 -> «۱٬۲۳۴٬۵۶۷ ریال». */
export const formatRial = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toLocaleString('fa-IR')} ریال`)

/** Weight in kilograms with at most 3 decimals: «۱٬۲۶۳ کیلوگرم». */
export const formatKg = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : `${n.toLocaleString('fa-IR', { maximumFractionDigits: 3 })} کیلوگرم`

/** "1,234,567" -> 1234567 (accepts Persian digits and separators); NaN when empty or invalid. */
export const parseAmount = (text: string) => Number(toNumberText(text))
