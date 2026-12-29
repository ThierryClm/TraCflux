import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { EtatProjet } from './useTrafficLight';

const ADRESSE = './agent/etude';
const reponse = (status: number, corps: unknown, entetes: Record<string, string> = {}) =>
    new Response(corps === null ? null : JSON.stringify(corps), { status, headers: entetes });
const etat = (nom: string) => ({ projectName: nom }) as unknown as EtatProjet;

/** Monte la passerelle avec une étude à l'écran que le test peut changer. */
const monter = async (active: boolean) => {
    vi.resetModules();
    vi.stubEnv('VITE_PASSERELLE_AGENT', active ? '1' : '');
    const { usePasserelleAgent } = await import('./usePasserelleAgent');
    const { toast } = await import('../utils/toast');
    const info = vi.spyOn(toast, 'info').mockReturnValue(null);
    const ecran = { etude: etat('vide') };
    const ouvrir = vi.fn((e: EtatProjet) => { ecran.etude = e; });
    const marquerAnnulation = vi.fn();
    const rendu = renderHook(() => usePasserelleAgent({ getFullState: () => ecran.etude, ouvrir, marquerAnnulation }));
    return { ecran, ouvrir, marquerAnnulation, info, ...rendu };
};
const secondes = (n: number) => act(async () => { await vi.advanceTimersByTimeAsync(n * 1000); });

describe('usePasserelleAgent', () => {
    const requete = vi.fn<typeof fetch>();
    beforeEach(() => {
        vi.useFakeTimers();
        requete.mockReset();
        vi.stubGlobal('fetch', requete);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    it('ne fait rien sans le réglage de compilation', async () => {
        await monter(false);
        await secondes(5);
        expect(requete).not.toHaveBeenCalled();
    });

    it('ouvre l’étude du fichier, puis celle que l’agent a modifiée, annulable', async () => {
        requete.mockResolvedValueOnce(reponse(200, etat('A'), { ETag: '"1"' }));
        const p = await monter(true);
        await secondes(1);
        expect(p.ouvrir).toHaveBeenCalledTimes(1);
        expect(p.marquerAnnulation).not.toHaveBeenCalled();

        requete.mockResolvedValue(reponse(304, null));
        requete.mockResolvedValueOnce(reponse(200, etat('B'), { ETag: '"2"' }));
        await secondes(1);
        expect(requete).toHaveBeenLastCalledWith(ADRESSE, expect.objectContaining({ headers: { 'If-None-Match': '"1"' } }));
        expect(p.marquerAnnulation).toHaveBeenCalledTimes(1);
        expect(p.ecran.etude).toEqual(etat('B'));
        p.unmount();
    });

    it('écrit ce que l’utilisateur modifie et le prévient si l’agent écrivait aussi', async () => {
        requete.mockResolvedValue(reponse(304, null));
        requete.mockResolvedValueOnce(reponse(200, etat('A'), { ETag: '"1"' }));
        const p = await monter(true);
        await secondes(2);

        p.ecran.etude = etat('saisie');
        requete.mockResolvedValueOnce(reponse(204, null, { ETag: '"3"', 'X-Mise-De-Cote': 'agent.json' }));
        await secondes(2);
        const [, options] = requete.mock.calls.find(([, o]) => o?.method === 'PUT') ?? [];
        expect(options?.body).toBe(JSON.stringify(etat('saisie')));
        expect(options?.headers).toMatchObject({ 'If-Match': '"1"' });
        expect(p.info).toHaveBeenCalledTimes(1);
        p.unmount();
    });
});
