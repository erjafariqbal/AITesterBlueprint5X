// jsPDF's built-in Helvetica covers Latin-1 only, so other characters are swapped for safe ones.
const clean = (value) => String(value ?? '')
  .replace(/₹\s?/g, 'Rs ')
  .replace(/[–—]/g, '-')
  .replace(/[·•]/g, '-')
  .replace(/…/g, '...')
  .replace(/[‘’]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/[^\x00-\xFF]/g, '?')

export async function exportReportPdf({ subtitle, generated, filters, summary, total, rounds, resumes, jobs, fileName }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 40
  const pageHeight = doc.internal.pageSize.getHeight()
  const width = doc.internal.pageSize.getWidth() - margin * 2
  const ink = [15, 23, 42]
  const muted = [84, 94, 112]

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.setTextColor(...ink)
  doc.text('Job Tracker Report', margin, 56)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...muted)
  doc.text(clean(subtitle), margin, 74)
  doc.text(clean(`Generated ${generated}`), margin, 88)
  let y = 118

  const heading = (title) => {
    if (y > pageHeight - 100) { doc.addPage(); y = 56 }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...ink)
    doc.text(title, margin, y)
    y += 10
  }

  const table = (head, body, foot) => {
    autoTable(doc, {
      startY: y,
      head: [head.map(clean)],
      body: body.map((row) => row.map(clean)),
      foot: foot ? [foot.map(clean)] : undefined,
      showFoot: 'lastPage',
      theme: 'grid',
      margin: { left: margin, right: margin },
      styles: { font: 'helvetica', fontSize: 9, textColor: ink, lineColor: [226, 232, 240], lineWidth: 0.5, cellPadding: 5 },
      headStyles: { fillColor: [10, 108, 223], textColor: 255, fontStyle: 'bold' },
      footStyles: { fillColor: [241, 245, 249], textColor: ink, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    })
    y = (doc.lastAutoTable?.finalY ?? y) + 30
  }

  heading('Filters used')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...muted)
  for (const line of filters) {
    const lines = doc.splitTextToSize(clean(line), width)
    doc.text(lines, margin, y + 8)
    y += lines.length * 13
  }
  y += 26

  heading('Summary')
  table(['Stage', 'Count', '% of Total'], summary.map((r) => [r.title, r.count, r.pct]), ['Total', total, total ? '100%' : '0%'])

  heading('In Progress by Round')
  table(['Round', 'Count'], rounds.map((r) => [r.round, r.count]))

  heading('Resume Performance')
  table(['Resume', 'Applied', 'Interviews', 'Offers', 'Interview Rate'],
    resumes.length ? resumes.map((r) => [r.name, r.applied, r.interviews, r.offers, r.rate]) : [['No jobs match the filters', '', '', '', '']])

  heading('Job Details')
  table(['Company', 'Role', 'Resume', 'Date Applied', 'Status', 'Days Since', 'Salary'],
    jobs.length ? jobs.map((j) => [j.company, j.role, j.resume, j.date, j.status, j.days, j.salary]) : [['No jobs match the filters', '', '', '', '', '', '']])

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...muted)
    doc.text(`Page ${i} of ${pages}`, doc.internal.pageSize.getWidth() - margin, pageHeight - 20, { align: 'right' })
  }
  doc.save(fileName)
}
