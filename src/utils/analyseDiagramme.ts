/**
 * Analyse du diagramme : les règles et recommandations que le plan de feu
 * actif n'applique pas.
 *
 * Sources : ISR, livre 1, 6e partie (règlement) ; Certu, « Guide de conception
 * des carrefours à feux », 2010 (recommandations) ; règles de conception
 * retenues pour TraCflux. Seules les règles vérifiables sur les données du
 * projet sont contrôlées : l'analyse signale, le concepteur décide.
 *
 * Trois familles de constats, dans cet ordre d'affichage :
 * - « obligation » (rouge) : règle non respectée, à corriger en priorité ;
 * - « recommandation » (orange) : recommandation non appliquée ou point
 *   d'attention, marqué par `pointAttention` ;
 * - « information » (bleu) : suggestion.
 *
 * Chaque constat porte un message d'en-tête et, quand plusieurs groupes sont
 * concernés, une ligne de détail par groupe (`details`).
 */
import type { ActionMicro, FlecheCarrefour, Groupe, Matrice } from '../types/projet';
import { computeConflicts } from './conflictUtils';
import { lignesDiagnostic } from './diagnosticCarrefour';
import { signalAdmis, typeFormulaire } from './signauxIsr';
import { parseTrafficVol } from './trafficHelpers';
import { SEUILS_ANALYSE_DEFAUT, completerSeuils, type SeuilsAnalyse } from './seuilsAnalyse';
import { t } from '../i18n';

/** Règle non respectée (rouge), recommandation (orange) ou suggestion (bleu). */
export type NiveauConstat = 'obligation' | 'recommandation' | 'information';

/** Ordre d'affichage : les règles à corriger d'abord. */
export const ORDRE_NIVEAUX: NiveauConstat[] = ['obligation', 'recommandation', 'information'];

/**
 * Ordre secondaire : la capacité et les piétons forment un groupe, le
 * dégagement piéton passant en premier ; les constats liés à l'image du
 * carrefour ferment les suggestions.
 */
const RANG_CONSTAT: Record<string, number> = {
    capacite: 10,
    'refuge-12m': 11,
    'attente-pieton-maxi': 12,
    'retard-pieton': 13,
    'fleche-orpheline': 80,
    'sans-fleche': 81
};
const rangConstat = (c: Constat) => RANG_CONSTAT[c.id] ?? 50;

export interface Constat {
    /** Identifiant stable du contrôle (sert de clé d'affichage). */
    id: string;
    niveau: NiveauConstat;
    theme: string;
    /** Groupes concernés, dans l'ordre du formulaire. */
    groupes: number[];
    /** En-tête du constat, terminé par deux-points quand des détails suivent. */
    message: string;
    /** Une ligne par groupe ou par paire, affichée sous l'en-tête. */
    details?: string[];
    suggestion: string;
    source: string;
    /** Marque orange : « Point d'attention » plutôt que recommandation. */
    pointAttention?: boolean;
}

export interface ResultatAnalyse {
    constats: Constat[];
    /** Nombre de contrôles passés, pour situer les constats. */
    controles: number;
    /** Groupes ignorés faute de renseignement (type ou vert absent). */
    groupesIgnores: number;
}

interface EntreesAnalyse {
    groups: Groupe[];
    cycleLength: number;
    conflictMatrix: Matrice;
    intersectionArrows?: FlecheCarrefour[];
    getTrafficData?: (groupId: number) => { trafficVol?: number | string };
    actionData?: ActionMicro[];
    /** Seuils réglés par l'utilisateur ; complétés par les valeurs par défaut. */
    seuils?: Partial<SeuilsAnalyse>;
}

export { SEUILS_ANALYSE_DEFAUT };

const ISR_DUREES = t('ISR, 6e partie, art. 110 C1');
const CERTU = 'Certu, Guide de conception des carrefours à feux, 2010';
const CEREMA_TAG = t('Règle de conception Cerema');
const REGLE_TRACFLUX = t('Règle de conception TraCflux');
/** Un TàG ne devrait pas rester en conflit avec plus d'une voie opposée. */
const MAX_VOIES_OPPOSEES = 1;
/** Flèches voisines : distance en % de l'image et écart d'orientation en degrés. */
const FLECHES_PROCHES = 8;
const FLECHES_MEME_AXE = 15;

const nomGroupe = (g: Groupe) => `GF${g.id}${g.name ? ` ${g.name}` : ''}`;
const estPieton = (g: Groupe) => typeFormulaire(g.type) === 'P';
const estCycliste = (g: Groupe) => typeFormulaire(g.type) === 'CY';
const estVehicule = (g: Groupe) => ['V', 'B', 'CY'].includes(typeFormulaire(g.type));
/**
 * Priorité piétons (PP), flèche lumineuse (FL) et groupe porteur d'un signal
 * d'aide à la conduite (SAC) : état particulier d'un groupe, sans vert mini ni
 * jaune ; aucune suggestion sur leurs valeurs.
 */
const estEtatParticulier = (g: Groupe, actionData: ActionMicro[]) =>
    ['PP', 'FL'].includes(typeFormulaire(g.type))
    || actionData.some(a => a.action === 'Signal aide conduite' && Number(a.gf) === g.id);
const estSignalTC = (g: Groupe) => g.signal === 'R17' || g.signal?.startsWith('R18');
/** « TàG » ramené à « tag », accents et casse retirés. */
const normaliserCourant = (courant?: string) => (courant ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Tourne-à-gauche seul : un courant mixte « TD_TàG » ne donne pas le trafic du TàG. */
const estTag = (g: Groupe) => normaliserCourant(g.courant).trim() === 'tag';
const estToutDroit = (g: Groupe) => normaliserCourant(g.courant).includes('td');
/** Un feu de type R14 protège le mouvement ; un R11 le sert en phase commune. */
const estProtege = (g: Groupe) => !!g.signal?.startsWith('R14');
const caseRenseignee = (v: unknown) => v !== '' && v !== null && v !== undefined && !Number.isNaN(Number(v));
const valeurCellule = (v: unknown) => caseRenseignee(v) ? Number(v) : null;
/** Nombre de voies d'un courant, d'après son coefficient de voie (0,9 → 1 ; 1,8 → 2). */
const voiesDe = (g: Groupe) => Math.max(1, Math.round(g.laneCoef || 1));

/** Un groupe n'a de valeurs que si son type et son vert sont renseignés. */
const estRenseigne = (g: Groupe) => !!g.type && (g.durations?.green ?? 0) > 0;

export const analyserDiagramme = ({
    groups,
    cycleLength,
    conflictMatrix,
    intersectionArrows = [],
    getTrafficData,
    actionData = [],
    seuils
}: EntreesAnalyse): ResultatAnalyse => {
    const constats: Constat[] = [];
    let controles = 0;
    const ajouter = (c: Constat) => constats.push(c);
    const S = completerSeuils(seuils);
    const analyses = groups.filter(g => estRenseigne(g) && !estEtatParticulier(g, actionData));
    const avecVert = analyses.filter(g => (g.durations?.green ?? 0) > 0);
    const groupesIgnores = groups.filter(g => !estRenseigne(g) || estEtatParticulier(g, actionData)).length;

    // ---------------------------------------------------------------- durées
    controles++;
    const sousMini = avecVert.filter(g => g.durations.green < S.vertMiniReglementaire);
    if (sousMini.length) ajouter({
        id: 'vert-mini', niveau: 'obligation', theme: t('Durées'), groupes: sousMini.map(g => g.id),
        message: t('Vert inférieur à {s} s :', { s: S.vertMiniReglementaire }),
        details: sousMini.map(g => `${nomGroupe(g)} (${g.durations.green} s)`),
        suggestion: t('Porter chaque vert à {s} s au moins.', { s: S.vertMiniReglementaire }),
        source: ISR_DUREES
    });

    controles++;
    // Les piétons ont leur propre seuil (vertPietonSouhaite), plus bas par
    // défaut : on évite ainsi de leur appliquer la bande de confort véhicules.
    const sousCapacite = avecVert.filter(g => !estPieton(g)
        && g.durations.green >= S.vertMiniReglementaire && g.durations.green < S.vertCapacite);
    if (sousCapacite.length) ajouter({
        id: 'vert-confort', niveau: 'information', theme: t('Durées'), groupes: sousCapacite.map(g => g.id),
        message: t('Vert compris entre {mini} et {capacite} s :', { mini: S.vertMiniReglementaire, capacite: S.vertCapacite }),
        details: sousCapacite.map(g => `${nomGroupe(g)} (${g.durations.green} s)`),
        suggestion: t('{mini} s est le minimum réglementaire ; {confort} s apporte plus de confort, {capacite} s est plus rationnel en capacité (le minimum réglementaire est peu perçu).', { mini: S.vertMiniReglementaire, confort: S.vertConfort, capacite: S.vertCapacite }),
        source: `${CERTU}, p. 68`
    });

    controles++;
    const vertsPietonsCourts = avecVert.filter(g => estPieton(g)
        && g.durations.green >= S.vertMiniReglementaire && g.durations.green < S.vertPietonSouhaite);
    if (vertsPietonsCourts.length) ajouter({
        id: 'vert-pieton', niveau: 'information', theme: t('Piétons'), groupes: vertsPietonsCourts.map(g => g.id),
        message: t('Vert piéton inférieur à {s} s :', { s: S.vertPietonSouhaite }),
        details: vertsPietonsCourts.map(g => `${nomGroupe(g)} (${g.durations.green} s)`),
        suggestion: t('Allonger le vert piéton jusqu\'à {s} s au moins, si le cycle le permet. À {s} s (minimum réglementaire), seuls les verts réellement insuffisants sont signalés, en rouge.', { s: S.vertPietonSouhaite }),
        source: REGLE_TRACFLUX
    });

    controles++;
    const vertsLongs = avecVert.filter(g => estVehicule(g) && g.durations.green > S.vertLong);
    if (vertsLongs.length) ajouter({
        id: 'vert-long', niveau: 'information', theme: t('Durées'), groupes: vertsLongs.map(g => g.id),
        message: t('Vert de plus de {s} s :', { s: S.vertLong }),
        details: vertsLongs.map(g => `${nomGroupe(g)} (${g.durations.green} s)`),
        suggestion: t('Vérifier que ce vert répond à la demande : au-delà, il n\'écoule plus de trafic supplémentaire et allonge l\'attente des autres usagers, piétons d\'abord. Envisager un cycle plus court ou un adaptatif qui le contracte sans demande.'),
        source: 'Cerema, Durée des cycles et capacité des carrefours à feux, 2016'
    });

    controles++;
    // Le jaune d'un groupe cycle est un temps de dégagement, comme celui des
    // piétons : il n'obéit pas à la règle des 3 ou 5 s.
    const jauneHorsNorme = analyses.filter(g => estVehicule(g) && !estCycliste(g) && !estSignalTC(g)
        && g.durations && ![3, 5].includes(Number(g.durations.orange)));
    if (jauneHorsNorme.length) ajouter({
        id: 'jaune', niveau: 'obligation', theme: t('Durées'), groupes: jauneHorsNorme.map(g => g.id),
        message: t('Jaune fixe différent de 3 s ou 5 s :'),
        details: jauneHorsNorme.map(g => `${nomGroupe(g)} (${g.durations.orange} s)`),
        suggestion: t('Jaune de 3 s en agglomération ; 5 s hors agglomération et pour les feux au jaune clignotant (R11j, R13cj, R13bj).'),
        source: ISR_DUREES
    });

    controles++;
    const disqueHorsNorme = analyses.filter(g => estSignalTC(g) && g.durations
        && (Number(g.durations.orange) < 3 || Number(g.durations.orange) > 8));
    if (disqueHorsNorme.length) ajouter({
        id: 'disque-tc', niveau: 'obligation', theme: t('Durées'), groupes: disqueHorsNorme.map(g => g.id),
        message: t('Disque R17/R18 hors de 3 à 8 s :'),
        details: disqueHorsNorme.map(g => `${nomGroupe(g)} (${g.durations.orange} s)`),
        suggestion: t('Durée du disque entre 3 et 8 s, identique sur tout le réseau.'),
        source: ISR_DUREES
    });

    // ---------------------------------------------------------------- attentes et cycle
    if (cycleLength > 0) {
        controles++;
        const tropLongue = avecVert.filter(g => cycleLength - g.durations.green > (estSignalTC(g) ? S.attenteMaxiTC : S.attenteMaxi));
        if (tropLongue.length) ajouter({
            id: 'attente-120', niveau: 'obligation', theme: t('Attentes'), groupes: tropLongue.map(g => g.id),
            message: t('Attente supérieure à {s} s :', { s: S.attenteMaxi }),
            details: tropLongue.map(g => `${nomGroupe(g)} (${cycleLength - g.durations.green} s)`),
            suggestion: t('L\'attente de tout usager, pour tous les courants, ne dépasse pas {s} s ({tc} s ponctuellement pour les TC aux feux R17/R18). Raccourcir le cycle ou ajouter une ouverture. Vérifier aussi les points de repos et la micro-régulation.', { s: S.attenteMaxi, tc: S.attenteMaxiTC }),
            source: t('ISR, 6e partie, art. 110 C3')
        });

        controles++;
        if (cycleLength < S.cycleMini) ajouter({
            id: 'cycle-mini', niveau: 'recommandation', theme: t('Cycle'), groupes: [],
            message: t('Cycle de {cycle} s, inférieur à {mini} s.', { cycle: cycleLength, mini: S.cycleMini }),
            suggestion: t('Un cycle ne doit pas descendre sous {mini} s pour la sécurité ; au-delà, le plus court possible (50 à 70 s conseillés à deux phases).', { mini: S.cycleMini }),
            source: t('{certu}, p. 34 et 69', { certu: CERTU })
        });

        controles++;
        const attentePieton = avecVert.filter(estPieton).filter(g => cycleLength - g.durations.green > S.attentePietonMaxi);
        if (attentePieton.length) ajouter({
            id: 'attente-pieton-maxi', niveau: 'recommandation', pointAttention: true, theme: t('Piétons'),
            groupes: attentePieton.map(g => g.id),
            message: t('Attente piétonne de plus de {s} s :', { s: S.attentePietonMaxi }),
            details: attentePieton.map(g => `${nomGroupe(g)} (${cycleLength - g.durations.green} s)`),
            suggestion: t('Seuil de tolérance réglé à {s} s : un piéton arrivé au rouge attend au plus C − V. Allonger le vert piéton, raccourcir le cycle ou ouvrir la traversée dans une autre phase.', { s: S.attentePietonMaxi }),
            source: REGLE_TRACFLUX
        });

        controles++;
        const retards = analyses.filter(estPieton).filter(g => (g.durations?.green ?? 0) > 0)
            .map(g => ({ g, r: Math.round((cycleLength - g.durations.green) ** 2 / (2 * cycleLength)) }))
            .filter(x => x.r > S.retardPietonMaxi);
        if (retards.length) ajouter({
            id: 'retard-pieton', niveau: 'recommandation', theme: t('Piétons'), groupes: retards.map(x => x.g.id),
            message: t('Retard moyen des piétons supérieur à {s} s (hors micro-régulation) :', { s: S.retardPietonMaxi }),
            details: retards.map(x => `${nomGroupe(x.g)} (${x.r} s)`),
            suggestion: t('Calcul hors micro-régulation : les contractions de phase (adaptatifs, escamotages) ne sont pas prises en compte et réduisent ce retard en fonctionnement réel. Le guide Certu juge déjà 20 s anormalement long ; le seuil de signalement est réglable. Sinon : allonger le vert piéton, raccourcir le cycle ou ouvrir la traversée dans une autre phase. Retard moyen r = (C − V)² / 2C.'),
            source: `${CERTU}, p. 72`
        });
    }

    // ---------------------------------------------------------------- traversées
    controles++;
    const longues = groups.map((g, i) => ({ g, i })).filter(({ g }) => estRenseigne(g) && estPieton(g)).map(({ g, i }) => {
        const ligne = conflictMatrix[i] ?? [];
        const deg = Math.max(0, ...ligne.filter(caseRenseignee).map(Number));
        return { g, deg };
    }).filter(x => x.deg > S.traverseeSansRefuge);
    if (longues.length) ajouter({
        id: 'refuge-12m', niveau: 'recommandation', theme: t('Piétons'), groupes: longues.map(x => x.g.id),
        message: t('Dégagement piéton de plus de {s} s, soit une traversée d\'environ {s} m ou plus :', { s: S.traverseeSansRefuge }),
        details: longues.map(x => `${nomGroupe(x.g)} (${x.deg} s)`),
        suggestion: t('Au-delà de {s} m, prévoir un îlot refuge (2 m préférable, 1,50 m admissible) et, si besoin, dissocier les deux demi-traversées. Dès 9 m sur une voie à double sens, l\'étudier.', { s: S.traverseeSansRefuge }),
        source: t('{certu}, p. 19 et 53', { certu: CERTU })
    });

    // ---------------------------------------------------------------- matrice
    controles++;
    // Un groupe marqué aiguillage (« a ») ou escamotage (« e ») gère son
    // conflit : la liste des conflits de l'application le grise, l'analyse
    // l'ignore également.
    const conflits = (cycleLength > 0 ? computeConflicts(groups, conflictMatrix, cycleLength, actionData) : [])
        .filter(c => !groups.find(g => g.id === c.from)?.phaseFlag);
    if (conflits.length) {
        const ids = [...new Set(conflits.flatMap(c => [c.from, c.to]))];
        const nomParId = (id: number) => {
            const g = groups.find(x => x.id === id);
            return g ? nomGroupe(g) : `GF${id}`;
        };
        ajouter({
            id: 'conflits', niveau: 'obligation', theme: t('Matrice'), groupes: ids,
            message: conflits.length > 1
                ? t('{n} conflits au plan nominal :', { n: conflits.length })
                : t('{n} conflit au plan nominal :', { n: conflits.length }),
            details: conflits.map(c => c.type === 'intergreen'
                ? t('{de} → {vers} : dégagement insuffisant ({reel} s / {requis} s requis)', { de: nomParId(c.from), vers: nomParId(c.to), reel: (c.actual ?? 0).toFixed(1), requis: c.required })
                : t('{a} et {b} : verts antagonistes simultanés', { a: nomParId(c.from), b: nomParId(c.to) })),
            suggestion: t('Décaler les verts concernés ; les valeurs de la matrice sont des minima qu\'il est interdit de réduire.'),
            source: t('ISR, 6e partie, art. 110 A et C2 ; Certu, 2010, p. 68')
        });
    }

    controles++;
    const asym: string[] = [];
    const asymIds = new Set<number>();
    groups.forEach((a, i) => groups.forEach((b, j) => {
        if (j <= i || !estRenseigne(a) || !estRenseigne(b)) return;
        const ab = caseRenseignee(conflictMatrix[i]?.[j]);
        const ba = caseRenseignee(conflictMatrix[j]?.[i]);
        if (ab !== ba) { asym.push(`GF${a.id}/GF${b.id}`); asymIds.add(a.id); asymIds.add(b.id); }
    }));
    if (asym.length) ajouter({
        // Organe de sécurité : une incompatibilité déclarée d'un seul côté est une
        // règle non respectée, jamais une simple recommandation.
        id: 'matrice-asymetrique', niveau: 'obligation', theme: t('Matrice'), groupes: [...asymIds],
        message: t('Symétrie non respectée :'),
        details: asym,
        suggestion: t('Deux courants antagonistes ont un rouge de dégagement dans chaque sens : compléter la case manquante ou vérifier la compatibilité.'),
        source: t('ISR, 6e partie, art. 110 A')
    });

    controles++;
    const diagonale = groups.filter((g, i) => estRenseigne(g) && caseRenseignee(conflictMatrix[i]?.[i]));
    if (diagonale.length) ajouter({
        id: 'matrice-diagonale', niveau: 'obligation', theme: t('Matrice'), groupes: diagonale.map(g => g.id),
        message: t('Case du groupe avec lui-même renseignée :'),
        details: diagonale.map(nomGroupe),
        suggestion: t('Une case de la diagonale ne protège d\'aucun conflit : la vider.'),
        source: t('ISR, 6e partie, art. 110 A')
    });

    controles++;
    const intervertFaibles: string[] = [];
    const intervertFaiblesIds = new Set<number>();
    groups.forEach((a, i) => groups.forEach((b, j) => {
        if (i === j || !estRenseigne(a) || !estRenseigne(b) || !estVehicule(a) || !estVehicule(b)) return;
        const v = valeurCellule(conflictMatrix[i]?.[j]);
        if (v !== null && v > 0 && v < 3) {
            intervertFaibles.push(`GF${a.id} → GF${b.id} (${v} s)`);
            intervertFaiblesIds.add(a.id); intervertFaiblesIds.add(b.id);
        }
    }));
    if (intervertFaibles.length) ajouter({
        id: 'intervert-faible', niveau: 'recommandation', pointAttention: true, theme: t('Matrice'), groupes: [...intervertFaiblesIds],
        message: t('Temps intervert inférieur à 3 s entre deux courants véhicules :'),
        details: intervertFaibles,
        suggestion: t('Le rouge de dégagement couvre au moins le jaune (3 s) avant l\'ouverture du courant suivant : relever la valeur ou vérifier qu\'il ne s\'agit pas d\'une case mal saisie.'),
        source: ISR_DUREES
    });

    controles++;
    const intervertCycles: string[] = [];
    if (cycleLength > 0) {
        groups.forEach((a, i) => groups.forEach((b, j) => {
            if (!estRenseigne(a) || !estRenseigne(b)) return;
            const v = valeurCellule(conflictMatrix[i]?.[j]);
            if (v !== null && v > cycleLength) intervertCycles.push(`GF${a.id} / GF${b.id} (${v} s)`);
        }));
    }
    if (intervertCycles.length) ajouter({
        id: 'intervert-cycle', niveau: 'obligation', theme: t('Matrice'), groupes: [],
        message: t('Temps intervert supérieur au cycle de {cycle} s :', { cycle: cycleLength }),
        details: intervertCycles,
        suggestion: t('Aucun phasage ne peut respecter un temps intervert plus long que le cycle : corriger la valeur ou allonger le cycle.'),
        source: t('ISR, 6e partie, art. 110 A')
    });

    controles++;
    const matriceRenseignee = groups.some((_, i) => (conflictMatrix[i] ?? []).some(caseRenseignee));
    if (groups.length >= 2 && !matriceRenseignee) ajouter({
        id: 'matrice-vide', niveau: 'recommandation', pointAttention: true, theme: t('Matrice'), groupes: [],
        message: t('Matrice des temps interverts vide : les conflits ne peuvent pas être contrôlés.'),
        suggestion: t('Renseigner le rouge de dégagement de chaque paire de courants antagonistes (onglet Matrice) ; l\'analyse vérifie alors les conflits du plan.'),
        source: t('ISR, 6e partie, art. 110 A')
    });

    // ---------------------------------------------------------------- signaux
    controles++;
    const signalIncoherent = analyses.filter(g => g.signal && g.type && !signalAdmis(g.type, g.signal));
    if (signalIncoherent.length) ajouter({
        id: 'signal-type', niveau: 'obligation', theme: t('Signaux'), groupes: signalIncoherent.map(g => g.id),
        message: t('Signal sans rapport avec le type du groupe :'),
        details: signalIncoherent.map(g => `${nomGroupe(g)} (${g.signal})`),
        suggestion: t('Véhicules : signaux tricolores (R11, R14…) ; piétons : R12 ; transports en commun : R11v par défaut, R13b ou R17/R18.'),
        source: t('ISR, 6e partie, art. 110 B4')
    });

    controles++;
    const sansSignal = analyses.filter(g => !g.signal);
    if (sansSignal.length) ajouter({
        id: 'signal-absent', niveau: 'information', theme: t('Signaux'), groupes: sansSignal.map(g => g.id),
        message: t('Groupe sans signal ISR :'),
        details: sansSignal.map(nomGroupe),
        suggestion: t('Renseigner le signal de chaque groupe : il figure au dossier imprimé et sert de base aux contrôles de cohérence.'),
        source: t('ISR, 6e partie, art. 110 B4')
    });

    controles++;
    const parCourant = new Map<string, Groupe[]>();
    analyses.forEach(g => {
        const courant = g.courant?.trim();
        if (!courant) return;
        parCourant.set(courant, [...(parCourant.get(courant) ?? []), g]);
    });

    // R11 et R14 côte à côte : seule l'image du carrefour permet de se
    // prononcer. Deux flèches proches et de même orientation désignent la même
    // voie d'entrée ; c'est là qu'un R11 ne peut coexister avec un R14.
    controles++;
    const ecartOrientation = (a?: number, b?: number) => {
        const d = Math.abs(((a ?? 0) - (b ?? 0)) % 360);
        return d > 180 ? 360 - d : d;
    };
    const pairesFleches: string[] = [];
    const idsFleches = new Set<number>();
    intersectionArrows.forEach((fa, i) => intersectionArrows.forEach((fb, j) => {
        if (j <= i) return;
        const ga = groups.find(g => g.id === fa.groupId);
        const gb = groups.find(g => g.id === fb.groupId);
        if (!ga || !gb || !estRenseigne(ga) || !estRenseigne(gb)) return;
        const a11 = !!ga.signal?.startsWith('R11');
        const a14 = !!ga.signal?.startsWith('R14');
        const b11 = !!gb.signal?.startsWith('R11');
        const b14 = !!gb.signal?.startsWith('R14');
        if (!((a11 && b14) || (a14 && b11))) return;
        const distance = Math.hypot(fa.x - fb.x, fa.y - fb.y);
        const ecart = ecartOrientation(fa.rotation, fb.rotation);
        if (distance > FLECHES_PROCHES || ecart > FLECHES_MEME_AXE) return;
        pairesFleches.push(t('{a} ({signalA}) et {b} ({signalB}) — flèches à {distance} % l\'une de l\'autre, {ecart}° d\'écart', {
            a: nomGroupe(ga), signalA: ga.signal, b: nomGroupe(gb), signalB: gb.signal,
            distance: distance.toFixed(1), ecart: Math.round(ecart)
        }));
        idsFleches.add(ga.id); idsFleches.add(gb.id);
    }));
    if (pairesFleches.length) ajouter({
        // Non-conformité : un R11 ne peut coexister avec un R14 sur la même
        // voie d'entrée, et l'image le montre.
        id: 'r11-r14-image', niveau: 'obligation', theme: t('Signaux'), groupes: [...idsFleches],
        message: t('R11 et R14 sur des flèches voisines : le carrefour est non conforme.'),
        details: pairesFleches,
        suggestion: t('Ces flèches désignent la même voie d\'entrée, où un R11 ne peut coexister avec un R14. Passez à un R11 unique ou à des R14 pour toutes les voies (flèches au sol obligatoires) ; sinon, corrigez l\'image.'),
        source: t('ISR, 6e partie, art. 110-1 §2 et 110-4 §1')
    });

    controles++;
    const r14Trop: string[] = [];
    const r14TropIds = new Set<number>();
    parCourant.forEach((liste, courant) => {
        const r14 = liste.filter(g => g.signal?.startsWith('R14'));
        if (r14.length > 3) {
            r14Trop.push(t('{courant} : {n} R14', { courant, n: r14.length }));
            r14.forEach(g => r14TropIds.add(g.id));
        }
    });
    if (r14Trop.length) ajouter({
        id: 'r14-trop', niveau: 'recommandation', pointAttention: true, theme: t('Signaux'), groupes: [...r14TropIds],
        message: t('Plus de trois feux en flèche (R14) sur un même courant :'),
        details: r14Trop,
        suggestion: t('À vérifier : un couloir ne porte que deux ou trois groupes en R14, pas davantage. Si ces groupes partagent la même voie d\'entrée, regroupez les mouvements ou revoyez le découpage des courants.'),
        source: t('ISR, 6e partie, art. 110-4 §2')
    });

    // ---------------------------------------------------------------- tourne-à-gauche
    // Règle de conception Cerema : éviter les phases spéciales ; le trafic du
    // TàG, le nombre de voies opposées et le signal décident du stockage, du
    // décalage à la fermeture ou de la protection.
    if (getTrafficData) {
        const trafic = getTrafficData;
        const tags = groups.map((g, i) => ({ g, i }))
            .filter(({ g }) => estRenseigne(g) && estVehicule(g) && estTag(g))
            .map(({ g, i }) => {
                const vol = parseTrafficVol(trafic(g.id).trafficVol);
                let opposition = 0;
                let oppositionParVoie = 0;
                let voiesOpposees = 0;
                groups.forEach((o, j) => {
                    if (j === i || !estRenseigne(o) || !estToutDroit(o)) return;
                    if (!caseRenseignee(conflictMatrix[i]?.[j])) return;
                    voiesOpposees = Math.max(voiesOpposees, voiesDe(o));
                    const t = parseTrafficVol(trafic(o.id).trafficVol);
                    if (t <= 0) return;
                    opposition = Math.max(opposition, t);
                    oppositionParVoie = Math.max(oppositionParVoie, Math.round(t / voiesDe(o)));
                });
                return { g, vol, protege: estProtege(g), opposition, oppositionParVoie, voiesOpposees };
            })
            .filter(x => x.vol > 0);

        const estNecessaire = (x: typeof tags[number]) => !x.protege
            && (x.vol >= S.tagPhaseProtegee || (x.opposition > 0 && x.vol * x.opposition > S.tagProduitCritique));
        // Plus de voies opposées que toléré : le feu de type R14 se justifie, et un
        // TàG qui reste en conflit est déconseillé même à faible trafic.
        const voiesTrop = (x: typeof tags[number]) => x.voiesOpposees > MAX_VOIES_OPPOSEES;
        const tagNecessaires = tags.filter(estNecessaire);
        const tagConflitVoies = tags.filter(x => !x.protege && voiesTrop(x));

        controles++;
        // On ne se prononce que si les voies d'en face sont effectivement connues :
        // un R14 à faible trafic se justifie dès qu'il y a deux voies opposées.
        const tagInutiles = tags.filter(x => x.protege && x.vol < S.tagStockageNaturel
            && x.voiesOpposees >= 1 && !voiesTrop(x));
        if (tagInutiles.length) ajouter({
            id: 'tag-phase-inutile', niveau: 'information', theme: t('Tourne-à-gauche'), groupes: tagInutiles.map(x => x.g.id),
            message: t('Tourne-à-gauche sous {s} uvp/h avec feu de type R14 :', { s: S.tagStockageNaturel }),
            details: tagInutiles.map(x => t('{groupe} ({vol} uvp/h)', { groupe: nomGroupe(x.g), vol: x.vol })),
            suggestion: t('À ce trafic, le stockage et l\'écoulement au cœur du carrefour pendant la phase commune suffisent en général : une phase spéciale allonge le cycle et pénalise les autres usagers, piétons d\'abord.'),
            source: CEREMA_TAG
        });

        controles++;
        const tagCharniere = tags.filter(x => x.vol >= S.tagStockageNaturel && x.vol < S.tagPhaseProtegee
            && !estNecessaire(x) && !voiesTrop(x));
        if (tagCharniere.length) ajouter({
            id: 'tag-charniere', niveau: 'information', theme: t('Tourne-à-gauche'), groupes: tagCharniere.map(x => x.g.id),
            message: t('Tourne-à-gauche en zone charnière ({de} à {a} uvp/h) :', { de: S.tagStockageNaturel, a: S.tagPhaseProtegee }),
            details: tagCharniere.map(x => x.oppositionParVoie
                ? t('{groupe} ({vol} uvp/h, en face {opposition} uvp/h par voie)', { groupe: nomGroupe(x.g), vol: x.vol, opposition: x.oppositionParVoie })
                : t('{groupe} ({vol} uvp/h)', { groupe: nomGroupe(x.g), vol: x.vol })),
            suggestion: t('Éviter la phase spéciale si le trafic d\'en face reste sous {s} uvp/h par voie ; sinon, stockage dédié (baïonnette) ou décalage à la fermeture avant d\'envisager une phase protégée.', { s: S.tagOppositionParVoie }),
            source: CEREMA_TAG
        });

        controles++;
        if (tagNecessaires.length) {
            ajouter({
                id: 'tag-phase-necessaire', niveau: 'recommandation', pointAttention: true, theme: t('Tourne-à-gauche'),
                groupes: tagNecessaires.map(x => x.g.id),
                message: t('Tourne-à-gauche sans feu de type R14 :'),
                details: tagNecessaires.map(x => {
                    const raisons = [t('{vol} uvp/h', { vol: x.vol })];
                    if (x.opposition > 0 && x.vol * x.opposition > S.tagProduitCritique) {
                        raisons.push(t('produit {vol} × {opposition} = {produit}', { vol: x.vol, opposition: x.opposition, produit: x.vol * x.opposition }));
                    }
                    return `${nomGroupe(x.g)} (${raisons.join(', ')})`;
                }),
                suggestion: t('Au-delà de {seuil} uvp/h, ou quand le produit TàG × trafic d\'en face dépasse {produit}, une voie dédiée et/ou une phase protégée évitent la remontée de file sur la voie directe et les collisions. Ordre : stockage, décalage à la fermeture, voie dédiée, puis phase spéciale.', { seuil: S.tagPhaseProtegee, produit: S.tagProduitCritique }),
                source: CEREMA_TAG
            });
        }

        controles++;
        if (tagConflitVoies.length) {
            ajouter({
                id: 'tag-conflit-voies', niveau: 'recommandation', pointAttention: true, theme: t('Tourne-à-gauche'),
                groupes: tagConflitVoies.map(x => x.g.id),
                message: t('Tourne-à-gauche en conflit avec plusieurs voies opposées :'),
                details: tagConflitVoies.map(x => x.vol
                    ? t('{groupe} ({voies} voies opposées, {vol} uvp/h)', { groupe: nomGroupe(x.g), voies: x.voiesOpposees, vol: x.vol })
                    : t('{groupe} ({voies} voies opposées)', { groupe: nomGroupe(x.g), voies: x.voiesOpposees })),
                suggestion: t('Fortement déconseillé, même à faible trafic : un tourne-à-gauche qui traverse plus d\'une voie opposée expose à un risque accidentogène (véhicule masqué par un autre). Protéger le mouvement par un feu de type R14, ou ne laisser qu\'une seule voie en conflit.'),
                source: CEREMA_TAG
            });
        }
    }

    // ---------------------------------------------------------------- image et capacité
    controles++;
    const sansFleche = avecVert.filter(g => !intersectionArrows.some(a => a.groupId === g.id));
    if (sansFleche.length && intersectionArrows.length) ajouter({
        id: 'sans-fleche', niveau: 'information', theme: t('Image du carrefour'), groupes: sansFleche.map(g => g.id),
        message: t('Groupe sans flèche sur l\'image :'),
        details: sansFleche.map(nomGroupe),
        suggestion: t('Poser une flèche par groupe, sur sa voie, dans l\'axe de la rue.'),
        source: REGLE_TRACFLUX
    });

    controles++;
    const orphelines = intersectionArrows.filter(a => !groups.some(g => g.id === a.groupId));
    if (orphelines.length) ajouter({
        id: 'fleche-orpheline', niveau: 'information', theme: t('Image du carrefour'), groupes: [],
        message: orphelines.length > 1
            ? t('Flèche sans groupe de feux : {n} flèches sur l\'image.', { n: orphelines.length })
            : t('Flèche sans groupe de feux : {n} flèche sur l\'image.', { n: orphelines.length }),
        suggestion: t('Rattacher chaque flèche à un groupe existant, ou la supprimer : elle ne peut prendre aucune couleur.'),
        source: REGLE_TRACFLUX
    });

    if (getTrafficData && cycleLength > 0) {
        controles++;
        const lignes = lignesDiagnostic({ groups, cycleLength, getTrafficData, actionData })
            .filter(r => r.capU !== null && !r.coord);
        const saturees = lignes.filter(r => (r.capU ?? 0) >= S.capaciteUtiliseeAlerte);
        if (saturees.length) {
            const sature = saturees.some(r => (r.capU ?? 0) >= S.capaciteUtiliseeSaturee);
            ajouter({
                id: 'capacite', niveau: 'recommandation', pointAttention: true, theme: t('Capacité'),
                groupes: saturees.map(r => r.g.id),
                message: t('Capacité utilisée de {s} % ou plus :', { s: S.capaciteUtiliseeAlerte }),
                details: saturees.map(r => `${nomGroupe(r.g)} (${Math.round(r.capU ?? 0)} %)`),
                suggestion: sature
                    ? t('Courant saturé : redistribuer les verts, revoir le phasage ou la géométrie (voies, stockage), puis vérifier l\'attente maximale.')
                    : t('Réserve faible : vérifier le trafic et, si besoin, redistribuer les verts.'),
                source: t('{certu}, p. 35 et 71', { certu: CERTU })
            });
        }

        controles++;
        const filesLongues = lignes.filter(r => r.queue !== null && r.queue > S.fileAttenteMaxi);
        if (filesLongues.length) ajouter({
            id: 'file-attente', niveau: 'information', theme: t("Files d'attente"), groupes: filesLongues.map(r => r.g.id),
            message: t('File d\'attente moyenne supérieure à {s} m :', { s: S.fileAttenteMaxi }),
            details: filesLongues.map(r => `${nomGroupe(r.g)} (${Math.round(r.queue ?? 0)} m)`),
            suggestion: t('Vérifier le stockage de la voie d\'approche : au-delà de cette longueur, la file peut remonter sur le carrefour amont ou bloquer un accès riverain. Redistribuer les verts ou revoir la géométrie.'),
            source: t('{certu}, p. 35 et 71', { certu: CERTU })
        });

    }

    constats.sort((a, b) => ORDRE_NIVEAUX.indexOf(a.niveau) - ORDRE_NIVEAUX.indexOf(b.niveau)
        || rangConstat(a) - rangConstat(b));
    return { constats, controles, groupesIgnores };
};
