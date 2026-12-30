import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { JobProgressTracker } from '../components/booking/JobProgressTracker';

const LABELS: Record<string, string> = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  ON_THE_WAY: 'On the way',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
};

describe('JobProgressTracker', () => {
  it('displays active step banner, step counter, and stage timestamps', () => {
    render(
      <JobProgressTracker
        status="ON_THE_WAY"
        statusHistory={[
          {
            id: 'h1',
            bookingId: 'b1',
            toStatus: 'PENDING',
            changedByUserId: 'u1',
            createdAt: '2026-12-01T06:00:00.000Z', // 12:00 PM BD
          },
          {
            id: 'h2',
            bookingId: 'b1',
            toStatus: 'ACCEPTED',
            changedByUserId: 'u2',
            createdAt: '2026-12-01T07:15:00.000Z', // 01:15 PM BD
          },
        ]}
        isBn={false}
        title="LIVE JOB PROGRESS TRACKER"
        getStatusLabel={(s) => LABELS[s] || s}
      />
    );

    expect(screen.getByText('LIVE JOB PROGRESS TRACKER')).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 5')).toBeInTheDocument();
    expect(screen.getAllByText('12:00 PM').length).toBeGreaterThan(0);
    expect(screen.getAllByText('01:15 PM').length).toBeGreaterThan(0);
  });

  it('displays cancellation banner when status is CANCELLED', () => {
    render(
      <JobProgressTracker
        status="CANCELLED"
        cancellationReason="Customer rescheduled"
        isBn={false}
        title="LIVE JOB PROGRESS TRACKER"
        getStatusLabel={(s) => s}
      />
    );

    expect(screen.getByText('Booking Cancelled')).toBeInTheDocument();
    expect(screen.getByText('Customer rescheduled')).toBeInTheDocument();
  });

  it('renders clean non-wrapping Bangla timestamps without mixed AM/PM', () => {
    const bnLabels: Record<string, string> = {
      PENDING: 'অপেক্ষমাণ',
      ACCEPTED: 'গৃহীত',
      ON_THE_WAY: 'পথে আছেন',
      IN_PROGRESS: 'চলমান',
      COMPLETED: 'সম্পন্ন',
    };

    render(
      <JobProgressTracker
        status="COMPLETED"
        statusHistory={[
          {
            id: 'h1',
            bookingId: 'b1',
            toStatus: 'PENDING',
            changedByUserId: 'u1',
            createdAt: '2026-12-30T04:26:00.000Z', // সকাল ১০:২৬
          },
          {
            id: 'h2',
            bookingId: 'b1',
            toStatus: 'COMPLETED',
            changedByUserId: 'u2',
            createdAt: '2026-12-30T07:38:00.000Z', // দুপুর ১:৩৮
          },
        ]}
        isBn={true}
        title="লাইভ কাজের অগ্রগতি"
        getStatusLabel={(s) => bnLabels[s] || s}
      />
    );

    const morningTimes = screen.getAllByText('সকাল ১০:২৬');
    expect(morningTimes.length).toBeGreaterThan(0);
    expect(screen.getAllByText('দুপুর ১:৩৮').length).toBeGreaterThan(0);
    expect(screen.queryByText(/AM|PM/)).not.toBeInTheDocument();
    expect(morningTimes[0].closest('.whitespace-nowrap')).toBeInTheDocument();
  });
});
