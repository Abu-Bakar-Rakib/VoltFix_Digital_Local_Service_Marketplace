import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { AuthProvider } from '../contexts/AuthContext';
import { BookingWizardModal } from '../components/booking/BookingWizardModal';
import { electricianService } from '../services/electrician.service';
import { ElectricianProfile } from '../types';
import { formatBdDate, getBdDateInputValue, getBdDisplayDateValue } from '../utils/dateTime';

const TOMORROW_ISO = getBdDateInputValue(1);
const TOMORROW_DMY = getBdDisplayDateValue(1);
const TOMORROW_DISPLAY = formatBdDate(`${TOMORROW_ISO}T10:00:00+06:00`);

vi.mock('../services/electrician.service', () => ({
  electricianService: {
    getBookedSlots: vi.fn(),
  },
}));

vi.mock('../components/maps/LocationPickerMap', () => ({
  LocationPickerMap: () => <div data-testid="mock-location-picker" />,
}));

const PROVIDER: ElectricianProfile = {
  id: 'pro-1',
  userId: 'u-pro',
  user: {
    id: 'u-pro',
    name: 'Tariqul Islam',
    email: '',
    role: 'SERVICE_PROVIDER',
    isVerified: true,
    isActive: true,
    createdAt: '',
  },
  experienceYears: 10,
  skills: ['Wiring'],
  serviceRadiusKm: 20,
  city: 'Dhaka',
  addressText: 'Gulshan 1, Dhaka',
  isOnline: true,
  verificationStatus: 'APPROVED',
  hourlyRate: 450,
  emergencyAvailable: true,
  ratingAverage: 5.0,
  reviewCount: 1,
};

describe('BookingWizardModal Schedule Conflict Guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('voltfix_language', 'en');
    sessionStorage.setItem('voltfix_token', 'test-token');
    sessionStorage.setItem(
      'voltfix_user',
      JSON.stringify({
        id: 'u-cust',
        name: 'Test Customer',
        email: 'cust@test.com',
        phone: '+8801711000011',
        role: 'CUSTOMER',
        isVerified: true,
        isActive: true,
        createdAt: '',
      })
    );
    // Lock tomorrow 10:00 AM - 11:30 AM (Asia/Dhaka +06:00)
    vi.mocked(electricianService.getBookedSlots).mockResolvedValue([
      {
        start: `${TOMORROW_ISO}T10:00:00+06:00`,
        end: `${TOMORROW_ISO}T11:30:00+06:00`,
        date: TOMORROW_ISO,
        displayDate: TOMORROW_DISPLAY,
        timeRange: '10:00 AM – 11:30 AM',
        durationMin: 60,
      },
    ]);
  });

  it('displays booked slots, blocks conflicting time, and unlocks Confirm once a free time is selected', async () => {
    const { container } = render(
      <LanguageProvider>
        <AuthProvider>
          <MemoryRouter>
            <BookingWizardModal
              electrician={PROVIDER}
              isOpen={true}
              onClose={vi.fn()}
              onSuccess={vi.fn()}
            />
          </MemoryRouter>
        </AuthProvider>
      </LanguageProvider>
    );

    await waitFor(() => expect(electricianService.getBookedSlots).toHaveBeenCalledWith('pro-1'));

    // Step 1 -> Step 2
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));
    // Step 2: Problem description -> Step 3
    fireEvent.change(
      screen.getByPlaceholderText(/Briefly describe the electrical issue/i),
      { target: { value: 'Breaker keeps tripping repeatedly in kitchen panel' } }
    );
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    // Step 3: Address & city -> Step 4
    await waitFor(() => expect(screen.getByPlaceholderText(/House 12, Road 4/i)).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText(/House 12, Road 4/i), {
      target: { value: 'House 10, Road 4, Banani' },
    });
    const textInputs = container.querySelectorAll('input[type="text"]');
    fireEvent.change(textInputs[1], { target: { value: 'Dhaka' } });
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    // Step 4: Choose tomorrow at conflicting 10:30
    await waitFor(() => expect(screen.getByPlaceholderText('dd/mm/yyyy')).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('dd/mm/yyyy'), {
      target: { value: TOMORROW_DMY },
    });
    const timeInput = container.querySelector('input[type="time"]') as HTMLInputElement;
    fireEvent.change(timeInput, { target: { value: '10:30' } });

    await waitFor(() => {
      expect(screen.getByText(new RegExp(`Already scheduled on ${TOMORROW_DMY.replace(/\//g, '\\/')}`, 'i'))).toBeInTheDocument();
      expect(screen.getAllByText(/10:00 AM – 11:30 AM/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('alert')).toHaveTextContent(/unavailable at this time/i);
    });
    expect(screen.getByRole('button', { name: /Confirm Booking/i })).toBeDisabled();

    // Switch to free time 14:00 -> conflict warning disappears and Confirm becomes enabled
    fireEvent.change(timeInput, { target: { value: '14:00' } });
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Confirm Booking/i })).not.toBeDisabled();
  });
});
