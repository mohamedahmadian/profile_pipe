/** Numbers written out in Persian words, e.g. 1400 -> «هزار و چهارصد». Used under numeric inputs. */

const ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه', 'ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده']
const TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود']
const HUNDREDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد']
const SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون', 'کوآدریلیون']

/** Words for 1..999. */
function underThousand(n: number) {
  const parts: string[] = []
  if (n >= 100) parts.push(HUNDREDS[Math.floor(n / 100)])
  const rest = n % 100
  if (rest >= 20) {
    parts.push(TENS[Math.floor(rest / 10)])
    if (rest % 10) parts.push(ONES[rest % 10])
  } else if (rest > 0) {
    parts.push(ONES[rest])
  }
  return parts.join(' و ')
}

/** Words for a non-negative integer given as a string of digits (any length up to ~18 digits). */
export function integerToWords(digits: string): string {
  const clean = digits.replace(/^0+/, '')
  if (!clean) return 'صفر'
  const groups: string[] = []
  for (let end = clean.length; end > 0; end -= 3) groups.unshift(clean.slice(Math.max(0, end - 3), end))
  if (groups.length > SCALES.length) return ''
  const parts: string[] = []
  groups.forEach((group, index) => {
    const value = Number(group)
    if (value === 0) return
    const scale = SCALES[groups.length - 1 - index]
    // «هزار» alone for 1000, but «یک میلیون».
    if (scale === 'هزار' && value === 1) parts.push('هزار')
    else parts.push(scale ? `${underThousand(value)} ${scale}` : underThousand(value))
  })
  return parts.join(' و ')
}

/** Words for a plain number text such as "1400" or "12.5" («دوازده ممیز پنج»); empty string when there is nothing to say. */
export function numberTextToWords(text: string): string {
  const [integer = '', fraction = ''] = text.split('.')
  if (!integer && !fraction) return ''
  const words = integerToWords(integer || '0')
  if (!words) return ''
  const significant = fraction.replace(/^0+/, '')
  if (!significant) return words
  const leadingZeros = 'صفر '.repeat(fraction.length - significant.length)
  return `${words} ممیز ${leadingZeros}${integerToWords(significant)}`
}
