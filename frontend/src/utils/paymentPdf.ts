import jsPDF from 'jspdf';
import { formatBdDateTime } from './dateTime';

interface PaymentReceiptPdfData {
  transactionId: string;
  invoiceNumber?: string;
  bookingNumber?: string;
  amount: number;
  currency?: string;
  method: string;
  methodDisplay?: string;
  customerName?: string;
  customerPhone?: string;
  electricianName?: string;
  serviceAddress?: string;
  serviceDescription?: string;
  paidAt?: string;
  metadata?: {
    provider?: string;
    accountNumber?: string;
    cardBrand?: string;
    cardLast4?: string;
    cardHolder?: string;
    [key: string]: any;
  };
}

export const generatePaymentPdf = (data: PaymentReceiptPdfData) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  // --- Top Header ---
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(245, 158, 11); // amber-500 accent
  doc.rect(0, 26, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('VoltFix', margin, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text('OFFICIAL PAYMENT RECEIPT', pageWidth - margin, 16.5, { align: 'right' });

  let y = 40;

  // --- Hero Amount Card ---
  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, 28, 3, 3, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL AMOUNT PAID', margin + 6, y + 8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(`BDT ${Number(data.amount || 0).toFixed(2)}`, margin + 6, y + 18);

  const dateStr = `${formatBdDateTime(data.paidAt || new Date())} (BST)`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Paid on ${dateStr}`, margin + 6, y + 24);

  // Green PAID badge
  doc.setFillColor(16, 185, 129);
  doc.roundedRect(pageWidth - margin - 28, y + 6, 22, 7, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('PAID', pageWidth - margin - 17, y + 10.7, { align: 'center' });

  y += 36;

  // --- Two-Column Party Cards ---
  const colWidth = (contentWidth - 6) / 2;

  // Left: Customer
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, colWidth, 34, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('BILLED TO', margin + 5, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customerName || 'VoltFix Customer', margin + 5, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (data.customerPhone) {
    doc.text(data.customerPhone, margin + 5, y + 20);
  }
  if (data.serviceAddress) {
    const addrLines = doc.splitTextToSize(data.serviceAddress, colWidth - 10);
    doc.text(addrLines.slice(0, 2), margin + 5, y + 26);
  }

  // Right: Specialist
  const rightX = margin + colWidth + 6;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(rightX, y, colWidth, 34, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('SERVICE SPECIALIST', rightX + 5, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.electricianName || 'Verified Specialist', rightX + 5, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (data.serviceDescription) {
    const descLines = doc.splitTextToSize(data.serviceDescription, colWidth - 10);
    doc.text(descLines.slice(0, 2), rightX + 5, y + 21);
  } else {
    doc.text('Home & Commercial Service', rightX + 5, y + 21);
  }

  y += 42;

  // --- Payment Details Table ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Transaction Details', margin, y);
  y += 4;

  const rows: Array<[string, string]> = [
    ['Transaction ID', data.transactionId || 'N/A'],
    ['Invoice Number', data.invoiceNumber || 'N/A'],
    ['Booking Reference', data.bookingNumber || 'N/A'],
    ['Payment Method', data.methodDisplay || data.method || 'N/A'],
  ];

  if (data.metadata?.provider) {
    rows.push(['Payment Channel', String(data.metadata.provider)]);
  }
  if (data.metadata?.accountNumber) {
    rows.push(['Account / Wallet', String(data.metadata.accountNumber)]);
  }
  if (data.metadata?.cardLast4) {
    rows.push([
      'Card',
      `${data.metadata.cardBrand || 'Card'} •••• ${data.metadata.cardLast4}`,
    ]);
  }

  rows.forEach(([label, value], idx) => {
    const rowY = y + idx * 9;
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, rowY, contentWidth, 9, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, rowY + 9, pageWidth - margin, rowY + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(label, margin + 4, rowY + 6);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(String(value), pageWidth - margin - 4, rowY + 6, { align: 'right' });
  });

  // --- Footer ---
  const footerY = pageHeight - 22;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 6, pageWidth - margin, footerY - 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Thank you for choosing VoltFix!', pageWidth / 2, footerY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This is an electronically generated receipt. No signature is required.',
    pageWidth / 2,
    footerY + 5,
    { align: 'center' }
  );

  const fileName = `VoltFix-Receipt-${data.invoiceNumber || data.transactionId || 'payment'}.pdf`;
  doc.save(fileName);
};
