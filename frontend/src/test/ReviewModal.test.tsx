import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReviewModal } from '../components/review/ReviewModal';
import { LanguageProvider } from '../contexts/LanguageContext';
import { reviewService } from '../services/review.service';

vi.mock('../services/review.service', () => ({
  reviewService: {
    createReview: vi.fn(),
  },
}));

describe('ReviewModal Component', () => {
  beforeEach(() => {
    localStorage.setItem('voltfix_lang', 'en');
    vi.clearAllMocks();
  });

  it('starts with no predefined star selected and requires customer rating before submit', () => {
    render(
      <LanguageProvider>
        <ReviewModal
          bookingId="booking-123"
          electricianName="Rifat"
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </LanguageProvider>
    );

    expect(screen.getByText('Tap a star to rate')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Submit Review/i }));
    expect(screen.getByText('Please select a star rating.')).toBeInTheDocument();
    expect(reviewService.createReview).not.toHaveBeenCalled();
  });

  it('submits the star rating selected by customer without requiring long text', async () => {
    const onSuccess = vi.fn();
    (reviewService.createReview as any).mockResolvedValueOnce({ id: 'rev-1' });

    render(
      <LanguageProvider>
        <ReviewModal
          bookingId="booking-123"
          electricianName="Rifat"
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={onSuccess}
        />
      </LanguageProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Rate 4 stars' }));
    expect(screen.getByText('Very Good')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Submit Review/i }));

    await waitFor(() => {
      expect(reviewService.createReview).toHaveBeenCalledWith({
        bookingId: 'booking-123',
        rating: 4,
        comment: '',
      });
      expect(onSuccess).toHaveBeenCalled();
    });
  });
});
