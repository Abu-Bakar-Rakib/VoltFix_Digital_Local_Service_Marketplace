import { describe, it, expect } from 'vitest';
import { formatNominatimAddress } from '../utils/geocoding';

describe('formatNominatimAddress', () => {
  it('combines road and neighbourhood/suburb and extracts city', () => {
    const result = formatNominatimAddress({
      display_name: 'Chipa Goli, Jigatala, Dhanmondi, Dhaka, 1209, Bangladesh',
      address: {
        road: 'Chipa Goli',
        neighbourhood: 'Jigatala',
        suburb: 'Dhanmondi',
        city: 'Dhaka',
      },
    });
    expect(result).toEqual({
      street: 'Chipa Goli, Jigatala',
      city: 'Dhaka',
    });
  });

  it('includes house number with road when available', () => {
    const result = formatNominatimAddress({
      address: {
        house_number: '24',
        road: 'Road 5',
        suburb: 'Banani',
        city: 'Dhaka',
      },
    });
    expect(result).toEqual({
      street: '24 Road 5, Banani',
      city: 'Dhaka',
    });
  });

  it('falls back to display_name or fallbackLabel when granular fields are absent', () => {
    expect(
      formatNominatimAddress({ display_name: 'Satmasjid Road, Dhanmondi, Dhaka, Bangladesh' })
    ).toEqual({
      street: 'Satmasjid Road, Dhanmondi, Dhaka',
      city: undefined,
    });

    expect(formatNominatimAddress(null, 'Uttara')).toEqual({
      street: 'Uttara',
    });
  });
});
