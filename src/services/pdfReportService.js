import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatDate, formatPdfCurrency } from './formatters'

async function captureSvgAsPng(containerEl) {
  if (!containerEl) return null
  const svgs = Array.from(containerEl.querySelectorAll('svg'))
  if (svgs.length === 0) return null

  // Pick the largest SVG inside the container (skipping small legend icon SVGs)
  let svg = null
  let maxArea = 0
  for (const candidate of svgs) {
    const r = candidate.getBoundingClientRect()
    const area = r.width * r.height
    if (area > maxArea) {
      maxArea = area
      svg = candidate
    }
  }
  if (!svg || maxArea === 0) return null

  const rect = svg.getBoundingClientRect()
  const width = Math.round(rect.width)
  const height = Math.round(rect.height)

  const cloned = svg.cloneNode(true)
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  cloned.setAttribute('width', String(width))
  cloned.setAttribute('height', String(height))

  const serialized = new XMLSerializer().serializeToString(cloned)
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = reject
      image.src = url
    })

    const scale = 2
    const canvas = document.createElement('canvas')
    canvas.width = width * scale
    canvas.height = height * scale
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0, width, height)

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width,
      height,
    }
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function exportFinancialReportPdf({
  summary,
  categoryExpenses,
  transactions,
  currency,
  periodLabel,
  userName,
  chartContainer,
  hasChartData = true,
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 14
  const contentWidth = pageWidth - marginX * 2
  const generatedOn = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date())

  // Top Header Banner (Page 1)
  doc.setFillColor(79, 70, 229) // Indigo 600
  doc.rect(0, 0, pageWidth, 30, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('SpendWise', marginX, 13)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text('Personal Finance & Expense Report', marginX, 20)

  doc.setFontSize(9)
  doc.text(`Period: ${periodLabel}`, pageWidth - marginX, 12, { align: 'right' })
  doc.text(`Generated: ${generatedOn}`, pageWidth - marginX, 18, { align: 'right' })
  if (userName) {
    doc.text(`Account: ${userName}`, pageWidth - marginX, 24, { align: 'right' })
  }

  let cursorY = 38

  // Executive Summary Cards
  const cardGap = 4
  const cardWidth = (contentWidth - cardGap * 2) / 3
  const cards = [
    {
      label: 'Total Income',
      value: formatPdfCurrency(summary.totalIncome, currency),
      accent: [16, 185, 129], // Emerald
    },
    {
      label: 'Total Expenses',
      value: formatPdfCurrency(summary.totalExpenses, currency),
      accent: [225, 29, 72], // Rose
    },
    {
      label: 'Remaining Balance',
      value: formatPdfCurrency(summary.totalBalance, currency),
      accent: [79, 70, 229], // Indigo
    },
  ]

  cards.forEach((card, idx) => {
    const x = marginX + idx * (cardWidth + cardGap)
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(226, 232, 240)
    doc.roundedRect(x, cursorY, cardWidth, 21, 2.5, 2.5, 'FD')

    doc.setFillColor(...card.accent)
    doc.rect(x, cursorY + 3, 1.5, 15, 'F')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(100, 116, 139)
    doc.text(card.label, x + 5, cursorY + 7.5)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(15, 23, 42)
    doc.text(card.value, x + 5, cursorY + 15.5)
  })

  cursorY += 27

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  doc.text(
    `Savings Rate: ${summary.savingsRate.toFixed(1)}%   |   Transactions Included: ${transactions.length}   |   Currency: ${currency}`,
    marginX,
    cursorY
  )
  cursorY += 8

  // Income vs Expenses Chart (skip when there is no chart data)
  const chartImage = hasChartData ? await captureSvgAsPng(chartContainer) : null
  if (chartImage) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    doc.setTextColor(15, 23, 42)
    doc.text('Income vs Expenses Chart', marginX, cursorY)
    cursorY += 3

    const maxChartHeight = 64
    const aspectRatio = chartImage.height / chartImage.width
    const renderHeight = Math.min(contentWidth * aspectRatio, maxChartHeight)
    const renderWidth = renderHeight / aspectRatio
    const chartX = marginX + (contentWidth - renderWidth) / 2

    doc.setDrawColor(226, 232, 240)
    doc.roundedRect(marginX, cursorY, contentWidth, renderHeight + 4, 2, 2, 'S')
    doc.addImage(chartImage.dataUrl, 'PNG', chartX, cursorY + 2, renderWidth, renderHeight)
    cursorY += renderHeight + 10
  }

  // Category-wise Expense Breakdown Table
  if (cursorY > pageHeight - 60) {
    doc.addPage()
    cursorY = 22
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11.5)
  doc.setTextColor(15, 23, 42)
  doc.text('Category-wise Expense Breakdown', marginX, cursorY)
  cursorY += 3

  const categoryRows = categoryExpenses.length
    ? categoryExpenses.map((cat) => [
        cat.name,
        `${cat.percentage.toFixed(1)}%`,
        formatPdfCurrency(cat.value, currency),
      ])
    : [['No expenses recorded for this period', '0.0%', formatPdfCurrency(0, currency)]]

  autoTable(doc, {
    startY: cursorY,
    head: [['Category', 'Share of Spend', 'Total Amount']],
    body: categoryRows,
    tableWidth: contentWidth,
    margin: { left: marginX, right: marginX, top: 20, bottom: 18 },
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: { top: 3, right: 4, bottom: 3, left: 4 },
      textColor: [30, 41, 59],
      valign: 'middle',
      overflow: 'ellipsize',
    },
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.5, halign: 'left' },
      1: { cellWidth: contentWidth * 0.23, halign: 'center' },
      2: { cellWidth: contentWidth * 0.27, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(hookData) {
      if (hookData.section === 'head') {
        if (hookData.column.index === 1) {
          hookData.cell.styles.halign = 'center'
        } else if (hookData.column.index === 2) {
          hookData.cell.styles.halign = 'right'
        } else {
          hookData.cell.styles.halign = 'left'
        }
      }
    },
  })

  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 10

  // Complete Transaction Details Table
  if (cursorY > pageHeight - 50) {
    doc.addPage()
    cursorY = 22
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11.5)
  doc.setTextColor(15, 23, 42)
  doc.text('Transaction Details', marginX, cursorY)
  cursorY += 3

  const transactionRows = transactions.length
    ? transactions.map((tx) => [
        formatDate(tx.date),
        tx.title,
        tx.category,
        tx.type === 'income' ? 'Income' : 'Expense',
        tx.paymentMethod || '-',
        `${tx.type === 'income' ? '+' : '-'}${formatPdfCurrency(tx.amount, currency)}`,
      ])
    : [['-', 'No transactions found for the selected reporting period', '-', '-', '-', '-']]

  autoTable(doc, {
    startY: cursorY,
    head: [['Date', 'Title', 'Category', 'Type', 'Method', 'Amount']],
    body: transactionRows,
    margin: { left: marginX, right: marginX, top: 20, bottom: 18 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 25 },
      1: { cellWidth: 48 },
      2: { cellWidth: 34 },
      3: { cellWidth: 18 },
      4: { cellWidth: 27 },
      5: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(hookData) {
      if (hookData.section === 'body' && hookData.column.index === 5) {
        const val = String(hookData.cell.raw || '')
        if (val.startsWith('+')) {
          hookData.cell.styles.textColor = [5, 150, 105]
        } else if (val.startsWith('-')) {
          hookData.cell.styles.textColor = [225, 29, 72]
        }
      }
    },
  })

  // Running headers (pages 2+) and footers with page numbers (all pages)
  const totalPages = doc.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)

    if (i > 1) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(79, 70, 229)
      doc.text('SpendWise Financial Report', marginX, 11)

      doc.setFont('helvetica', 'normal')
      doc.setTextColor(100, 116, 139)
      doc.text(`Period: ${periodLabel}`, pageWidth - marginX, 11, { align: 'right' })

      doc.setDrawColor(226, 232, 240)
      doc.line(marginX, 14, pageWidth - marginX, 14)
    }

    doc.setDrawColor(226, 232, 240)
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(`SpendWise • Generated ${generatedOn}`, marginX, pageHeight - 8)
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    })
  }

  const slug = periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  doc.save(`spendwise-financial-report-${slug || 'all'}.pdf`)
}
