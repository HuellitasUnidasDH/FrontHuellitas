import { vi } from 'vitest';
import { ServerWakeupService } from './server-wakeup.service';

describe('ServerWakeupService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays hidden for fast requests and activates after 3.5s pending threshold', () => {
    const service = new ServerWakeupService();

    service.trackRequestStart();
    vi.advanceTimersByTime(3400);
    expect(service.isWakingServer()).toBe(false);

    vi.advanceTimersByTime(200);
    expect(service.isWakingServer()).toBe(true);

    service.trackRequestEnd();
    expect(service.isWakingServer()).toBe(false);
  });

  it('keeps banner visible until all concurrent requests finish', () => {
    const service = new ServerWakeupService();

    service.trackRequestStart();
    service.trackRequestStart();
    vi.advanceTimersByTime(4000);
    expect(service.isWakingServer()).toBe(true);

    service.trackRequestEnd();
    expect(service.isWakingServer()).toBe(true);

    service.trackRequestEnd();
    expect(service.isWakingServer()).toBe(false);
  });
});
