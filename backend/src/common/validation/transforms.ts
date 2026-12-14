import { Transform } from 'class-transformer'

const isString = (value: unknown): value is string => typeof value === 'string'

/** Trims surrounding whitespace of string values. */
export const Trim = () => Transform(({ value }) => (isString(value) ? value.trim() : value))

export const ToLowerCase = () => Transform(({ value }) => (isString(value) ? value.toLowerCase() : value))

export const ToUpperCase = () => Transform(({ value }) => (isString(value) ? value.toUpperCase() : value))

const toLatin = (text: string) =>
  text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

/** Converts Persian / Arabic digits to English digits (and trims), so "۰۹۱۲" and "0912" are the same value. */
export const ToLatinDigits = () => Transform(({ value }) => (isString(value) ? toLatin(value.trim()) : value))

/** Trims strings and turns empty strings into null (so optional text fields are stored as NULL). */
export const EmptyToNull = () =>
  Transform(({ value }) => {
    if (!isString(value)) return value
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  })
