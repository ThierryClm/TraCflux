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
    fenetre.on('console', m => { if (m.type() === 'error') console.log('POPUP ERREUR', m.text().slice(0, 300)); });
    fenetre.on('pageerror', e => console.log('POPUP EXCEPTION', String(e).slice(0, 300)));

    const champ = fenetre.locator('textarea.input-micro').first();
    await champ.waitFor();
    await champ.click();
    await fenetre.waitForTimeout(300);
    console.log('ACTIF', JSON.stringify(await fenetre.evaluate(() => ({
        tag: document.activeElement?.tagName,
        cls: (document.activeElement as HTMLElement | null)?.className,
        focus: document.hasFocus(),
    }))));

    console.log('ETAT', JSON.stringify(await champ.evaluate(el => ({
        readOnly: (el as HTMLTextAreaElement).readOnly,
        disabled: (el as HTMLTextAreaElement).disabled,
        v: (el as HTMLTextAreaElement).value.slice(0, 20),
    }))));
    // Une seule frappe, lue tout de suite puis après un délai : dit si la
    // touche n'arrive pas, ou si un rendu la réinitialise aussitôt.
    await fenetre.bringToFront();
    await champ.evaluate(el => (el as HTMLTextAreaElement).setSelectionRange(2, 2));
    await fenetre.keyboard.press('a');
    const direct = await champ.inputValue();
    await fenetre.waitForTimeout(500);
    const apres = await champ.inputValue();
    console.log('FRAPPE', JSON.stringify({ direct: direct.slice(0, 20), apres: apres.slice(0, 20) }));
    await champ.fill('abcdef');
    await fenetre.waitForTimeout(300);
    console.log('REMPLI', JSON.stringify({ v: await champ.inputValue(), recu: await fenetre.evaluate(() => (window as unknown as { __tfMicro?: string }).__tfMicro ?? null) }));

    await fenetre.keyboard.press('Control+a');
    await fenetre.keyboard.type('abcdef');
    await fenetre.waitForTimeout(500);
    console.log('VALEUR', JSON.stringify(await champ.evaluate(el => ({
        v: (el as HTMLTextAreaElement).value,
        sel: (el as HTMLTextAreaElement).selectionStart,
        actif: el === document.activeElement,
    }))));

    await expect(champ).toHaveValue('abcdef');
    await fenetre.keyboard.press('ArrowLeft');
    await fenetre.keyboard.press('ArrowLeft');
    await fenetre.keyboard.type('Z');
    await expect(champ).toHaveValue('abcdZef');
    expect(await champ.evaluate(el => (el as HTMLTextAreaElement).selectionStart)).toBe(5);
});
