import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthServiceMissionAnimation } from '../components/common/AuthServiceMissionAnimation';

let mockLanguage: 'en' | 'bn' = 'en';

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ language: mockLanguage, setLanguage: vi.fn(), t: (k: string) => k }),
}));

describe('AuthServiceMissionAnimation (AuthBrandShowcase)', () => {
  beforeEach(() => {
    mockLanguage = 'en';
  });

  it('renders clean role-aware customer/login pillars in EN and BN without legacy radar mock card', () => {
    const { rerender } = render(<AuthServiceMissionAnimation mode="login" />);

    expect(screen.getByText('Verified Local Marketplace · Dhaka')).toBeInTheDocument();
    expect(screen.getByText('NID & Trade Verified Specialists')).toBeInTheDocument();
    expect(screen.queryByText(/Rafiqul/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Smart Service Network/i)).not.toBeInTheDocument();

    mockLanguage = 'bn';
    rerender(<AuthServiceMissionAnimation mode="register_customer" />);
    expect(screen.getByText('এনআইডি ও ট্রেড যাচাইকৃত কারিগর')).toBeInTheDocument();
  });

  it('switches copy and highlights dynamically for service provider onboarding', () => {
    render(<AuthServiceMissionAnimation mode="register_provider" />);
    expect(screen.getByText('Verified Service Provider Network')).toBeInTheDocument();
    expect(screen.getByText('Direct Hourly & Open-Bid Jobs')).toBeInTheDocument();
    expect(screen.getByText('Confirmed Schedule Protection')).toBeInTheDocument();
    expect(screen.getByText('Clear Wallet & Mobile Withdrawals')).toBeInTheDocument();
  });
});
