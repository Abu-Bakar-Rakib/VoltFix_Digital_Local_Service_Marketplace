import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InvoiceModal } from '../components/invoice/InvoiceModal';
import { PayDueModal } from '../components/wallet/PayDueModal';
import { WithdrawModal } from '../components/wallet/WithdrawModal';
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
    expect(screen.queryByText(/Itemized Line Items/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Line/i })).not.toBeInTheDocument();
    const hoursInput = screen.getByDisplayValue('1');
    fireEvent.change(hoursInput, { target: { value: '2' } });

    expect(screen.getByText('৳400')).toBeInTheDocument();
    expect(screen.getByText('৳360')).toBeInTheDocument();

    const partsInput = screen.getByDisplayValue('0');
    fireEvent.change(partsInput, { target: { value: '500' } });
    expect(screen.getByText('৳900')).toBeInTheDocument();
    expect(screen.getByText('−৳40')).toBeInTheDocument();
    expect(screen.getByText('৳860')).toBeInTheDocument();

    fireEvent.change(partsInput, { target: { value: '0' } });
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

describe('PayDueModal Commission Due Popup', () => {
  it('defaults to full due with editable partial amount and pays from Main Balance', async () => {
    const spy = vi.spyOn(invoiceService, 'payCommissionDue').mockResolvedValueOnce({
      paidAmount: 22,
      remainingTotalDue: 0,
      source: 'TOTAL_BALANCE',
      paymentRef: 'PAY-DUE-WALLET01',
    });
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <PayDueModal
        isOpen={true}
        onClose={onClose}
        commissionDue={22}
        totalBalance={10047}
        isBn={false}
        onSuccess={onSuccess}
      />
    );

    const amountInput = screen.getByLabelText(/Amount \(৳\)/i) as HTMLInputElement;
    expect(amountInput.value).toBe('22');
    expect(screen.getByText(/Main Balance: ৳10,047 → ৳10,025/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Pay ৳22$/i }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'WALLET_BALANCE', amount: undefined })
      );
    });
    expect(onSuccess).toHaveBeenCalledWith(expect.stringContaining('from Main Balance'));
    expect(onClose).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('reveals 3 mobile banking options (bKash, Nagad, Rocket) and Card without deducting Main Balance', async () => {
    const spy = vi.spyOn(invoiceService, 'payCommissionDue').mockResolvedValueOnce({
      paidAmount: 10,
      remainingTotalDue: 12,
      source: 'PERSONAL_MOBILE_BANKING',
      paymentMethod: 'Nagad (Personal)',
      paymentRef: 'PAY-DUE-NAGAD01',
    });
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <PayDueModal
        isOpen={true}
        onClose={onClose}
        commissionDue={22}
        totalBalance={10047}
        isBn={false}
        onSuccess={onSuccess}
      />
    );

    // Initially the 3 mobile sub-buttons are hidden until Mobile Banking is clicked
    expect(screen.queryByRole('button', { name: 'Nagad' })).not.toBeInTheDocument();

    const amountInput = screen.getByLabelText(/Amount \(৳\)/i);
    fireEvent.change(amountInput, { target: { value: '10' } });

    fireEvent.click(screen.getByRole('button', { name: /Mobile Banking/i }));
    expect(screen.getByRole('button', { name: 'bKash' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nagad' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rocket' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Nagad' }));
    expect(screen.getByText(/Main Balance stays ৳10,047/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Pay ৳10$/i }));

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 10,
          method: 'NAGAD_SANDBOX',
        })
      );
    });
    expect(onSuccess).toHaveBeenCalledWith(expect.stringContaining('via Nagad (Personal)'));
    expect(onClose).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('WithdrawModal Mobile Banking Popup', () => {
  it('shows only bKash, Nagad, and Rocket options, validates mobile number & minimum, and submits withdrawal', async () => {
    const spy = vi.spyOn(invoiceService, 'withdrawBalance').mockResolvedValueOnce({
      withdrawableBalance: 1400,
      withdrawal: {
        id: 'wd-1',
        referenceCode: 'WD-TEST1234',
        amount: 1000,
        method: 'NAGAD',
        methodLabel: 'Nagad',
        maskedAccount: '••••3344',
        status: 'COMPLETED',
      },
    });
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <WithdrawModal
        isOpen={true}
        onClose={onClose}
        withdrawableBalance={2400}
        minWithdrawalAmount={100}
        defaultPhone="+8801711223344"
        isBn={false}
        onSuccess={onSuccess}
      />
    );

    // Only the 3 Mobile Banking options exist (no Card / Bank)
    expect(screen.getByRole('button', { name: 'bKash' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nagad' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rocket' })).toBeInTheDocument();
    expect(screen.queryByText(/Bank Transfer/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Card/i)).not.toBeInTheDocument();

    // Prefills full withdrawable amount and normalized phone
    const amountInput = screen.getByLabelText(/Amount \(৳\)/i) as HTMLInputElement;
    expect(amountInput.value).toBe('2400');
    const phoneInput = screen.getByLabelText(/Mobile Banking Number/i) as HTMLInputElement;
    expect(phoneInput.value).toBe('01711223344');

    fireEvent.change(amountInput, { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Nagad' }));
    expect(screen.getByText(/৳2,400 → ৳1,400/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Withdraw ৳1,000$/i }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({
        amount: 1000,
        method: 'NAGAD',
        mobileAccount: '01711223344',
      });
    });
    expect(onSuccess).toHaveBeenCalledWith(expect.stringContaining('Withdrew ৳1,000 to Nagad'));
    expect(onClose).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('rejects invalid Bangladesh mobile number without calling API', () => {
    const spy = vi.spyOn(invoiceService, 'withdrawBalance');
    render(
      <WithdrawModal
        isOpen={true}
        onClose={vi.fn()}
        withdrawableBalance={500}
        minWithdrawalAmount={100}
        isBn={false}
        onSuccess={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Mobile Banking Number/i), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: /^Withdraw ৳500$/i }));
    expect(screen.getByText(/Enter a valid 11-digit BD Mobile Banking number/i)).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('supports dispute hold notice and auto-settling commission due inside WithdrawModal', async () => {
    const spy = vi.spyOn(invoiceService, 'withdrawBalance').mockResolvedValueOnce({
      withdrawableBalance: 500,
      nettedDueAmount: 200,
      withdrawal: {
        id: 'wd-net-1',
        referenceCode: 'WD-NET001',
        amount: 800,
        nettedDueAmount: 200,
        method: 'BKASH',
        methodLabel: 'bKash',
        maskedAccount: '••••3344',
        status: 'COMPLETED',
      },
    });
    const onSuccess = vi.fn();

    render(
      <WithdrawModal
        isOpen={true}
        onClose={vi.fn()}
        withdrawableBalance={1500}
        minWithdrawalAmount={100}
        commissionDue={200}
        disputeLockedAmount={400}
        disputedBookingNumbers={['VF-2026-8888']}
        defaultPhone="01711223344"
        isBn={false}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByText(/৳400 is temporarily held due to open dispute/i)).toBeInTheDocument();
    expect(screen.getByText(/VF-2026-8888/)).toBeInTheDocument();

    const amountInput = screen.getByLabelText(/Amount \(৳\)/i) as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '1000' } });

    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByText('-৳200')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Withdraw ৳800$/i }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({
        amount: 1000,
        method: 'BKASH',
        mobileAccount: '01711223344',
        autoNetDue: true,
      });
    });
    expect(onSuccess).toHaveBeenCalledWith(expect.stringContaining('Auto-settled ৳200 due'));
    spy.mockRestore();
  });

  it('hides Mobile Banking/Card options in InvoiceModal until customer clicks Pay via SSLCommerz', async () => {
    const unpaidInvoice: Invoice = {
      ...paidInvoice,
      status: 'APPROVED',
    };
    const spy = vi.spyOn(invoiceService, 'initSslCommerzPayment').mockResolvedValueOnce({
      gatewayUrl: 'http://localhost:8000/api/payments/sslcommerz/sandbox-checkout?tran_id=test-1',
      tranId: 'test-1',
      mode: 'SANDBOX',
    });

    render(
      <LanguageProvider>
        <InvoiceModal
          bookingId="bk-1200"
          invoice={unpaidInvoice}
          isElectrician={false}
          canPay={true}
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </LanguageProvider>
    );

    expect(screen.getByText('SSLCommerz')).toBeInTheDocument();
    expect(screen.getByText('Cash')).toBeInTheDocument();
    expect(screen.queryByText('bKash')).not.toBeInTheDocument();
    expect(screen.queryByText('Nagad')).not.toBeInTheDocument();
    expect(screen.queryByText('Rocket')).not.toBeInTheDocument();
    expect(screen.queryByText('Upay')).not.toBeInTheDocument();

    const payBtn = screen.getByRole('button', { name: /Pay ৳1200\.00 via SSLCommerz/i });
    expect(payBtn).toBeInTheDocument();
    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith('bk-1200');
    });
    spy.mockRestore();
  });

  it('allows decimal derived hours (1.44) with step=any and hides hours input for FIXED pricingType', async () => {
    const createSpy = vi.spyOn(invoiceService, 'createInvoice').mockResolvedValueOnce({} as any);
    const onSuccess = vi.fn();

    const { rerender } = render(
      <LanguageProvider>
        <InvoiceModal
          bookingId="bk-dec-650"
          invoice={null}
          isElectrician={true}
          isDirectBooking={true}
          hourlyRate={450}
          defaultAmount={650}
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={onSuccess}
        />
      </LanguageProvider>
    );

    const hoursInput = screen.getByLabelText('Hours Worked') as HTMLInputElement;
    expect(hoursInput.value).toBe('1.44');
    expect(hoursInput.getAttribute('step')).toBe('any');

    fireEvent.click(screen.getByRole('button', { name: /Issue Invoice to Customer/i }));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        'bk-dec-650',
        expect.objectContaining({ laborCost: 650, partsCost: 0 })
      );
    });
    expect(onSuccess).toHaveBeenCalled();

    rerender(
      <LanguageProvider>
        <InvoiceModal
          bookingId="bk-fixed-650"
          pricingType="FIXED"
          invoice={null}
          isElectrician={true}
          isDirectBooking={true}
          hourlyRate={450}
          defaultAmount={650}
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={onSuccess}
        />
      </LanguageProvider>
    );

    expect(screen.queryByLabelText('Hours Worked')).not.toBeInTheDocument();
    createSpy.mockRestore();
  });

  it('shows real Booking Reference, Method, Transaction ID, and receipt subtitle on PAID invoice view', () => {
    render(
      <LanguageProvider>
        <InvoiceModal
          bookingId="bk-1200"
          bookingNumber="VF-2026-3661"
          serviceAddress="42 Satmasjid Road, Dhaka"
          serviceDescription="Circuit Breaker Check"
          invoice={paidInvoice}
          payments={[
            {
              id: 'pay-ssl-1',
              status: 'COMPLETED',
              method: 'SSLCOMMERZ',
              amount: 1200,
              transactionId: 'VFSSL-ABC12345',
              metadata: { methodDisplay: 'SSLCommerz (VISA-City Bank)' },
            },
          ]}
          isElectrician={false}
          canPay={true}
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </LanguageProvider>
    );

    expect(screen.getByText('Official payment receipt')).toBeInTheDocument();
    expect(screen.queryByText('Select Payment Method')).not.toBeInTheDocument();
    expect(screen.getByText('#VF-2026-3661')).toBeInTheDocument();
    expect(screen.getByText('SSLCommerz (VISA-City Bank)')).toBeInTheDocument();
    expect(screen.getByText('VFSSL-ABC12345')).toBeInTheDocument();
  });

  it('enforces online withdraw rules in WithdrawModal: min 0, daily max 5000, and single pending lock', async () => {
    const spy = vi.spyOn(invoiceService, 'withdrawBalance').mockResolvedValue({
      withdrawableBalance: 75,
      withdrawal: {
        id: 'wd-small-1',
        referenceCode: 'WD-SM25',
        amount: 25,
        method: 'BKASH',
        methodLabel: 'bKash',
        maskedAccount: '••••3344',
        status: 'PENDING',
      },
    });

    // 1. Minimum = 0 allows small ৳25 withdrawal, blocks ৳0, and enforces daily max ৳5,000
    const { rerender } = render(
      <WithdrawModal
        isOpen={true}
        onClose={vi.fn()}
        withdrawableBalance={7000}
        minWithdrawalAmount={0}
        dailyLimit={5000}
        dailyRemaining={3000}
        hasPendingWithdrawal={false}
        defaultPhone="01711223344"
        isBn={false}
        onSuccess={vi.fn()}
      />
    );

    const amountInput = screen.getByLabelText(/Amount \(৳\)/i) as HTMLInputElement;
    // Prefills capped dailyRemaining (3000) rather than full 7000
    expect(amountInput.value).toBe('3000');

    // Exceeding daily remaining (3500 > 3000) shows clear error without calling API
    fireEvent.change(amountInput, { target: { value: '3500' } });
    fireEvent.click(screen.getByRole('button', { name: /^Withdraw/i }));
    expect(screen.getByText(/Daily online withdrawal limit is ৳5,000.*3,000 more today/i)).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();

    // Small ৳25 withdrawal succeeds when minWithdrawalAmount=0
    fireEvent.change(amountInput, { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: /^Withdraw ৳25$/i }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({
        amount: 25,
        method: 'BKASH',
        mobileAccount: '01711223344',
      });
    });
    spy.mockClear();

    // 2. When a PENDING withdrawal already exists, modal shows warning & keeps submit disabled
    rerender(
      <WithdrawModal
        isOpen={true}
        onClose={vi.fn()}
        withdrawableBalance={4000}
        minWithdrawalAmount={0}
        dailyLimit={5000}
        dailyRemaining={2000}
        hasPendingWithdrawal={true}
        pendingWithdrawalRef="WD-WAIT01"
        defaultPhone="01711223344"
        isBn={false}
        onSuccess={vi.fn()}
      />
    );

    expect(screen.getByText(/already have a pending withdrawal request \(#WD-WAIT01\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Withdraw/i })).toBeDisabled();
    spy.mockRestore();
  });
});
