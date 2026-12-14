/**
 * Signaux lumineux de circulation de l'ISR, livre 1, 6e partie (art. 109-3),
 * proposés dans la colonne « Signal » du formulaire des groupes, avec le
 * panneau A13b lumineux qu'elle prévoit devant un passage piéton (art. 110-2).
 * Désignations reprises du texte consolidé du 4/09/2025.
 */
import { t } from '../i18n';

export interface SignalIsr {
    code: string;
    libelle: string;
}

export interface FamilleSignauxIsr {
    famille: string;
    signaux: SignalIsr[];
}

export const FAMILLES_SIGNAUX_ISR: FamilleSignauxIsr[] = [
    {
        famille: t('R11 · Tricolores circulaires'),
        signaux: [
            { code: 'R11v', libelle: t('Signal tricolore circulaire, vert sur le feu du bas') },
            { code: 'R11j', libelle: t('Signal tricolore circulaire, jaune clignotant sur le feu du bas') }
        ]
    },
    {
        famille: t('R12 · Piétons'),
        signaux: [
            { code: 'R12', libelle: t('Signal piéton') },
            { code: 'R12m', libelle: t('Signal mixte piéton-cycle') },
            { code: 'R12pps', libelle: t('Signal piéton pour passage spécifique') }
        ]
    },
    {
        famille: t('R13 · Tricolores modaux'),
        signaux: [
            { code: 'R13b', libelle: t('Signal tricolore modal, mention BUS') },
            { code: 'R13bj', libelle: t('Signal tricolore modal, mention BUS, jaune clignotant') },
            { code: 'R13c', libelle: t('Signal tricolore modal, forme de cycle') },
            { code: 'R13cj', libelle: t('Signal tricolore modal, forme de cycle, jaune clignotant') }
        ]
    },
    {
        famille: t('R14 · Tricolores directionnels'),
        signaux: [
            { code: 'R14d', libelle: t('Signal tricolore directionnel, direct') },
            { code: 'R14tg', libelle: t('Signal tricolore directionnel, tourne-à-gauche') },
            { code: 'R14td', libelle: t('Signal tricolore directionnel, tourne-à-droite') },
            { code: 'R14dtg', libelle: t('Signal tricolore directionnel, direct et tourne-à-gauche') },
            { code: 'R14dtd', libelle: t('Signal tricolore directionnel, direct et tourne-à-droite') }
        ]
    },
    {
        famille: t('R15 · Anticipation modale'),
        signaux: [
            { code: 'R15b', libelle: t("Signal d'anticipation modal, mention BUS") },
            { code: 'R15c', libelle: t("Signal d'anticipation modal, forme de cycle") }
        ]
    },
    {
        famille: t('R16 · Anticipation directionnelle'),
        signaux: [
            { code: 'R16d', libelle: t("Signal d'anticipation directionnel, direct") },
            { code: 'R16tg', libelle: t("Signal d'anticipation directionnel, tourne-à-gauche") },
            { code: 'R16td', libelle: t("Signal d'anticipation directionnel, tourne-à-droite") },
            { code: 'R16dtg', libelle: t("Signal d'anticipation directionnel, direct et tourne-à-gauche") },
            { code: 'R16dtd', libelle: t("Signal d'anticipation directionnel, direct et tourne-à-droite") }
        ]
    },
    {
        famille: t('R17 · R18 · Transports en commun'),
        signaux: [
            { code: 'R17', libelle: t('Signal pour véhicules des services réguliers de transport en commun') },
            { code: 'R18tg', libelle: t('Signal directionnel transport en commun, tourne-à-gauche') },
            { code: 'R18td', libelle: t('Signal directionnel transport en commun, tourne-à-droite') }
        ]
    },
    {
        famille: t('R19 · Cycles'),
        signaux: [
            { code: 'R19', libelle: t("Signal d'autorisation conditionnelle de franchissement pour cycles") }
        ]
    },
    {
        famille: t("R22 · R23 · Contrôle d'accès"),
        signaux: [
            { code: 'R22v', libelle: t('Signal tricolore de contrôle de flot, vert sur le feu du bas') },
            { code: 'R22j', libelle: t('Signal tricolore de contrôle de flot, jaune clignotant sur le feu du bas') },
            { code: 'R23v', libelle: t('Signal bicolore de contrôle individuel, vert et rouge') },
            { code: 'R23j', libelle: t('Signal bicolore de contrôle individuel, jaune clignotant et rouge') }
        ]
    },
    {
        famille: t("R24 · R25 · Signaux d'arrêt"),
        signaux: [
            { code: 'R24', libelle: t("Signal d'arrêt, rouge clignotant") },
            { code: 'R25', libelle: t("Signal d'arrêt pour piétons") }
        ]
    },
    {
        famille: t('A13b · Passage pour piétons'),
        signaux: [
            { code: 'A13b', libelle: t('Panneau A13b lumineux, passage pour piétons, clignotant pendant le vert et le dégagement piétons (art. 110-2)') }
        ]
    }
];

/** Le type du groupe ramené aux valeurs du formulaire (anciens VL, TC, Piéton, Cycliste). */
const TYPE_FORMULAIRE: Record<string, string> = { VL: 'V', TC: 'B', Piéton: 'P', Cycliste: 'CY' };
export const typeFormulaire = (type: string | undefined): string => TYPE_FORMULAIRE[type ?? ''] ?? type ?? '';

/** Signaux proposés pour chaque type ; sans type, toute la liste. */
const SIGNAUX_PAR_TYPE: Record<string, string[]> = {
    V: ['R11v', 'R11j', 'R14d', 'R14tg', 'R14td', 'R14dtg', 'R14dtd', 'R16d', 'R16tg', 'R16td', 'R16dtg', 'R16dtd', 'R22v', 'R22j'],
    // Couloir bus : R11v par défaut (voie non exclusive : tricolore obligatoire), sinon R13b ou R17/R18.
    B: ['R11v', 'R13b', 'R13bj', 'R15b', 'R17', 'R18tg', 'R18td'],
    CY: ['R12m', 'R13c', 'R19'],
    P: ['R12', 'R12m', 'R12pps'],
    FL: ['A13b'],
    PP: ['A13b']
};

/** Familles de la liste, réduites aux signaux admis pour ce type de groupe. */
export const famillesPourType = (type: string | undefined): FamilleSignauxIsr[] => {
    const admis = SIGNAUX_PAR_TYPE[typeFormulaire(type)];
    if (!admis) return FAMILLES_SIGNAUX_ISR;
    return FAMILLES_SIGNAUX_ISR
        .map(f => ({ ...f, signaux: f.signaux.filter(s => admis.includes(s.code)) }))
        .filter(f => f.signaux.length > 0);
};

/** Le signal figure-t-il dans la liste proposée pour ce type ? */
export const signalAdmis = (type: string | undefined, code: string | undefined): boolean =>
    !!code && famillesPourType(type).some(f => f.signaux.some(s => s.code === code));

const LIBELLES = new Map(FAMILLES_SIGNAUX_ISR.flatMap(f => f.signaux.map(s => [s.code, s.libelle] as const)));

/** Désignation ISR d'un signal, ou undefined s'il n'est pas dans la liste. */
export const libelleSignalIsr = (code: string | undefined): string | undefined =>
    code ? LIBELLES.get(code) : undefined;
