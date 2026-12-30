import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AdminDashboard } from '../pages/AdminDashboard';
import { adminService } from '../services/admin.service';
import { LanguageProvider } from '../contexts/LanguageContext';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'adm-1',
      name: 'Admin User',
      email: 'admin@voltfix.com',
      role: 'ADMIN',
      isVerified: true,
      isActive: true,
      createdAt: '',
    },
    refreshUser: vi.fn(),
  }),
}));

vi.mock('../components/admin/AdminBusinessAnalytics', () => ({
  AdminBusinessAnalytics: () => <div data-testid="mock-analytics" />,
}));

describe('AdminDashboard Withdrawals Tab Approve & Reject Dialogs', () => {
  const initialRows = [
    {
      id: 'wd-1',
      referenceCode: 'WD-AAA111',
      providerName: 'Rifat Chowdhury',
      amount: 500,
      nettedDueAmount: 0,
      method: 'BKASH',
      methodLabel: 'bKash',
      accountNumber: '01711223344',
      maskedAccount: '••••3344',
      status: 'PENDING',
      createdAt: '2026-12-28T10:00:00Z',
    },
    {
      id: 'wd-2',
      referenceCode: 'WD-BBB222',
      providerName: 'Tariqul Islam',
      amount: 300,
      nettedDueAmount: 0,
      method: 'NAGAD',
      methodLabel: 'Nagad',
      accountNumber: '01811223344',
      maskedAccount: '••••3344',
      status: 'PENDING',
      createdAt: '2026-12-28T10:05:00Z',
    },
  ];

  let liveRows: any[];

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('voltfix_language', 'en');
    liveRows = initialRows.map((r) => ({ ...r }));

    vi.spyOn(adminService, 'getAnalytics').mockResolvedValue({
      totalRevenue: 0,
      platformEarnings: 0,
      totalBookings: 0,
      completedBookings: 0,
      totalUsers: 0,
      totalCustomers: 0,
      totalServiceProviders: 0,
    });
    vi.spyOn(adminService, 'getVerificationQueue').mockResolvedValue([]);
    vi.spyOn(adminService, 'getUsers').mockResolvedValue({ users: [], total: 0 });
    vi.spyOn(adminService, 'getDisputes').mockResolvedValue([]);
    vi.spyOn(adminService, 'getCategories').mockResolvedValue([]);
    vi.spyOn(adminService, 'getAuditLogs').mockResolvedValue({ logs: [], total: 0 });
    vi.spyOn(adminService, 'getCommissions').mockResolvedValue({ summary: { totalCount: 0, commissionDueCash: 0 }, records: [] } as any);
    vi.spyOn(adminService, 'getBookings').mockResolvedValue({ bookings: [], availableProviders: [] });
    vi.spyOn(adminService, 'getWithdrawals').mockImplementation(async () => ({
      threshold: 0,
      withdrawals: liveRows.map((r) => ({ ...r })),
    }));
    vi.spyOn(adminService, 'getSystemSettings').mockResolvedValue({
      commissionPercentage: 10,
      minOnlineWithdraw: 0,
      dailyMaxOnlineWithdraw: 5000,
      blockMultiplePendingWithdrawals: true,
      commissionDueLimit: 500,
      dueGraceHours: 168,
    });
    vi.spyOn(adminService, 'updateSystemSettings').mockImplementation(async (payload) => ({
      commissionPercentage: Number(payload.commissionPercentage ?? 10),
      minOnlineWithdraw: Number(payload.minOnlineWithdraw ?? 0),
      dailyMaxOnlineWithdraw: Number(payload.dailyMaxOnlineWithdraw ?? 5000),
      blockMultiplePendingWithdrawals: Boolean(payload.blockMultiplePendingWithdrawals ?? true),
      commissionDueLimit: Number(payload.commissionDueLimit ?? 500),
      dueGraceHours: Number(payload.dueGraceHours ?? 168),
    }));
    vi.spyOn(adminService, 'reviewWithdrawal').mockImplementation(async (id, action, reason, trxId) => {
      liveRows = liveRows.map((r) => {
        if (r.id !== id) return r;
        return action === 'APPROVE'
          ? { ...r, status: 'COMPLETED', payoutTransactionId: trxId }
          : { ...r, status: 'FAILED', reviewNote: reason };
      });
      return liveRows.find((r) => r.id === id);
    });
  });

  it('opens TrxID dialog on Approve, calls reviewWithdrawal, updates row to PAID with TrxID, and handles Reject with reason', async () => {
    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/admin?tab=withdrawals']}>
          <AdminDashboard />
        </MemoryRouter>
      </LanguageProvider>
    );

    await waitFor(() => expect(screen.getByText('#WD-AAA111')).toBeInTheDocument());
    expect(screen.getByText(/Pending Approval: 2/)).toBeInTheDocument();

    // 1. Click Approve on first PENDING row -> TrxID modal opens
    const approveBtns = screen.getAllByRole('button', { name: /^Approve$/i });
    fireEvent.click(approveBtns[0]);
    expect(await screen.findByText(/Approve Withdrawal & Enter TrxID/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Payout TrxID/i), { target: { value: 'BKX998877' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Approve & Pay/i }));

    await waitFor(() => {
      expect(adminService.reviewWithdrawal).toHaveBeenCalledWith('wd-1', 'APPROVE', undefined, 'BKX998877');
    });
    await waitFor(() => {
      expect(screen.getByText('PAID')).toBeInTheDocument();
      expect(screen.getByText('TrxID: BKX998877')).toBeInTheDocument();
      expect(screen.getByText(/Pending Approval: 1/)).toBeInTheDocument();
    });

    // 2. Click Reject on remaining PENDING row -> Rejection reason modal opens
    const rejectBtn = screen.getByRole('button', { name: /^Reject$/i });
    fireEvent.click(rejectBtn);
    expect(await screen.findByText(/Reject Withdrawal Request/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Rejection Reason/i), { target: { value: 'Wrong Nagad number' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reject/i }));

    await waitFor(() => {
      expect(adminService.reviewWithdrawal).toHaveBeenCalledWith('wd-2', 'REJECT', 'Wrong Nagad number');
    });
    await waitFor(() => {
      expect(screen.getByText('REJECTED')).toBeInTheDocument();
      expect(screen.getByText('Wrong Nagad number')).toBeInTheDocument();
      expect(screen.getByText(/Pending Approval: 0/)).toBeInTheDocument();
    });
  });

  it('does not show Withdrawal Approval Queue inside the Commission Ledger tab even with PENDING withdrawals', async () => {
    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/admin?tab=commissions']}>
          <AdminDashboard />
        </MemoryRouter>
      </LanguageProvider>
    );

    await waitFor(() => expect(screen.getByText(/Per-Job Commission Records/i)).toBeInTheDocument());
    expect(screen.queryByText(/Withdrawal Approval Queue/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Payout TrxID/i)).not.toBeInTheDocument();
  });

  it('places System Settings tab right before Django Admin Portal and saves updated rules', async () => {
    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/admin']}>
          <AdminDashboard />
        </MemoryRouter>
      </LanguageProvider>
    );

    const sysBtn = await screen.findByRole('button', { name: /System Settings/i });
    const djangoLink = screen.getByRole('link', { name: /Django Admin Portal/i });
    expect(sysBtn.compareDocumentPosition(djangoLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(sysBtn);
    const commInput = await screen.findByLabelText(/Commission Percentage/i) as HTMLInputElement;
    expect(commInput.value).toBe('10');

    fireEvent.change(commInput, { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/Online Withdraw Minimum/i), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText(/Daily Maximum Online Withdraw/i), { target: { value: '4000' } });
    fireEvent.change(screen.getByLabelText(/Commission Due Limit/i), { target: { value: '600' } });
    fireEvent.change(screen.getByLabelText(/Due Grace Hours/i), { target: { value: '72' } });
    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));
    await waitFor(() => {
      expect(adminService.updateSystemSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          commissionPercentage: 12,
          minOnlineWithdraw: 50,
          dailyMaxOnlineWithdraw: 4000,
          blockMultiplePendingWithdrawals: false,
          commissionDueLimit: 600,
          dueGraceHours: 72,
        })
      );
    });
    expect(await screen.findByText(/System settings saved successfully/i)).toBeInTheDocument();
  });
});
