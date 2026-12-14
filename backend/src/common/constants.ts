export const API_PREFIX = 'api'

export const DEFAULT_USER_ROLE = 'user'

export const VALIDATION_MESSAGE = 'اطلاعات واردشده معتبر نیست'

/** Public URL (relative to the API host) of a stored file. */
export function fileUrl(fileId: string | null | undefined) {
  return fileId ? `/${API_PREFIX}/files/${fileId}` : null
}
