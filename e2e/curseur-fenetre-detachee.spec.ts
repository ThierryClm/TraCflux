/**
 * Saisie dans une fenêtre détachée : le curseur doit rester là où on le met,
 * et la frappe doit atteindre le champ. Régression connue : la popup se
 * re-rendait à chaque frappe et réinitialisait le champ.
 */
import { expect, test } from '@playwright/test';
import { ouvrirExemple } from './aide';

test('le curseur reste en place quand on tape dans la fenêtre Conditions détachée', async ({ page, context }) => {
    await ouvrirExemple(page);

    const nouvelle = context.waitForEvent('page');
    await page.locator('.action-table-container .detach-btn').first().click();
    const fenetre = await nouvelle;
    const champ = fenetre.locator('textarea.input-micro').first();
    await champ.waitFor();
    await champ.click();
    await fenetre.bringToFront();

    // Partir d'un texte connu, curseur à la fin des six lettres.
    await fenetre.keyboard.press('Control+a');
    await fenetre.keyboard.type('abcdef');
    await fenetre.waitForTimeout(300);
    await expect(champ).toHaveValue('abcdef');
    await fenetre.keyboard.press('ArrowLeft');
    await fenetre.keyboard.press('ArrowLeft');
    await fenetre.keyboard.type('Z');
    await expect(champ).toHaveValue('abcdZef');
    expect(await champ.evaluate(el => (el as HTMLTextAreaElement).selectionStart)).toBe(5);
});
