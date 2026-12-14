import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { getFieldErrors } from '@/api/client'

/** Applies backend field errors (422/409) next to the matching form fields. Returns true if any were applied. */
export function applyServerErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, fields: string[]) {
  const errors = getFieldErrors(error)
  let applied = false
  for (const [field, message] of Object.entries(errors)) {
    if (fields.includes(field)) {
      setError(field as Path<T>, { type: 'server', message })
      applied = true
    }
  }
  return applied
}
