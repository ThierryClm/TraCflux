import { useRef, useEffect, useCallback, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { Root } from 'react-dom/client';
import { isFilePickerActive } from '../utils/filePicker';
import { toast } from '../utils/toast';
import { placerSansEscamotage } from '../utils/popupPlacement';
import { usePrefsVerrou, type SectionVerrou } from '../utils/verrouSaisie';
import { t } from '../i18n';

/**
 * Shared registry of all open popup windows.
 * Allows coordinated focus management across multiple popups.
 */
// --- Mémoire de position des fenêtres détachées ---------------------------
// Une position dépend de l'ÉCRAN, pas du projet : elle vit donc dans le
// navigateur. Rangée dans le projet, elle rouvrirait les fenêtres hors champ
// sur un poste d'une autre résolution.
const GEOMETRY_KEY = 'popup_geometry';

interface PopupPosition {
    left: number;
    top: number;
}

interface PopupRect {
    x: number;
    y: number;
    w: number;
    h: number;
}

interface PopupScreenBounds {
    left: number;
    top: number;
    width: number;
    height: number;
}

interface PopupContentSize {
    width: number;
    height: number;
}

interface PopupDocument extends Document {
    __tcfluxEditingListeners?: boolean;
}

interface PopupWindowOptions {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    width: number;
    height: number;
    contentSize?: PopupContentSize | null;
    geometryKey?: string | null;
    showTitleBanner?: boolean;
    sectionVerrou?: SectionVerrou;
    verrouille?: boolean;
}

export interface PopupWindowHandle {
    renderToPopup: (content: ReactNode) => void;
    popupWindow: RefObject<Window | null>;
    popupOpen: boolean;
    retryOpen: () => void;
    /** Dernière ouverture refusée par le bloqueur de fenêtres (tant que la fenêtre est demandée). */
    bloquee: boolean;
}

const readPopupPosition = (key: string | null): PopupPosition | null => {
    if (!key) return null;
    try {
        const all = JSON.parse(localStorage.getItem(GEOMETRY_KEY) || '{}') as Record<string, PopupPosition>;
        const g = all[key];
        return (g && Number.isFinite(g.left) && Number.isFinite(g.top)) ? g : null;
    } catch { return null; }
};

const writePopupPosition = (key: string | null, left: number, top: number) => {
    if (!key) return;
    try {
        const all = JSON.parse(localStorage.getItem(GEOMETRY_KEY) || '{}') as Record<string, PopupPosition>;
        all[key] = { left, top };
        localStorage.setItem(GEOMETRY_KEY, JSON.stringify(all));
    } catch { /* quota, navigation privée */ }
};

/**
 * Texte des règles d'une feuille de style liée.
 *
 * Renvoie null si la feuille n'est pas lisible — pas encore chargée dans la
 * fenêtre parente, ou servie par une autre origine, auquel cas cssRules lève
 * une SecurityError. L'appelant s'en tient alors au <link> cloné.
 */
const cssTextOf = (link: HTMLLinkElement) => {
    try {
        const sheet = link.sheet;
        if (!sheet) return null;
        return Array.from(sheet.cssRules).map(r => r.cssText).join('\n');
    } catch {
        return null;
    }
};

// Part de la fenêtre devant rester dans la zone utile pour qu'une position
// mémorisée soit jugée encore bonne.
const VISIBLE_RATIO = 0.6;

const screenBounds = (popup: Window): PopupScreenBounds | null => {
    const scr = popup.screen as Screen & { availLeft?: number; availTop?: number };
    if (!scr || !scr.availWidth || !scr.availHeight) return null;
    return {
        left: typeof scr.availLeft === 'number' ? scr.availLeft : 0,
        top: typeof scr.availTop === 'number' ? scr.availTop : 0,
        width: scr.availWidth,
        height: scr.availHeight
    };
};

const isSufficientlyVisible = (popup: Window) => {
    const b = screenBounds(popup);
    if (!b) return true; // aucune information : ne pas déplacer à l'aveugle
    const w = popup.outerWidth || popup.innerWidth || 0;
    const h = popup.outerHeight || popup.innerHeight || 0;
    if (!w || !h) return true;
    const visW = Math.min(popup.screenX + w, b.left + b.width) - Math.max(popup.screenX, b.left);
    const visH = Math.min(popup.screenY + h, b.top + b.height) - Math.max(popup.screenY, b.top);
    return visW >= w * VISIBLE_RATIO && visH >= h * VISIBLE_RATIO;
};

// Rectangle attribué à chaque fenêtre lors de son placement. On ne peut pas se
// fier au seul screenX des autres fenêtres : après un moveTo, le système met un
// temps à répercuter la nouvelle position, et deux fenêtres placées coup sur
// coup se croiraient toutes deux seules au centre.
const placesAttribuees = new WeakMap<Window, PopupRect>();

// Rectangles des fenêtres déjà placées, hors celle qu'on est en train de poser.
const placesOccupees = (popup: Window): PopupRect[] => {
    const rects: PopupRect[] = [];
    for (const autre of openPopups) {
        if (autre === popup) continue;
        try {
            if (autre.closed) continue;
            const rect = placesAttribuees.get(autre) || {
                x: autre.screenX, y: autre.screenY,
                w: autre.outerWidth || 0, h: autre.outerHeight || 0
            };
            if (rect.w > 0 && rect.h > 0) rects.push(rect);
        } catch { /* fenêtre en cours de fermeture */ }
    }
    return rects;
};

/** Nom de la fenêtre détachée, dérivé de son titre : sert à la retrouver. */
export const nomFenetre = (title: string) => title.replace(/\s+/g, '_');

/** Caractéristiques passées à window.open pour une fenêtre détachée. */
export const caracteristiquesFenetre = (width: number, height: number, left?: number, top?: number) =>
    `width=${width},height=${height}${left == null ? '' : `,left=${left}`}${top == null ? '' : `,top=${top}`},resizable=yes,scrollbars=yes,menubar=no,toolbar=yes,location=yes,status=no`;

const openPopups = new Set<Window>();
let isBringingToFront = false;
let lastBringTime = 0;

// Toast « popups bloquées » : on n'avertit qu'une fois par session.
// Quand un projet rouvre 3 fenêtres détachées, le navigateur n'autorise
// qu'un seul window.open() par geste utilisateur — sans dédoublonnage,
// l'utilisateur recevrait 2 alertes consécutives pour le même problème.
let popupBlockedNotified = false;

// Drapeau « une modale main-window réclame le premier plan ». Quand on ouvre
// une modale React dans la fenêtre principale alors qu'une fenêtre détachée
// est focus, le mécanisme bringAllPopupsToFront masquerait la modale derrière
// la popup OS. Ce flag suspend temporairement ce comportement.
let mainModalActive = false;

export function setMainModalActive(active: boolean) {
    mainModalActive = !!active;
    if (mainModalActive) {
        // Ramène la fenêtre principale au premier plan pour que la modale soit visible.
        try { window.focus(); } catch { /* ignore */ }
    }
}

export function isMainModalActive() {
    return mainModalActive;
}

// Recouvrements ouverts DANS la fenêtre principale (menus, listes déroulantes).
// Ce sont des éléments du DOM : une fenêtre détachée est une fenêtre de l'OS,
// elle passe donc devant quoi qu'on fasse côté z-index. Tant qu'un menu est
// déployé, on suspend la remontée automatique des popups — sinon le menu se
// retrouvait masqué une seconde après son ouverture, sans que l'utilisateur
// ait rien fait.
const openMainOverlays = new Set<string>();

export function setMainOverlayOpen(key: string, open: boolean) {
    if (open) openMainOverlays.add(key);
    else openMainOverlays.delete(key);
}

const isMainOverlayOpen = () => openMainOverlays.size > 0;

// --- Suspension du re-rendu des popups pendant l'édition d'un champ ---------
// Re-rendre une fenêtre détachée (renderToPopup) pendant qu'on tape dedans vole
// le focus/curseur. Approche directe : au moment de rendre, on regarde si un
// champ de CETTE popup a le focus (popup.document.activeElement). Si oui, on
// DIFFÈRE (on mémorise le contenu) ; on l'applique quand le champ perd le focus
// (événement focusout → flush).
const popupFlushers = new Set<() => void>(); // fn() par popup : applique le contenu en attente si plus en édition

// Champ de SAISIE texte/nombre où le focus et le curseur doivent être préservés.
// On exclut range (curseurs de recadrage), checkbox/radio, boutons, color, file…
// qui n'ont pas de curseur de texte et gagnent à se mettre à jour en direct.
const TYPES_SANS_CURSEUR = ['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file'];

const isFieldEl = (el: Element | null): boolean => {
    // Le test porte sur la balise : `instanceof` échoue pour un élément d'une
    // fenêtre détachée, qui appartient à un autre realm JavaScript. Le champ
    // n'était alors pas reconnu, la popup se re-rendait à chaque frappe et le
    // curseur repartait en fin de ligne.
    if (!el) return false;
    if ((el as HTMLElement).isContentEditable) return true;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName === 'INPUT') {
        return !TYPES_SANS_CURSEUR.includes(((el as HTMLInputElement).type || 'text').toLowerCase());
    }
    return false;
};

const flushAllPopups = () => {
    popupFlushers.forEach(fn => { try { fn(); } catch { /* ignore */ } });
};

// Contrôle en cours d'usage dans la fenêtre active : remonter une popup replierait
// une liste et retirerait un instant le clavier à un champ. Le test porte sur la
// balise, `instanceof` échouant sur un élément de popup, et reste distinct de
// isFieldEl : une liste garde le focus après le choix, et le rendu d'une popup
// ne doit pas attendre qu'on la quitte.
const isControleEnCours = (doc: Document) => {
    if (!doc.hasFocus()) return false;
    const el = doc.activeElement as HTMLElement | null;
    if (el?.tagName === 'SELECT' || el?.tagName === 'TEXTAREA' || el?.isContentEditable) return true;
    return el?.tagName === 'INPUT' && !TYPES_SANS_CURSEUR.includes((el as HTMLInputElement).type.toLowerCase());
};

// Un champ de saisie ou une liste sont-ils en cours d'usage (fenêtre principale
// ou popup) ? Sert à suspendre la remontée des popups au premier plan (qui
// volerait leur focus) tant qu'on s'en sert.
const isEditingAnyField = () => {
    if (isFieldEl(document.activeElement) || isControleEnCours(document)) return true;
    for (const p of openPopups) {
        try {
            if (!p.closed && isControleEnCours(p.document)) return true;
        } catch { /* closed */ }
    }
    return false;
};

// À la perte de focus d'un champ, on tente d'appliquer les rendus en attente
// (différé pour laisser le focus se stabiliser lors d'un Tab entre champs :
// chaque flush ne s'exécute que si sa popup n'a plus de champ actif).
const onFieldFocusOut = () => { setTimeout(flushAllPopups, 0); };

// Attache l'écouteur de fin d'édition à un document (principal ou popup).
const installEditingListeners = (doc: PopupDocument) => {
    if (!doc || doc.__tcfluxEditingListeners) return;
    doc.__tcfluxEditingListeners = true;
    doc.addEventListener('focusout', onFieldFocusOut);
};

export function bringAllPopupsToFront(except: Window | null) {
    if (isBringingToFront || openPopups.size === 0 || isFilePickerActive() || mainModalActive || isEditingAnyField()) return;
    // Un clic DANS une popup reste prioritaire (multi-écrans) ; seule la
    // remontée initiée par la fenêtre principale cède le pas à ses menus.
    if (except === null && isMainOverlayOpen()) return;
    const now = Date.now();
    if (now - lastBringTime < 200) return;
    isBringingToFront = true;
    lastBringTime = now;

    // Quand le déclenchement vient de la fenêtre principale (except === null,
    // p. ex. un clic dans un champ), remonter les popups appelle popup.focus()
    // qui vole le focus clavier du champ en cours. On capture donc l'élément
    // actif (et sa sélection) AVANT de remonter les popups, pour le restituer
    // ensuite. Le but du mécanisme est seulement le z-order (popups visibles
    // sur un 2e écran), pas la prise de focus.
    let savedActive: {
        el: HTMLElement;
        start?: number | null;
        end?: number | null;
    } | null = null;
    if (except === null) {
        const el = document.activeElement;
        if (el instanceof HTMLElement && el !== document.body) {
            let start: number | null | undefined;
            let end: number | null | undefined;
            try {
                if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
                    && typeof el.selectionStart === 'number') {
                    start = el.selectionStart;
                    end = el.selectionEnd;
                }
            } catch { /* champs sans sélection (number, etc.) */ }
            savedActive = { el, start, end };
        }
    }

    openPopups.forEach(p => {
        if (p !== except && !p.closed) p.focus();
    });
    if (except && !except.closed) except.focus();

    // Restituer le focus à la fenêtre principale + au champ d'origine.
    if (savedActive) {
        try {
            window.focus();
            savedActive.el.focus({ preventScroll: true });
            if (savedActive.start !== undefined
                && (savedActive.el instanceof HTMLInputElement || savedActive.el instanceof HTMLTextAreaElement)) {
                savedActive.el.setSelectionRange(savedActive.start, savedActive.end ?? savedActive.start);
            }
        } catch { /* ignore */ }
    }

    setTimeout(() => { isBringingToFront = false; }, 200);
}

// Install shared listeners on the main window (once)
let mainListenerInstalled = false;
let bringPopupsTimer: ReturnType<typeof setTimeout> | null = null;
function installMainListener() {
    if (mainListenerInstalled) return;
    mainListenerInstalled = true;

    const bringPopupsIfAllowed = () => {
        if (openPopups.size === 0 || isBringingToFront || isFilePickerActive() || mainModalActive) return;
        if (isMainOverlayOpen()) return;
        if (bringPopupsTimer) clearTimeout(bringPopupsTimer);
        bringPopupsTimer = setTimeout(() => {
            bringPopupsTimer = null;
            if (isFilePickerActive()) return;
            bringAllPopupsToFront(null);
        }, 1000);
        // Note : la temporisation est relue à l'échéance (bringAllPopupsToFront
        // revérifie les gardes), un menu ouvert entre-temps annule donc l'effet.
        // L'édition n'est jugée qu'à ce moment : au mousedown, le focus n'a pas
        // encore bougé, et cliquer hors d'une liste doit bien remonter les popups.
    };

    // When main window regains focus from outside (alt-tab, taskbar)
    window.addEventListener('focus', bringPopupsIfAllowed);

    // When user clicks inside the main window (covers tab switches, buttons, etc.)
    document.addEventListener('mousedown', bringPopupsIfAllowed);

    // Close all popups when the main window is closed
    window.addEventListener('beforeunload', () => {
        openPopups.forEach(p => { if (!p.closed) p.close(); });
    });

    // Suivi de l'édition de champ sur la fenêtre principale.
    installEditingListeners(document);
}

/**
 * Custom hook to manage a window.open() popup that renders React content.
 * - Copies all stylesheets from the parent window
 * - Handles popup close detection
 * - Syncs light/dark mode
 * - Keeps all popups on top via shared registry
 *
 * @param {{width: number, height: number}} [contentSize] - Taille exacte
 *        attendue pour la zone utile. Le gabarit width/height passé à
 *        window.open est une estimation : la hauteur du chrome du navigateur
 *        (barre de titre, barre d'adresse) varie et n'est pas connue d'avance.
 *        Quand contentSize est fourni, la fenêtre est réajustée après ouverture
 *        pour que innerWidth/innerHeight tombent juste — sans quoi une fenêtre
 *        pourtant plus grande que son contenu se retrouve avec des ascenseurs.
 * @param {boolean} [showTitleBanner=true] - Affiche le bandeau d'identification
 *        interne. L'image du carrefour le masque : le titre système de sa
 *        fenêtre fournit déjà le contexte et le bandeau créait une marge haute.
 */
// Hauteur du bandeau d'identification posé en tête des fenêtres détachées qui
// le demandent. Déclarée ici et nulle part ailleurs : le style la consomme, et
// `applySize` l'ajoute à la taille demandée par l'appelant. L'image du carrefour
// le masque pour retrouver un contenu jointif avec le haut de sa fenêtre.
const BANDEAU_HAUTEUR = 28;

// Épaisseur du cadre qui entoure une fenêtre détachée. Le bandeau dit où la
// fenêtre commence ; ce cadre dit où elle s'arrête, sur les quatre côtés. Huit
// pixels : à trois, il se lisait comme un liseré décoratif et deux fenêtres
// sombres posées côte à côte se confondaient encore. Il entre dans le calcul de
// la hauteur du contenu, sans quoi la fenêtre gagne une barre de défilement.
const CADRE_EPAISSEUR = 8;

// Coupe « Données trafic — VRM_Prio » en deux. Le tiret cadratin sépare le nom
// de la fenêtre du contexte (plan de feu, carrefour) ; sans lui, tout le titre
// reste à gauche.
const couperTitre = (t: string) => {
    const [gauche, ...reste] = String(t || '').split('—');
    return { gauche: gauche.trim(), droite: reste.join('—').trim() };
};

// Reporte le titre dans le bandeau. Tolérant : une fenêtre en cours de
// fermeture, ou rouverte sans bandeau, ne doit pas faire échouer l'appelant.
const ecrireBandeau = (popup: Window, titre: string) => {
    try {
        const bandeau = popup?.document?.getElementById('popup-bandeau');
        if (!bandeau) return;
        const { gauche, droite } = couperTitre(titre);
        const nom = bandeau.querySelector('.bandeau-nom');
        const contexte = bandeau.querySelector('.bandeau-contexte');
        if (nom) nom.textContent = gauche;
        if (contexte) contexte.textContent = droite;
    } catch { /* fenêtre fermée entre-temps */ }
};

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   title: string | null,
 *   width: number,
 *   height: number,
 *   contentSize?: { width: number, height: number } | null,
 *   geometryKey?: string | null,
 *   showTitleBanner?: boolean
 * }} options
 */
const usePopupWindow = ({
    isOpen,
    onClose,
    title: titreSansVerrou,
    width,
    height,
    contentSize = null,
    geometryKey = null,
    showTitleBanner = true,
    sectionVerrou,
    verrouille = false
}: PopupWindowOptions): PopupWindowHandle => {
    const prefs = usePrefsVerrou();
    // Devant le PF : la mention reste dans le nom du bandeau, même si le contexte est tronqué.
    const title = verrouille || (sectionVerrou && prefs[sectionVerrou])
        ? titreSansVerrou.replace(/(?= — )|$/, t(' (verrouillé)')) : titreSansVerrou;
    const bannerHeight = showTitleBanner ? BANDEAU_HAUTEUR : 0;
    const popupRef = useRef<Window | null>(null);
    const [popupOpen, setPopupOpen] = useState(false);
    const [refusee, setRefusee] = useState(false);
    const [openAttempt, setOpenAttempt] = useState(0);
    const rootRef = useRef<Root | null>(null);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const contentSizeRef = useRef(contentSize);
    contentSizeRef.current = contentSize;
    // Identité stable pour la mémoire de position. Le titre ne peut pas servir
    // de clé : il porte le nom du carrefour et celui du plan de feux actif.
    const geometryKeyRef = useRef(geometryKey);
    geometryKeyRef.current = geometryKey;
    // Tant que le placement initial n'a pas eu lieu, la position courante est
    // celle qu'a choisie le navigateur : la mémoriser écraserait la bonne.
    const placedRef = useRef(false);
    const lastPosRef = useRef<{ x: number | null; y: number | null }>({ x: null, y: null });
    // Dernier contenu à afficher, mis en attente pendant l'édition d'un champ.
    const pendingContentRef = useRef<ReactNode>(null);
    // Seule la dernière demande de dimensionnement mesure son résidu.
    const residuJetonRef = useRef(0);

    // Applique le contenu en attente, mais seulement si cette popup n'a plus de
    // champ en cours d'édition (sinon on préserve encore le focus — cas du Tab
    // vers un autre champ de la même popup).
    const flushPending = useCallback(() => {
        if (pendingContentRef.current == null) return;
        const popup = popupRef.current;
        if (!rootRef.current || !popup || popup.closed) return;
        if (isFieldEl(popup.document.activeElement)) return;
        rootRef.current.render(pendingContentRef.current);
        pendingContentRef.current = null;
    }, []);

    // Enregistre le flush de cette popup dans le registre global.
    useEffect(() => {
        popupFlushers.add(flushPending);
        return () => { popupFlushers.delete(flushPending); };
    }, [flushPending]);

    // Dimensionne la fenêtre pour que sa zone utile fasse exactement contentSize.
    //
    // Taille ABSOLUE visée, jamais un cumul d'ajouts : la version précédente
    // mesurait le débordement et l'ajoutait, si bien qu'une mesure prise avant
    // stabilisation de la mise en page agrandissait la fenêtre sans que rien ne
    // la ramène ensuite. Ici le résidu mesuré s'ajoute à la CIBLE, pas à la
    // taille courante — appeler la fonction dix fois de suite donne dix fois le
    // même résultat.
    const applySize = useCallback(() => {
        const popup = popupRef.current;
        const target = contentSizeRef.current;
        if (!target || !popup || popup.closed) return;
        try {
            const iw = popup.innerWidth;
            const ih = popup.innerHeight;
            if (!iw || !ih) return; // fenêtre pas encore dimensionnée

            // Plafond : la zone utile de l'écran, chrome du navigateur déduit.
            const b = screenBounds(popup);
            const chromeW = Math.max(0, (popup.outerWidth || iw) - iw);
            const chromeH = Math.max(0, (popup.outerHeight || ih) - ih);
            const maxW = b ? Math.max(200, b.width - 40 - chromeW) : Infinity;
            const maxH = b ? Math.max(200, b.height - 60 - chromeH) : Infinity;

            // resizeTo et non resizeBy : un écart relatif se calcule sur la
            // taille LUE, et Chrome la rapporte parfois fausse pendant
            // l'ouverture (fenêtre lue à la taille de l'écran alors qu'elle
            // est déjà ajustée). L'écart retranché ramenait alors la fenêtre à
            // une bande pleine largeur de quelques pixels de haut. Une taille
            // absolue reste juste quelle que soit la lecture.
            const poser = (w: number, h: number) => {
                const cw = Math.min(Math.round(w), maxW);
                const ch = Math.min(Math.round(h), maxH);
                if (cw !== popup.innerWidth || ch !== popup.innerHeight) {
                    popup.resizeTo(cw + chromeW, ch + chromeH);
                }
            };

            // 1. La cible annoncée, cadre compris. L'appelant décrit son
            //    contenu ; le bandeau et le cadre de 8 px sont du chrome ajouté
            //    ici, ils ne doivent pas le rogner. Oublier le cadre laissait la
            //    zone utile 16 px trop petite après chaque zoom : ascenseurs.
            const cibleW = target.width + 2 * CADRE_EPAISSEUR;
            const cibleH = target.height + bannerHeight + 2 * CADRE_EPAISSEUR;
            poser(cibleW, cibleH);

            // 2. Le résidu réellement mesuré — hauteur exacte de la barre
            //    d'outils, mise à l'échelle qui tombe sur une fraction de pixel.
            //    Ajouté à la CIBLE, et borné par l'écran. La mesure attend que la
            //    fenêtre ait pris la taille demandée : resizeTo est asynchrone,
            //    et une mesure prise sur l'ancienne mise en page (avant un zoom)
            //    donnait un résidu faux, que la passe suivante effaçait.
            const jeton = ++residuJetonRef.current;
            const mesurer = (essai: number) => {
                if (jeton !== residuJetonRef.current || popup.closed) return;
                const pret = Math.abs(popup.innerWidth - Math.min(Math.round(cibleW), maxW)) <= 1
                    && Math.abs(popup.innerHeight - Math.min(Math.round(cibleH), maxH)) <= 1;
                if (!pret && essai < 8) {
                    setTimeout(() => mesurer(essai + 1), 40);
                    return;
                }
                const el = popup.document.querySelector('[data-fit-scroll]');
                if (!el) return;
                const extraW = Math.max(0, Math.ceil(el.scrollWidth - el.clientWidth));
                const extraH = Math.max(0, Math.ceil(el.scrollHeight - el.clientHeight));
                // Au-delà de quelques dizaines de pixels, ce n'est plus un résidu
                // mais une mise en page pas encore stabilisée : on ne gonfle pas.
                if ((extraW || extraH) && extraW <= 40 && extraH <= 40) poser(cibleW + extraW, cibleH + extraH);
            };
            setTimeout(() => mesurer(0), 0);
        } catch { /* redimensionnement refusé par le navigateur */ }
    }, [bannerHeight]);

    // Recentre la fenêtre sur l'écran, une fois sa taille définitive connue.
    //
    // Le `left`/`top` passé à window.open n'est qu'un souhait : le navigateur
    // l'ignore dans plusieurs cas — ouverture hors geste utilisateur (c'est le
    // cas au chargement d'un projet, qui rouvre les fenêtres mémorisées), ou
    // réutilisation d'une fenêtre nommée dont il a retenu la géométrie. La
    // fenêtre retombait alors dans l'angle supérieur gauche, par-dessus la
    // barre de menus. On repose donc la position explicitement.
    //
    // Le centrage se fait sur la zone utile de l'ÉCRAN et non sur la fenêtre
    // principale : celle-ci peut être étroite ou déportée, et une fenêtre
    // détachée centrée sur elle finit hors champ.
    const placeWindow = useCallback(() => {
        const popup = popupRef.current;
        if (!popup || popup.closed) return;
        try {
            const w = popup.outerWidth || popup.innerWidth || 0;
            const h = popup.outerHeight || popup.innerHeight || 0;
            if (!w || !h) return; // pas encore dimensionnée : on repassera

            // 1. Position mémorisée, si elle laisse la fenêtre suffisamment
            //    visible. La vérification se fait APRÈS le déplacement : sur un
            //    poste multi-écrans, popup.screen suit la fenêtre, ce qui valide
            //    correctement une position sur l'écran secondaire.
            const saved = readPopupPosition(geometryKeyRef.current);
            if (saved) {
                popup.moveTo(saved.left, saved.top);
                if (isSufficientlyVisible(popup)) {
                    // Déclarée occupée : une fenêtre placée ensuite au centre
                    // saura qu'il faut l'éviter.
                    placesAttribuees.set(popup, { x: saved.left, y: saved.top, w, h });
                    placedRef.current = true;
                    lastPosRef.current = { x: popup.screenX, y: popup.screenY };
                    return;
                }
            }

            // 2. Sinon, centrage sur la zone utile de l'écran — jamais l'angle,
            //    sauf fenêtre plus grande que l'écran, où il n'existe pas
            //    d'autre place. Puis cascade si une autre fenêtre détachée
            //    occupe déjà cette place.
            const b = screenBounds(popup);
            if (!b) return;
            const centre = {
                x: Math.max(b.left, Math.round(b.left + (b.width - w) / 2)),
                y: Math.max(b.top, Math.round(b.top + (b.height - h) / 2))
            };
            const place = placerSansEscamotage({ ...centre, w, h }, placesOccupees(popup), b);
            popup.moveTo(place.x, place.y);
            placesAttribuees.set(popup, { ...place, w, h });
            placedRef.current = true;
            lastPosRef.current = { x: popup.screenX, y: popup.screenY };
        } catch { /* déplacement refusé par le navigateur : on garde la place */ }
    }, []);

    // Open/close popup based on isOpen
    useEffect(() => {
        let annule = false;
        if (isOpen) {
            // Ouverture différée d'une micro-tâche. L'effet s'exécute parfois
            // au milieu d'un rendu synchrone de React (chargement d'un projet
            // qui rouvre ses fenêtres détachées). Firefox et Safari traitent
            // alors, pendant window.open, des tâches en attente, dont celle du
            // planificateur de React : « Should not already be working »
            // (erreur React n° 327). Une micro-tâche passe après la fin du
            // rendu, mais reste dans le même geste de l'utilisateur : le
            // bloqueur de fenêtres ne voit pas de différence.
            const ouvrir = () => {
                // Center the popup on screen
                const left = window.screenX + Math.round((window.outerWidth - width) / 2);
                const top = window.screenY + Math.round((window.outerHeight - height) / 2);

                const popup = window.open(
                    '',
                    nomFenetre(title),
                    caracteristiquesFenetre(width, height, left, top)
                );

                if (!popup) {
                    setPopupOpen(false);
                    setRefusee(true);
                    if (!popupBlockedNotified) {
                        popupBlockedNotified = true;
                        toast.error(t('Fenêtre détachée bloquée par le navigateur. Cliquez sur l\'icône popup bloqué dans la barre d\'adresse et choisissez « Toujours autoriser » pour ce site, puis rouvrez la fenêtre (voir le menu Aide).'));
                    }
                    // On NE referme PAS le détachement. Le faire remettait son
                    // drapeau à faux, et le projet enregistré dans la foulée
                    // retenait une mise en page amputée — silencieusement, alors
                    // que l'utilisateur n'avait rien décoché. Le refus vient du
                    // navigateur, pas de lui : son intention est conservée.
                    // Pas de risque de boucle, cet effet ne dépend que de `isOpen`,
                    // qui ne change pas ici.
                    return;
                }

                popupRef.current = popup;
                setPopupOpen(true);
                setRefusee(false);
                openPopups.add(popup);
                installMainListener();
                // Suivi de l'édition de champ dans cette popup (suspension des re-rendus).
                installEditingListeners(popup.document);

                // Fenêtre nommée potentiellement réutilisée : on repart d'un head
                // vide, sinon les feuilles de style s'y recopient à chaque passage.
                popup.document.head.replaceChildren();

                // Sur un téléphone, la fenêtre devient un onglet : sans cette
                // balise, il s'affiche en largeur d'ordinateur, minuscule.
                const viewport = popup.document.createElement('meta');
                viewport.name = 'viewport';
                viewport.content = 'width=device-width, initial-scale=1';
                popup.document.head.appendChild(viewport);

                // Set title
                popup.document.title = title;

                // Copie des feuilles de style de la fenêtre parente.
                //
                // Un <link> cloné se RECHARGE en asynchrone dans la fenêtre fille :
                // le contenu React y est monté, mesuré et la fenêtre dimensionnée
                // avant que la moindre règle s'applique. En développement le défaut
                // ne se voit pas — Vite injecte le CSS en <style>, dont le clone
                // porte déjà le texte. Dans le build de production, où le CSS est un
                // fichier lié, la fenêtre s'ouvrait par moments sans style : image à
                // sa taille native, flèches retombées dans le flux sous l'image (leur
                // positionnement tient à la seule règle .floating-arrow-marker), et
                // taille de fenêtre calculée sur cette mise en page fantôme.
                //
                // On insère donc le TEXTE des règles, qui s'applique dès l'insertion.
                // Le <link> est conservé derrière : il ne change plus rien à la mise
                // en page, mais garde une base d'URL correcte pour les ressources
                // que le CSS référencerait.
                const parentStyles = document.querySelectorAll('style, link[rel="stylesheet"]');
                parentStyles.forEach(node => {
                    if (node.tagName === 'LINK') {
                        const texte = cssTextOf(node as HTMLLinkElement);
                        if (texte) {
                            const inline = popup.document.createElement('style');
                            inline.textContent = texte;
                            popup.document.head.appendChild(inline);
                        }
                    }
                    const clone = node.cloneNode(true);
                    // Filet pour la feuille restée illisible : elle n'arrive qu'après
                    // coup, et la fenêtre garde alors le gabarit mesuré sans style.
                    if (node.tagName === 'LINK') {
                        clone.addEventListener('load', () => setTimeout(applySize, 0));
                    }
                    popup.document.head.appendChild(clone);
                });

                // Sync theme class on popup body
                ['light-mode', 'high-contrast-mode', 'amber-mode', 'daltonian-mode', 'sepia-mode', 'blue-night-mode'].forEach(cls => {
                    if (document.body.classList.contains(cls)) {
                        popup.document.body.classList.add(cls);
                    }
                });

                // Add base styles for popup body (all themes)
                const popupStyle = popup.document.createElement('style');
                popupStyle.textContent = `
                    body {
                        margin: 0;
                        padding: 0;
                        background: #1e1e1e;
                        overflow: auto;
                    }
                    body.light-mode {
                        background: #f5f5f5;
                    }
                    body.high-contrast-mode {
                        background: #0a0e2a;
                    }
                    body.amber-mode {
                        background: #1a1a1a;
                    }
                    body.daltonian-mode {
                        background: #0d1b2a;
                    }
                    body.sepia-mode {
                        background: #f4ecd8;
                    }
                    body.blue-night-mode {
                        background: #002b36;
                    }
                    /* Bandeau d'identification. Deux fenêtres détachées sombres
                       qui se chevauchent sur un bureau sombre n'ont pas de
                       frontière lisible : la barre de titre du navigateur est du
                       chrome système, qu'une page ne peut pas styler. Ce bandeau
                       est la première ligne que nous maîtrisons. Son gris est
                       celui des barres de défilement du navigateur : l'œil le lit
                       comme un cadre de fenêtre, pas comme du contenu. */
                    #popup-bandeau {
                        height: ${BANDEAU_HAUTEUR}px;
                        box-sizing: border-box;
                        flex: 0 0 auto;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 12px;
                        padding: 0 10px;
                        background: linear-gradient(#6b6b6b, #5a5a5a);
                        border-bottom: 1px solid #3a3a3a;
                        color: #fff;
                        font: bold 12px system-ui, sans-serif;
                        letter-spacing: .2px;
                        user-select: none;
                        overflow: hidden;
                        white-space: nowrap;
                    }
                    #popup-bandeau .bandeau-contexte {
                        font-weight: 500;
                        color: #efefef;
                        opacity: .85;
                        overflow: hidden;
                        text-overflow: ellipsis;
                    }
                    #popup-bandeau .bandeau-nom {
                        overflow: hidden;
                        text-overflow: ellipsis;
                    }
                    /* Les thèmes clairs reçoivent un gris qui reste un cadre sans
                       trouer la page. */
                    body.light-mode #popup-bandeau,
                    body.sepia-mode #popup-bandeau {
                        background: linear-gradient(#9a9a9a, #868686);
                        border-bottom-color: #6f6f6f;
                    }
                    /* Le cadre fait le tour de la fenêtre, bandeau compris, dans le
                       gris du bandeau. Ses quatre côtés n'ont pas la même teinte :
                       clair en haut et à gauche, sombre en bas et à droite, comme
                       une fenêtre éclairée d'en haut — c'est ce biseau qui donne le
                       relief, une ombre portée n'ayant pas de place dans une fenêtre
                       plein écran. Un trait sombre de un pixel, à l'intérieur, sépare
                       le cadre du contenu. */
                    body {
                        box-sizing: border-box;
                        border: ${CADRE_EPAISSEUR}px solid;
                        border-color: #8a8a8a #5a5a5a #3f3f3f #7a7a7a;
                        box-shadow: inset 0 0 0 1px #2b2b2b;
                    }
                    body.light-mode, body.sepia-mode {
                        border-color: #a3a3a3 #7d7d7d #5c5c5c #949494;
                        box-shadow: inset 0 0 0 1px #575757;
                    }
                    #popup-root {
                        height: calc(100vh - ${bannerHeight}px - ${2 * CADRE_EPAISSEUR}px);
                        display: flex;
                        flex-direction: column;
                    }
                `;
                popup.document.head.appendChild(popupStyle);

                // Create root container. La fenêtre nommée peut être RÉUTILISÉE par
                // window.open (rejeu d'effet en StrictMode, réouverture) : on repart
                // d'un body vide, sinon les racines s'empilent.
                popup.document.body.replaceChildren();
                if (showTitleBanner) {
                    const bandeau = popup.document.createElement('div');
                    bandeau.id = 'popup-bandeau';
                    bandeau.innerHTML = '<span class="bandeau-nom"></span><span class="bandeau-contexte"></span>';
                    popup.document.body.appendChild(bandeau);
                    ecrireBandeau(popup, title);
                }
                const container = popup.document.createElement('div');
                container.id = 'popup-root';
                popup.document.body.appendChild(container);

                // Create React root
                rootRef.current = createRoot(container);
                // Contenu demandé avant l'ouverture effective de la fenêtre.
                if (pendingContentRef.current !== null) {
                    rootRef.current.render(pendingContentRef.current);
                    pendingContentRef.current = null;
                }

                // Dimensionnement une fois la fenêtre réellement créée, puis une
                // seconde passe quand le contenu est rendu. La fonction visant une
                // taille absolue, la répétition est sans effet de bord.
                setTimeout(applySize, 0);
                setTimeout(applySize, 150);
                // En dernier : la position se calcule sur la taille définitive.
                // Deux passages, et non un : juste après l'ouverture, outerWidth vaut
                // encore 0 sur certaines fenêtres — celles sans phase de
                // redimensionnement, comme la matrice — et le centrage renonçait
                // silencieusement, laissant la fenêtre dans l'angle. Le second
                // passage rattrape, et opère sur la taille définitive.
                placedRef.current = false;
                lastPosRef.current = { x: null, y: null };
                setTimeout(placeWindow, 60);
                setTimeout(placeWindow, 300);

                // When this popup gains focus, bring all other popups to front too
                popup.addEventListener('focus', () => {
                    // La remontée focalise elle-même les fenêtres : sans cette
                    // garde, chaque focalisation en relançait une autre et les
                    // fenêtres se volaient le focus en boucle. Les frappes se
                    // perdaient alors, et le curseur repartait en fin de texte.
                    if (isBringingToFront || isFilePickerActive() || mainModalActive) return;
                    // Un champ de cette fenêtre est en cours d'édition : on ne
                    // touche pas au focus, on est en train d'y taper.
                    if (isFieldEl(popup.document.activeElement)) return;
                    setTimeout(() => bringAllPopupsToFront(popup), 150);
                });

                // Detect popup close
                intervalRef.current = setInterval(() => {
                    // La position se relève tant que la fenêtre vit : une fois
                    // popup.closed passé à true, screenX/screenY ne valent plus rien.
                    if (!popup.closed && placedRef.current && geometryKeyRef.current) {
                        try {
                            const x = popup.screenX;
                            const y = popup.screenY;
                            if (Number.isFinite(x) && Number.isFinite(y) &&
                                (x !== lastPosRef.current.x || y !== lastPosRef.current.y)) {
                                lastPosRef.current = { x, y };
                                writePopupPosition(geometryKeyRef.current, x, y);
                            }
                        } catch { /* fenêtre en cours de fermeture */ }
                    }
                    if (popup.closed) {
                        if (intervalRef.current !== null) clearInterval(intervalRef.current);
                        intervalRef.current = null;
                        rootRef.current = null;
                        popupRef.current = null;
                        pendingContentRef.current = null;
                        openPopups.delete(popup);
                        placesAttribuees.delete(popup);
                        setPopupOpen(false);
                        onClose();
                    }
                }, 300);
            };
            queueMicrotask(() => { if (!annule) ouvrir(); });

        } else {
            // Close popup if open
            if (popupRef.current) {
                openPopups.delete(popupRef.current);
                if (!popupRef.current.closed) {
                    popupRef.current.close();
                }
            }
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
            if (rootRef.current) {
                rootRef.current = null;
            }
            popupRef.current = null;
            setPopupOpen(false);
        }

        return () => {
            annule = true;
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, [isOpen, openAttempt]);

    // Un détachement demandé au chargement peut être refusé par le bloqueur
    // de popups. L'intention reste mémorisée (`isOpen` demeure vrai), mais un
    // nouveau clic utilisateur doit pouvoir retenter réellement window.open().
    const retryOpen = useCallback(() => {
        const popup = popupRef.current;
        if (popup && !popup.closed) {
            try { popup.focus(); } catch { /* fenêtre en cours de fermeture */ }
            setPopupOpen(true);
            return;
        }
        setOpenAttempt(attempt => attempt + 1);
    }, []);

    // Render content to popup.
    // Pendant l'édition d'un champ (fenêtre principale ou popup), on NE touche
    // PAS au DOM de la popup : on mémorise le dernier contenu, appliqué à la
    // fin de l'édition via flushPending (enregistré dans popupFlushers). Le
    // champ actif et son curseur ne sont ainsi jamais perturbés.
    const renderToPopup = useCallback((content: ReactNode) => {
        const popup = popupRef.current;
        if (!rootRef.current || !popup || popup.closed) {
            // Fenêtre pas encore ouverte (ouverture différée d'une
            // micro-tâche) : le contenu l'attend et s'affiche à l'ouverture.
            pendingContentRef.current = content;
            return;
        }
        // Le contenu est TOUJOURS rendu, même pendant l'édition : différer le
        // rendu laissait la valeur contrôlée du champ en retard sur la frappe,
        // et React rétablissait aussitôt l'ancienne valeur — la saisie était
        // perdue. React ne touche pas au curseur quand la valeur rendue est
        // celle du DOM.
        pendingContentRef.current = null;
        // Rendu synchrone : un rendu différé pouvait appliquer la valeur
        // précédente après la frappe et renvoyer le curseur en fin de texte.
        flushSync(() => rootRef.current?.render(content));
    }, []);

    // Recale la fenêtre quand la taille utile change alors qu'elle est ouverte :
    // zoom, rognage, mais surtout arrivée tardive des dimensions natives de
    // l'image (chargées en asynchrone, après l'ouverture au clic).
    useEffect(() => {
        if (!isOpen || !contentSize) return;
        const t = setTimeout(applySize, 120);
        const t2 = setTimeout(applySize, 260);
        return () => { clearTimeout(t); clearTimeout(t2); };
    }, [isOpen, contentSize?.width, contentSize?.height, applySize]);

    // Update document title when the title prop changes while the popup is open
    // (le titre est posé une fois à l'ouverture ; cet effet le rafraîchit pour
    // refléter par ex. le nom du carrefour ou le PF actif).
    useEffect(() => {
        if (!isOpen) return;
        if (!popupRef.current || popupRef.current.closed) return;
        popupRef.current.document.title = title;
        ecrireBandeau(popupRef.current, title);
    }, [title, isOpen]);

    // Sync theme changes to popup via MutationObserver (instead of every render)
    useEffect(() => {
        if (!popupRef.current || popupRef.current.closed) return;
        const popup = popupRef.current;
        const themeClasses = ['light-mode', 'high-contrast-mode', 'amber-mode', 'daltonian-mode', 'sepia-mode', 'blue-night-mode'];

        const syncTheme = () => {
            if (popup.closed) return;
            themeClasses.forEach(cls => {
                popup.document.body.classList.toggle(cls, document.body.classList.contains(cls));
            });
        };

        // Sync immediately
        syncTheme();

        // Observe changes on main body class
        const observer = new MutationObserver(syncTheme);
        observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

        return () => observer.disconnect();
    }, [isOpen]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (popupRef.current) {
                openPopups.delete(popupRef.current);
                if (!popupRef.current.closed) {
                    popupRef.current.close();
                }
            }
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }
        };
    }, []);

    return { renderToPopup, popupWindow: popupRef, popupOpen, retryOpen, bloquee: refusee && isOpen };
};

export default usePopupWindow;
