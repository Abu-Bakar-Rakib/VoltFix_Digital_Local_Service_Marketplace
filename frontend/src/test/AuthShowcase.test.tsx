import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { AuthServiceMissionAnimation } from '../components/common/AuthServiceMissionAnimation';

let mockLanguage: 'en' | 'bn' = 'en';

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ language: mockLanguage, setLanguage: vi.fn(), t: (k: string) => k }),
}));

describe('AuthServiceMissionAnimation (AuthBrandShowcase)', () => {
  beforeEach(() => {
    mockLanguage = 'en';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('cycles animated customer workflow stages in EN and BN cleanly without legacy mock card', () => {
    vi.useFakeTimers();
    const { rerender } = render(<AuthServiceMissionAnimation mode="login" />);

    expect(screen.getByTestId('auth-flow-animation')).toBeInTheDocument();
    expect(screen.getByText('Verified Home Services,')).toBeInTheDocument();
    expect(screen.getByText('Booked in Minutes.')).toBeInTheDocument();
    expect(screen.getByText('Pick Trade & Slot')).toBeInTheDocument();
    expect(screen.queryByText(/Rafiqul/i)).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2700);
    });
    expect(screen.getByText('Verified Pro Matched')).toBeInTheDocument();

    mockLanguage = 'bn';
    rerender(<AuthServiceMissionAnimation mode="register_customer" />);
    expect(screen.getByText('কাছাকাছি দক্ষ কারিগর খুঁজুন,')).toBeInTheDocument();
  });

  it('switches animated workflow stages dynamically for service provider onboarding', () => {
    render(<AuthServiceMissionAnimation mode="register_provider" />);
    expect(screen.getByText('Turn Your Trade Skills')).toBeInTheDocument();
    expect(screen.getByText('Into Steady Income.')).toBeInTheDocument();
    expect(screen.getByText('Receive Direct & Bid Jobs')).toBeInTheDocument();
  });
});
