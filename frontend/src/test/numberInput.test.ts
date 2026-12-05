import { describe, it, expect } from 'vitest';
import {
  handleBoundedNumberChange,
  MAX_SERVICE_AMOUNT,
  MAX_HOURLY_RATE,
} from '../utils/numberInput';

const makeEvent = (value: string) =>
  ({ target: { value } } as React.ChangeEvent<HTMLInputElement>);

describe('handleBoundedNumberChange', () => {
  it('strips leading zeros such as 0200 -> 200', () => {
    const ev = makeEvent('0200');
    const result = handleBoundedNumberChange(ev, { min: 0, max: MAX_SERVICE_AMOUNT });
    expect(result).toBe(200);
    expect(ev.target.value).toBe('200');
  });

  it('clamps amounts exceeding max (e.g. 100000 -> 50000)', () => {
    const ev = makeEvent('100000');
    const result = handleBoundedNumberChange(ev, { min: 0, max: MAX_SERVICE_AMOUNT });
    expect(result).toBe(MAX_SERVICE_AMOUNT);
    expect(ev.target.value).toBe(String(MAX_SERVICE_AMOUNT));
  });

  it('clamps hourly rate to MAX_HOURLY_RATE', () => {
    const ev = makeEvent('25000');
    const result = handleBoundedNumberChange(ev, { min: 10, max: MAX_HOURLY_RATE });
    expect(result).toBe(MAX_HOURLY_RATE);
    expect(ev.target.value).toBe(String(MAX_HOURLY_RATE));
  });
});
