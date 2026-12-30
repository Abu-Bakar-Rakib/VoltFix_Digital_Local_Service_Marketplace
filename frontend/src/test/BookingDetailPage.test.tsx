import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { BookingDetailPage } from '../pages/BookingDetailPage';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { LanguageProvider } from '../contexts/LanguageContext';
import { bookingService } from '../services/booking.service';
import type { Booking } from '../types';

const mockAuthState = {
  user: {
    id: 'cust-1',
    name: 'Arif Chowdhury',
    email: 'arif@example.com',
    role: 'CUSTOMER' as const,
    isVerified: true,
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
  },
  isCustomer: true,
  isElectrician: false,
  refreshUser: vi.fn(),
};

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../components/maps/LiveTrackingMap', () => ({
  LiveTrackingMap: () => <div data-testid="mock-live-tracking-map" />,
}));

vi.mock('../components/chat/ChatDrawer', () => ({
  ChatDrawer: () => null,
}));

vi.mock('../components/invoice/InvoiceModal', () => ({
  InvoiceModal: () => null,
}));

vi.mock('../components/review/ReviewModal', () => ({
  ReviewModal: () => null,
}));

const directBooking: Booking = {
  id: '6f9ce9b5-94ba-4ccd-aff5-071a29d91638',
  bookingNumber: 'VF-2026-7988',
  customerId: 'cust-1',
  customer: {
    id: 'cust-1',
    name: 'Arif Chowdhury',
    email: 'arif@example.com',
    role: 'CUSTOMER',
    isVerified: true,
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
  },
  electricianId: 'elec-1',
  electrician: {
    id: 'elec-1',
    userId: 'prov-user-1',
    user: {
      id: 'prov-user-1',
      name: 'Tariqul Islam',
      email: 'tariqul@example.com',
      role: 'SERVICE_PROVIDER',
      isVerified: true,
      isActive: true,
      createdAt: '2026-12-01T00:00:00Z',
    },
    experienceYears: 5,
    skills: ['Fan Installation', 'Wiring'],
    serviceRadiusKm: 10,
    isOnline: true,
    hourlyRate: 450,
    emergencyAvailable: true,
    ratingAverage: 4.8,
    reviewCount: 12,
    latitude: 23.78,
    longitude: 90.41,
    verificationStatus: 'APPROVED',
  },
  electricianPhone: '+8801811223344',
  service: {
    id: 'svc-1',
    electricianProfileId: 'elec-1',
    categoryId: 'cat-1',
    title: 'Ceiling Fan Installation',
    description: 'Standard ceiling fan installation',
    pricingType: 'HOURLY',
    basePrice: 450,
    estimatedDurationMin: 60,
    isActive: true,
  },
  status: 'PENDING',
  type: 'DIRECT',
  isEmergency: false,
  problemDescription: 'Need new fan installed',
  scheduledAt: '2026-12-30T10:00:00Z',
  estimatedDurationMin: 60,
  estimatedPrice: 450,
  addressStreet: 'Road 12, Dhanmondi',
  addressCity: 'Dhaka',
  addressLat: 23.7465,
  addressLng: 90.376,
  createdAt: '2026-12-30T04:00:00Z',
  updatedAt: '2026-12-30T04:00:00Z',
  payments: [],
  quotes: [],
  statusHistory: [],
};

describe('BookingDetailPage regression rendering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.isCustomer = true;
    mockAuthState.isElectrician = false;
    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'cust-1',
      name: 'Arif Chowdhury',
      role: 'CUSTOMER',
    };
  });

  it('renders a freshly confirmed direct booking without crashing the ErrorBoundary', async () => {
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue(directBooking);

    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/bookings/6f9ce9b5-94ba-4ccd-aff5-071a29d91638']}>
          <ErrorBoundary>
            <Routes>
              <Route path="/bookings/:id" element={<BookingDetailPage />} />
            </Routes>
          </ErrorBoundary>
        </MemoryRouter>
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('#VF-2026-7988').length).toBeGreaterThan(0);
    });

    expect(screen.queryByText(/Something went wrong loading this view/i)).not.toBeInTheDocument();
    const providerEl = screen.getByText('Tariqul Islam');
    const phoneEl = screen.getByText('+8801811223344');
    expect(providerEl).toBeInTheDocument();
    expect(phoneEl).toBeInTheDocument();
    expect(providerEl.closest('.rounded-xl')).toBe(phoneEl.closest('.rounded-xl'));
    const probEl = screen.getByText('Need new fan installed');
    const addrEl = screen.getByText('Road 12, Dhanmondi, Dhaka');
    const schedLabel = screen.getByText('Appointment Scheduled:');
    expect(probEl.closest('.rounded-xl')).toBe(addrEl.closest('.rounded-xl'));
    expect(probEl.closest('.rounded-xl')).toBe(schedLabel.closest('.rounded-xl'));
    expect(screen.queryByText('Base Rate')).not.toBeInTheDocument();
    expect(screen.getAllByText(/km away/i).length).toBeGreaterThan(0);
  });

  it('renders an accepted booking with Start Work OTP shown once and without Service/Base Rate strip', async () => {
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue({
      ...directBooking,
      status: 'ACCEPTED',
      startOtp: '9792',
    });

    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/bookings/6f9ce9b5-94ba-4ccd-aff5-071a29d91638']}>
          <ErrorBoundary>
            <Routes>
              <Route path="/bookings/:id" element={<BookingDetailPage />} />
            </Routes>
          </ErrorBoundary>
        </MemoryRouter>
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('#VF-2026-7988').length).toBeGreaterThan(0);
    });

    expect(screen.queryByText(/Something went wrong loading this view/i)).not.toBeInTheDocument();
    const providerEl = screen.getByText('Tariqul Islam');
    const phoneEl = screen.getByText('+8801811223344');
    expect(providerEl).toBeInTheDocument();
    expect(phoneEl).toBeInTheDocument();
    expect(providerEl.closest('.rounded-xl')).toBe(phoneEl.closest('.rounded-xl'));
    const probEl = screen.getByText('Need new fan installed');
    const addrEl = screen.getByText('Road 12, Dhanmondi, Dhaka');
    const schedLabel = screen.getByText('Appointment Scheduled:');
    expect(probEl.closest('.rounded-xl')).toBe(addrEl.closest('.rounded-xl'));
    expect(probEl.closest('.rounded-xl')).toBe(schedLabel.closest('.rounded-xl'));
    expect(screen.queryByText('Base Rate')).not.toBeInTheDocument();
    expect(screen.queryByText('Ceiling Fan Installation')).not.toBeInTheDocument();
    expect(screen.getAllByText('Start Work OTP')).toHaveLength(1);
    expect(screen.getAllByText('9792')).toHaveLength(1);
  });

  it('renders a cancelled direct booking without invoice or payments cleanly', async () => {
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue({
      ...directBooking,
      status: 'CANCELLED',
      cancellationReason: 'Unavailable at the requested time',
      cancelledBy_id: 'prov-user-1',
    });

    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/bookings/6f9ce9b5-94ba-4ccd-aff5-071a29d91638']}>
          <ErrorBoundary>
            <Routes>
              <Route path="/bookings/:id" element={<BookingDetailPage />} />
            </Routes>
          </ErrorBoundary>
        </MemoryRouter>
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('#VF-2026-7988').length).toBeGreaterThan(0);
    });

    expect(screen.queryByText(/Something went wrong loading this view/i)).not.toBeInTheDocument();
    const providerEl = screen.getByText('Tariqul Islam');
    const phoneEl = screen.getByText('+8801811223344');
    expect(providerEl).toBeInTheDocument();
    expect(phoneEl).toBeInTheDocument();
    expect(providerEl.closest('.rounded-xl')).toBe(phoneEl.closest('.rounded-xl'));
    const probEl = screen.getByText('Need new fan installed');
    const addrEl = screen.getByText('Road 12, Dhanmondi, Dhaka');
    const schedLabel = screen.getByText('Appointment Scheduled:');
    expect(probEl.closest('.rounded-xl')).toBe(addrEl.closest('.rounded-xl'));
    expect(probEl.closest('.rounded-xl')).toBe(schedLabel.closest('.rounded-xl'));
    expect(screen.queryByText('Base Rate')).not.toBeInTheDocument();
  });

  it('shows Customer name instead of Provider name in the top box when viewed by a Service Provider', async () => {
    mockAuthState.isCustomer = false;
    mockAuthState.isElectrician = true;
    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'prov-user-1',
      name: 'Tariqul Islam',
      role: 'SERVICE_PROVIDER' as any,
    };

    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue({
      ...directBooking,
      status: 'ACCEPTED',
      customerPhone: '+8801711122233',
    });

    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/bookings/6f9ce9b5-94ba-4ccd-aff5-071a29d91638']}>
          <ErrorBoundary>
            <Routes>
              <Route path="/bookings/:id" element={<BookingDetailPage />} />
            </Routes>
          </ErrorBoundary>
        </MemoryRouter>
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('#VF-2026-7988').length).toBeGreaterThan(0);
    });

    const custLabel = screen.getByText('Customer');
    const custName = screen.getByText('Arif Chowdhury');
    const custPhone = screen.getByText('+8801711122233');
    expect(custLabel).toBeInTheDocument();
    expect(custName).toBeInTheDocument();
    expect(custName.closest('.rounded-xl')).toBe(custPhone.closest('.rounded-xl'));
    expect(screen.queryByText('Tariqul Islam')).not.toBeInTheDocument();
  });
});
