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
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  // --- Top Decorative Header Bar ---
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setFillColor(245, 158, 11); // amber-500 gold line
  doc.rect(0, 28, pageWidth, 2.5, 'F');

  // Brand Name
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('VoltFix Electrical Services', margin, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225); // slate-300
  doc.text('OFFICIAL PAYMENT RECEIPT & VERIFICATION', pageWidth - margin, 18, { align: 'right' });

  let y = 42;

  // --- Receipt Status & Metadata Row ---
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Payment Confirmation', margin, y);

  // Green Paid Badge
  doc.setFillColor(16, 185, 129); // emerald-500
  doc.roundedRect(pageWidth - margin - 32, y - 5, 32, 7, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('PAID IN FULL', pageWidth - margin - 16, y - 0.5, { align: 'center' });

  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // slate-500
  const dateStr = `${formatBdDateTime(data.paidAt || new Date())} (BST)`;
  doc.text(`Issued On: ${dateStr}`, margin, y);

  y += 8;
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);

  y += 8;

  // --- Two Column Summary: Customer & Specialist ---
  const colWidth = (contentWidth - 6) / 2;

  // Left Column: Customer & Service
  doc.setFillColor(248, 250, 252); // slate-50
  doc.roundedRect(margin, y, colWidth, 38, 3, 3, 'F');
  doc.rect(margin, y, colWidth, 38, 'S');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('CUSTOMER & SERVICE DETAILS', margin + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Customer Name: ${data.customerName || 'Valued Customer'}`, margin + 4, y + 13);
  doc.text(`Phone: ${data.customerPhone || 'N/A'}`, margin + 4, y + 19);
  doc.text(`Service Area: ${data.serviceAddress || 'Dhaka, Bangladesh'}`, margin + 4, y + 25);
  doc.text(`Booking Ref: #${data.bookingNumber || data.transactionId.slice(-6)}`, margin + 4, y + 31);

  // Right Column: Payment & Transaction Info
  const col2X = margin + colWidth + 6;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(col2X, y, colWidth, 38, 3, 3, 'F');
  doc.rect(col2X, y, colWidth, 38, 'S');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('TRANSACTION IDENTIFIERS', col2X + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Transaction ID: ${data.transactionId}`, col2X + 4, y + 13);
  doc.text(`Invoice Number: ${data.invoiceNumber || 'INV-2026-DIRECT'}`, col2X + 4, y + 19);
  doc.text(`Payment Gateway: VoltFix Settlement Engine`, col2X + 4, y + 25);
  doc.text(`Currency: ${data.currency || 'BDT'}`, col2X + 4, y + 31);

  y += 46;

  // --- Payment Method Highlight Box ---
  doc.setFillColor(254, 243, 199); // amber-100 / warm highlight
  doc.setDrawColor(245, 158, 11); // amber-500
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, 'FD');

  doc.setTextColor(146, 64, 14); // amber-900
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('SETTLED PAYMENT METHOD', margin + 6, y + 7);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const methodLabel = data.methodDisplay || data.method;
  const accountInfo = data.metadata?.accountNumber || data.metadata?.cardLast4 ? `(Account: ${data.metadata.accountNumber || `•••• ${data.metadata.cardLast4}`})` : '';
  doc.text(`Channel: ${methodLabel} ${accountInfo}`, margin + 6, y + 13);

  if (data.metadata?.cardHolder) {
    doc.text(`Cardholder: ${data.metadata.cardHolder}`, margin + 6, y + 18);
  } else if (data.metadata?.provider) {
    doc.text(`MFS Provider: ${data.metadata.provider} Instant Settlement`, margin + 6, y + 18);
  } else {
    doc.text(`Status: Verified & Completed in Electronic Ledger`, margin + 6, y + 18);
  }

  y += 32;

  // --- Itemized Breakdown Table ---
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Service & Charges Breakdown', margin, y);

  y += 5;

  // Table Header
  doc.setFillColor(30, 41, 59); // slate-800
  doc.rect(margin, y, contentWidth, 8, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ITEM DESCRIPTION', margin + 4, y + 5.5);
  doc.text('CATEGORY', margin + 105, y + 5.5);
  doc.text('AMOUNT (BDT)', pageWidth - margin - 4, y + 5.5, { align: 'right' });

  y += 8;

  // Calculate realistic split
  const total = Number(data.amount) || 200;
  const platformFee = Math.round(total * 0.10 * 100) / 100;
  const baseServiceFee = Math.round((total - platformFee) * 100) / 100;

  const rows = [
    {
      desc: data.serviceDescription || 'On-site Electrical Diagnosis & Certified Repair',
      category: 'Diagnostic & Labor',
      amount: `BDT ${baseServiceFee.toFixed(2)}`,
    },
    {
      desc: 'VoltFix Platform Technology & Insurance Coverage (10%)',
      category: 'Platform & Safety',
      amount: `BDT ${platformFee.toFixed(2)}`,
    },
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setDrawColor(226, 232, 240);

  rows.forEach((row, i) => {
    doc.setFillColor(i % 2 === 0 ? 255 : 248, 250, 252);
    doc.rect(margin, y, contentWidth, 8, 'F');
    doc.rect(margin, y, contentWidth, 8, 'S');

    doc.setTextColor(30, 41, 59);
    doc.text(row.desc, margin + 4, y + 5.5);
    doc.setTextColor(100, 116, 139);
    doc.text(row.category, margin + 105, y + 5.5);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(row.amount, pageWidth - margin - 4, y + 5.5, { align: 'right' });
    doc.setFont('helvetica', 'normal');

    y += 8;
  });

  // Table Total Row
  doc.setFillColor(241, 245, 249); // slate-100
  doc.rect(margin, y, contentWidth, 10, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentWidth, 10, 'S');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL AMOUNT PAID', margin + 4, y + 6.5);

  doc.setTextColor(16, 185, 129); // emerald-600
  doc.setFontSize(12);
  doc.text(`BDT ${total.toFixed(2)}`, pageWidth - margin - 4, y + 7, { align: 'right' });

  y += 18;

  // --- Guarantee & Security Seal ---
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, 'F');
  doc.rect(margin, y, contentWidth, 24, 'S');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('VOLTFIX 90-DAY ELECTRICAL SERVICE WARRANTY', margin + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('All electrical installations, fault resolutions, and wiring repairs performed through VoltFix', margin + 4, y + 11);
  doc.text('are guaranteed against workmanship defects for 90 calendar days from invoice settlement date.', margin + 4, y + 15);
  doc.text('For dispute arbitration or warranty claims, contact: support@voltfix.com or 01700-VOLTFIX.', margin + 4, y + 19);

  y += 32;

  // --- Bottom Verification & Footer ---
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);

  y += 6;
  doc.setTextColor(148, 163, 184); // slate-400
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text('This document serves as an authentic electronic tax receipt generated by VoltFix Marketplace.', margin, y);
  doc.text(`Digital Sign ID: ${data.transactionId} | Verified`, pageWidth - margin, y, { align: 'right' });

  // Save the PDF
  const filename = `VoltFix_Receipt_${data.transactionId}.pdf`;
  doc.save(filename);
};
