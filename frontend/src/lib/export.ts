import { formatJalaliDateTime } from './date'

export interface ExportData {
  title: string
  fileName: string
  headers: string[]
  rows: string[][]
  /** Shown under the title (e.g. project name). */
  subtitle?: string
}

const FONT = "'Vazirmatn Variable', 'Vazirmatn', Tahoma, sans-serif"

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function safeFileName(name: string) {
  return name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'export'
}

async function ensureFontLoaded() {
  try {
    await document.fonts.load(`700 14px "Vazirmatn Variable"`, 'آبپتثجچ')
    await document.fonts.load(`400 14px "Vazirmatn Variable"`, 'آبپتثجچ')
    await document.fonts.ready
  } catch {
    /* fall back to system font */
  }
}

/** Builds a printable page (title + table) as an HTML string with inline styles. */
function buildPageHtml(data: ExportData, rows: string[][], pageInfo?: { current: number; total: number }) {
  const head = data.headers
    .map(
      (h) =>
        `<th style="background:#4f46e5;color:#fff;padding:9px 10px;font-size:12px;font-weight:700;text-align:right;border:1px solid #4338ca;">${escapeHtml(h)}</th>`,
    )
    .join('')
  const body = rows
    .map(
      (row, i) =>
        `<tr style="background:${i % 2 ? '#f5f6ff' : '#ffffff'}">${row
          .map(
            (cell) =>
              `<td style="padding:8px 10px;font-size:12px;color:#1c2238;border:1px solid #dfe2f2;text-align:right;vertical-align:top;word-break:break-word;">${escapeHtml(cell)}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('')

  return `
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:14px;border-bottom:3px solid #6366f1;padding-bottom:10px;">
      <div>
        <div style="font-size:20px;font-weight:800;color:#1c2238;">${escapeHtml(data.title)}</div>
        ${data.subtitle ? `<div style="font-size:12px;color:#667090;margin-top:2px;">${escapeHtml(data.subtitle)}</div>` : ''}
      </div>
      <div style="font-size:11px;color:#667090;text-align:left;">
        <div>${escapeHtml(formatJalaliDateTime(new Date()))}</div>
        <div>تعداد رکورد: ${rows.length.toLocaleString('fa-IR')}</div>
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;table-layout:auto;">
      <thead><tr>${head}</tr></thead>
      <tbody>${body}</tbody>
    </table>
    ${pageInfo ? `<div style="margin-top:12px;font-size:11px;color:#667090;text-align:center;">صفحه ${pageInfo.current.toLocaleString('fa-IR')} از ${pageInfo.total.toLocaleString('fa-IR')}</div>` : ''}
  `
}

export async function exportToExcel(data: ExportData) {
  const XLSX = await import('xlsx')
  const sheet = XLSX.utils.aoa_to_sheet([data.headers, ...data.rows])
  sheet['!cols'] = data.headers.map((header, col) => ({
    wch: Math.min(48, Math.max(header.length + 4, ...data.rows.map((r) => (r[col] ?? '').length + 2))),
  }))
  const workbook = XLSX.utils.book_new()
  workbook.Workbook = { Views: [{ RTL: true }] }
  XLSX.utils.book_append_sheet(workbook, sheet, safeFileName(data.title).slice(0, 31))
  XLSX.writeFile(workbook, `${safeFileName(data.fileName)}.xlsx`)
}

/**
 * PDF export. Persian text needs proper shaping, so each page is rendered by the
 * browser (with the Vazirmatn font) and then placed into the PDF as an image.
 */
export async function exportToPdf(data: ExportData) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas')])
  await ensureFontLoaded()

  const PAGE_W = 1123 // A4 landscape @96dpi
  const PAGE_H = 794
  const ROWS_PER_PAGE = 13
  const pages: string[][][] = []
  for (let i = 0; i < data.rows.length; i += ROWS_PER_PAGE) pages.push(data.rows.slice(i, i + ROWS_PER_PAGE))
  if (pages.length === 0) pages.push([])

  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${PAGE_W}px;pointer-events:none;`
  document.body.appendChild(host)

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  try {
    for (let i = 0; i < pages.length; i++) {
      const page = document.createElement('div')
      page.setAttribute('dir', 'rtl')
      page.style.cssText = `width:${PAGE_W}px;height:${PAGE_H}px;box-sizing:border-box;padding:36px 40px;background:#fff;font-family:${FONT};color:#1c2238;overflow:hidden;`
      page.innerHTML = buildPageHtml(data, pages[i], { current: i + 1, total: pages.length })
      host.replaceChildren(page)
      const canvas = await html2canvas(page, { scale: 2, backgroundColor: '#ffffff', logging: false })
      if (i > 0) pdf.addPage('a4', 'landscape')
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 297, 210, undefined, 'FAST')
    }
  } finally {
    host.remove()
  }
  pdf.save(`${safeFileName(data.fileName)}.pdf`)
}

/** Prints the table using the browser print dialog (can also be saved as PDF). */
export async function printTable(data: ExportData) {
  await ensureFontLoaded()

  const root = document.createElement('div')
  root.className = 'print-root'
  root.setAttribute('dir', 'rtl')
  root.style.cssText = `font-family:${FONT};color:#1c2238;`
  root.innerHTML = buildPageHtml(data, data.rows)
  document.body.appendChild(root)
  document.body.classList.add('printing')

  const cleanup = () => {
    document.body.classList.remove('printing')
    root.remove()
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  // Let layout settle before opening the dialog.
  await new Promise((resolve) => setTimeout(resolve, 80))
  window.print()
  // Some browsers don't fire afterprint reliably.
  setTimeout(cleanup, 1500)
}
