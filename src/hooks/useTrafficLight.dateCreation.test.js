import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTrafficLight } from './useTrafficLight';

const fuseauInitial = process.env.TZ;

beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
    vi.useRealTimers();
    if (fuseauInitial === undefined) delete process.env.TZ;
    else process.env.TZ = fuseauInitial;
});

describe('date de création d\'un nouveau projet', () => {
    // Fuseau imposé : la CI tourne en UTC, où le défaut ne se voit pas.
    it.each([
        ['Europe/Paris', '2026-12-28T23:30:00Z', '2026-12-29'],
        ['Europe/Paris', '2026-07-14T23:30:00Z', '2026-07-15'],
        ['America/Martinique', '2026-12-29T01:00:00Z', '2026-12-28'],
        ['Europe/Paris', '2026-03-05T12:00:00Z', '2026-03-05'],
    ])('est celle du jour local (%s, %s)', (fuseau, instant, attendue) => {
        process.env.TZ = fuseau;
        vi.setSystemTime(new Date(instant));
        const { result } = renderHook(() => useTrafficLight());

        act(() => { result.current.resetToNewProject(); });

        expect(result.current.projectProperties.dateCreation).toBe(attendue);
    });
});
