export function maxUploadBytes() {
  const mb = Number(process.env.MAX_UPLOAD_MB ?? 2)
  return (Number.isFinite(mb) && mb > 0 ? mb : 2) * 1024 * 1024
}

export function maxUploadMb() {
  return Math.round(maxUploadBytes() / 1024 / 1024)
}
