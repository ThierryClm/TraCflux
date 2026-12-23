/**
 * Changement de langue avec une étude ouverte et modifiée. Régression de
 * référence : le bouton FR / EN recharge la page, ce qui fermait l'étude et
 * déclenchait l'avertissement « modifications non enregistrées » du
 * navigateur (PR #180).
 */
import { expect, test, type Page } from '@playwright/test';
import { projetEnCache, projetExemple, restaurer } from './aide';

/** Note, au prochain départ de la page, si le garde-fou l'a retenue. */
const observerGardeFou = (page: Page) => page.evaluate(() => {
    sessionStorage.removeItem('e2e-garde-fou');
    window.addEventListener('beforeunload', e => {
        sessionStorage.setItem('e2e-garde-fou', String(e.defaultPrevented));
    });
});

test("l'étude modifiée traverse le changement de langue, sans avertissement", async ({ page, context }) => {
    await projetEnCache(context, 'Mon carrefour', { ...projetExemple(), intersectionName: 'Carrefour restauré' });
    await page.goto('/');
    await restaurer(page, 'Mon carrefour');
    await page.locator('.tab-btn', { hasText: /^Propriétés$/ }).click();
    await page.locator('.properties-form input').first().fill('Carrefour modifié');
    await expect(page).toHaveTitle(/^\* TraCflux — Mon carrefour/);

    await observerGardeFou(page);
    await page.locator('.language-switch-btn[lang=en]').click();
    await expect(page).toHaveTitle(/^\* TraCflux — Mon carrefour/);
    await expect(page.getByRole('textbox', { name: 'Project name', exact: true })).toHaveValue('Mon carrefour');
    expect(await page.evaluate(() => sessionStorage.getItem('e2e-garde-fou'))).toBe('false');
    await page.locator('.tab-btn', { hasText: /^Properties$/ }).click();
    await expect(page.locator('.properties-form input').first()).toHaveValue('Carrefour modifié');
});
