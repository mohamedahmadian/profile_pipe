import { useEffect, useState } from 'react'

/**
 * Whole seconds left until `target` (ISO date), ticking every second. `offsetMs` = serverTime - clientTime, so a wrong
 * device clock does not distort timers that the server enforces.
 */
export function useSecondsLeft(target: string | null | undefined, offsetMs = 0) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  if (!target) return 0
  return Math.max(0, Math.ceil((Date.parse(target) - (now + offsetMs)) / 1000))
}
