import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InvoiceModal } from '../components/invoice/InvoiceModal';
import { LanguageProvider } from '../contexts/LanguageContext';
import { invoiceService } from '../services/invoice.service';
import { Invoice } from '../types';

const paidInvoice: Invoice = {
  id: 'inv-1200',
  invoiceNumber: 'INV-20261222-001200',
  bookingId: 'bk-1200',
  electricianId: 'pro-1',
  customerId: 'cust-1',
  laborCost: 1200,
  partsCost: 0,
  tax: 0,
  platformFee: 120,
  commissionRate: 0.10,
  netPayout: 1080,
  totalAmount: 1200,
  isLegacy: false,
  status: 'PAID',
  createdAt: '2026-12-21T12:00:00Z',
};

describe('Customer Receipt & Provider Commission Split', () => {
  beforeEach(() => {
    localStorage.setItem('voltfix_lang', 'en');
  });

  it('shows customer receipt total only with no commission breakdown', () => {
    render(
      <LanguageProvider>
        <InvoiceModal
          bookingId="bk-1200"
          invoice={paidInvoice}
          isElectrician={false}
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </LanguageProvider>
    );

    expect(screen.getByText('Total Amount:')).toBeInTheDocument();
    expect(screen.getAllByText('৳1,200').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/commission/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/−৳120/)).not.toBeInTheDocument();
  });

  it('shows gross, 10% commission deduction, and net payout to provider', () => {
    render(
      <LanguageProvider>
        <InvoiceModal
          bookingId="bk-1200"
          invoice={paidInvoice}
          isElectrician={true}
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </LanguageProvider>
    );

    expect(screen.getByText('Customer paid:')).toBeInTheDocument();
    expect(screen.getByText('Platform commission (10%):')).toBeInTheDocument();
    expect(screen.getByText('−৳120')).toBeInTheDocument();
    expect(screen.getByText('Your net earning:')).toBeInTheDocument();
    expect(screen.getByText('৳1,080')).toBeInTheDocument();
  });

  it('lets provider set direct booking final amount from hours worked without agreed-quote error', async () => {
    const spy = vi.spyOn(invoiceService, 'createInvoice').mockResolvedValueOnce({} as Invoice);
    const onSuccess = vi.fn();

    render(
      <LanguageProvider>
        <InvoiceModal
          bookingId="bk-direct-1"
          invoice={null}
          isElectrician={true}
          isDirectBooking={true}
          hourlyRate={200}
          defaultAmount={200}
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={onSuccess}
        />
      </LanguageProvider>
    );

    expect(screen.getByText(/Hours & Work Billing/i)).toBeInTheDocument();
    const hoursInput = screen.getByDisplayValue('1');
    fireEvent.change(hoursInput, { target: { value: '2' } });

    expect(screen.getByText('৳400')).toBeInTheDocument();
    expect(screen.getByText('৳360')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Issue Invoice to Customer/i }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        'bk-direct-1',
        expect.objectContaining({ laborCost: 400, partsCost: 0 })
      );
    });
    expect(onSuccess).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('keeps bid invoice quote-change note requirement separate from direct booking', () => {
    render(
      <LanguageProvider>
        <InvoiceModal
          bookingId="bk-bid-1"
          invoice={null}
          isElectrician={true}
          isDirectBooking={false}
          defaultAmount={1200}
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </LanguageProvider>
    );

    expect(screen.queryByText(/Hours & Work Billing/i)).not.toBeInTheDocument();
  });
});
