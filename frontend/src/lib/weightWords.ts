import { integerToWords } from '@/lib/numberWords'

/**
 * Ton equivalent of a kilogram weight, shown only from 1 ton up.
 * 920 -> '' ; 1200 -> «یک تن و دویست کیلو» ; 15320 -> «۱۵ تن و سیصد و بیست کیلو»
 */
export function kgToTonWords(kg: number | null | undefined): string {
  if (kg === null || kg === undefined || !Number.isFinite(kg)) return ''
  const rounded = Math.round(kg)
  if (rounded < 1000) return ''
  const tons = Math.floor(rounded / 1000)
  const rest = rounded % 1000
  const tonLabel = tons === 1 ? 'یک' : tons.toLocaleString('fa-IR')
  if (rest === 0) return `${tonLabel} تن`
  return `${tonLabel} تن و ${integerToWords(String(rest))} کیلو`
}

/** Signed weight difference vs approximate: «۲۰۰ کیلو کمتر» / «۲۰۰ کیلو بیشتر». */
export function kgDiffWords(exactKg: number | null | undefined, approxKg: number | null | undefined): string {
  if (exactKg === null || exactKg === undefined || approxKg === null || approxKg === undefined) return ''
  const diff = Math.round(exactKg - approxKg)
  if (diff === 0) return ''
  const abs = Math.abs(diff).toLocaleString('fa-IR')
  return diff < 0 ? `${abs} کیلو کمتر` : `${abs} کیلو بیشتر`
}
