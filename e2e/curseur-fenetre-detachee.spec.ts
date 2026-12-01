/**
 * Saisie dans une fenêtre détachée : le curseur doit rester là où on le met,
 * et ne pas repartir en fin de texte à la première frappe. Régression connue :
 * la popup se re-rendait à chaque frappe parce que son champ n'était pas
 * reconnu comme « en cours d'édition » (élément d'un autre realm JavaScript).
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

    // Partir d'un texte connu, curseur à la fin des six lettres.
    await fenetre.keyboard.press('Control+a');
    await fenetre.keyboard.type('abcdef');
    await expect(champ).toHaveValue('abcdef');

    // Revenir au milieu du texte et taper une lettre.
    await fenetre.keyboard.press('ArrowLeft');
    await fenetre.keyboard.press('ArrowLeft');
    await fenetre.keyboard.type('Z');

    await expect(champ).toHaveValue('abcdZef');
    // Le curseur doit suivre la lettre insérée (position 5), pas sauter à la fin.
    expect(await champ.evaluate(el => (el as HTMLTextAreaElement).selectionStart)).toBe(5);
});
