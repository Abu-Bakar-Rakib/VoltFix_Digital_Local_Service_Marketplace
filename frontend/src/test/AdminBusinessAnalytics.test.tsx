import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { AdminBusinessAnalytics } from '../components/admin/AdminBusinessAnalytics';

const sampleAnalytics = {
  totalUsers: 40,
  totalCustomers: 18,
  totalElectricians: 21,
  pendingVerifications: 2,
  openDisputes: 1,
  totalBookings: 17,
  completedBookings: 12,
  completionRate: 70.6,
  averageOrderValue: 350,
  totalRevenue: 2112.5,
  platformEarnings: 211.25,
  availableYears: [2024, 2025, 2026],
  activeFilter: {
    view: 'all',
    year: null,
    month: null,
    chartYear: 2026,
  },
  statusBreakdown: {
    PENDING: 2,
    ACCEPTED: 1,
    ON_THE_WAY: 1,
    IN_PROGRESS: 0,
    COMPLETED: 12,
    CANCELLED: 1,
    DISPUTED: 0,
  },
  paymentMethods: [
    { method: 'BKASH', count: 5, amount: 1500 },
    { method: 'COD', count: 2, amount: 612.5 },
  ],
  topCategories: [
    { name: 'Electrical Wiring', bookings: 10, completed: 8 },
    { name: 'Plumbing', bookings: 7, completed: 4 },
  ],
  dailySeries: Array.from({ length: 30 }).map((_, idx) => ({
    date: `2026-11-${String(idx + 1).padStart(2, '0')}`,
    label: `${String(idx + 1).padStart(2, '0')} Nov`,
    bookings: idx === 29 ? 3 : 1,
    completed: 1,
    revenue: idx === 29 ? 500 : 100,
    commission: idx === 29 ? 50 : 10,
  })),
  monthlySeries: [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ].map((label, idx) => ({
    month: idx + 1,
    year: 2026,
    key: `2026-${String(idx + 1).padStart(2, '0')}`,
    label,
    bookings: idx === 11 ? 5 : 1,
    completed: idx === 11 ? 4 : 1,
    revenue: idx === 11 ? 1500 : 100,
    commission: idx === 11 ? 150 : 10,
  })),
  yearlySeries: [
    { year: 2024, label: '2024', bookings: 2, completed: 2, revenue: 300, commission: 30 },
    { year: 2025, label: '2025', bookings: 5, completed: 4, revenue: 700, commission: 70 },
    { year: 2026, label: '2026', bookings: 10, completed: 6, revenue: 1112.5, commission: 111.25 },
  ],
};

describe('AdminBusinessAnalytics', () => {
  it('renders live KPI strip, daily trend chart, and toggles metric and range dynamically', () => {
    const onJumpTab = vi.fn();
    render(<AdminBusinessAnalytics analytics={sampleAnalytics} onJumpTab={onJumpTab} />);

    expect(screen.getAllByText('70.6%').length).toBeGreaterThan(0);
    expect(screen.getByText('Revenue & Commission Trend (14D)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '7D' }));
    expect(screen.getByText('Revenue & Commission Trend (7D)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bookings' }));
    expect(screen.getByText('Daily Booking Volume (7D)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Action Queue/i }));
    expect(onJumpTab).toHaveBeenCalledWith('disputes');
  });

  it('supports Month-wise and Year-wise visual selection and propagates scoped filter changes', () => {
    const onFilterChange = vi.fn();
    render(<AdminBusinessAnalytics analytics={sampleAnalytics} onFilterChange={onFilterChange} />);

    // Switch to Month-wise
    fireEvent.click(screen.getByRole('button', { name: 'Month-wise' }));
    expect(onFilterChange).toHaveBeenCalledWith({ view: 'month', year: 2026, month: undefined });
    expect(screen.getByText('Month-wise Revenue (2026)')).toBeInTheDocument();

    // Click December bar
    fireEvent.click(screen.getByRole('button', { name: 'Filter by Dec 2026' }));
    expect(onFilterChange).toHaveBeenCalledWith({ view: 'month', year: 2026, month: 12 });

    // Switch to Year-wise
    fireEvent.click(screen.getByRole('button', { name: 'Year-wise' }));
    expect(onFilterChange).toHaveBeenCalledWith({ view: 'year', year: undefined, month: undefined });
    expect(screen.getByText('Year-wise Revenue Performance')).toBeInTheDocument();

    // Click 2025 bar
    fireEvent.click(screen.getByRole('button', { name: 'Filter by 2025' }));
    expect(onFilterChange).toHaveBeenCalledWith({ view: 'year', year: 2025, month: undefined });
  });

  it('switches between Payment Channels and Top Categories breakdown tabs', () => {
    render(<AdminBusinessAnalytics analytics={sampleAnalytics} />);

    expect(screen.getByText('bKash')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
    expect(screen.getByText('Electrical Wiring')).toBeInTheDocument();
    expect(screen.getByText('Plumbing')).toBeInTheDocument();
  });
});
