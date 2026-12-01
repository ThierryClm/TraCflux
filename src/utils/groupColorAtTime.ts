/**
 * Couleur d'un groupe de feux à un instant donné du cycle.
 *
 * Cette logique est le SEUL point de vérité pour la couleur des flèches du
 * carrefour. Elle vivait auparavant dans IntersectionImage, et la fenêtre
 * détachée de l'image en portait sa propre copie, réduite : elle ignorait les
 * verts découpés par un escamotage, les groupes escamotés et la zone de
 * coupure, et n'employait les temps simulés que pendant la lecture. Les deux
 * affichages ne pouvaient donc pas s'accorder. Toute évolution de la couleur
 * se fait désormais ici, et les deux fenêtres la reçoivent ensemble.
 */

import type { ActionMicro, Groupe, Matrice } from '../types/projet';

interface ColorGroup extends Groupe {
    simulatedOffset?: number;
    simulatedGreen?: number;
    greenCuts?: Array<{ deb: number | string; fin: number | string }>;
    isEscamoted?: boolean;
}

interface ColorSimulationResult {
    simulatedGroups?: ColorGroup[];
    simulatedCycleLength?: number;
    /** Points de repos simulés : le bus y est au rouge pendant l'attente. */
    restPoints?: Array<{ deb: number; duration: number; actionId: number }>;
}

interface PPLitContext {
    groups?: ColorGroup[];
    simulationResult?: ColorSimulationResult | null;
    cycleLength?: number;
}

interface GroupColorContext extends PPLitContext {
    actionData?: ActionMicro[];
    selectedActions?: number[];
    conflictMatrix?: Matrice;
}

/** État lumineux d'un groupe, déduit de la couleur que produit getGroupColorAtTime. */
export type EtatFeu = 'vert' | 'jaune' | 'rouge' | 'eteint';

export const etatDeCouleur = (couleur: string): EtatFeu => {
    switch (couleur) {
        case 'rgb(0, 255, 0)':
        case 'rgb(0, 180, 0)': // seconde lucarne
            return 'vert';
        case 'rgb(255, 255, 0)':
        case 'rgb(180, 180, 0)': // creux du clignotement de la priorité piétons
            return 'jaune';
        case 'rgb(120, 120, 120)': // feu clignotant hors de sa période
            return 'eteint';
        default:
            return 'rouge';
    }
};

/**
 * Numéro de groupe porté par un champ GF d'action.
 *
 * Le champ est saisi ou importé sous des formes variées — « 5 », « G5 », « g5 »,
 * avec ou sans espaces. Le reste de l'application le normalise ainsi partout, et
 * l'escamotage le faisait déjà ici même. La seconde lucarne et la priorité
 * piétons, elles, comparaient la chaîne BRUTE : notée « G5 », une seconde
 * lucarne n'était jamais reconnue et la flèche restait rouge en la parcourant.
 *
 * @param {string|number} champ - Contenu du champ GF
 * @returns {number} Numéro de groupe, ou NaN si le champ est vide
 */
export const numeroGroupe = (champ: string | number | null | undefined) => {
    if (champ === null || champ === undefined || champ === '') return NaN;
    return parseInt(String(champ).replace(/[Gg]/g, '').trim());
};

/**
 * Le temps tombe-t-il dans la plage d'une action ? Gère l'enroulement de cycle.
 *
 * @param {number} time - Instant à tester (secondes)
 * @param {number|string} start - Début de la plage
 * @param {number|string} end - Fin de la plage
 * @param {number} effectiveCycleLength - Longueur de cycle en vigueur
 * @returns {boolean}
 */
/**
 * Le symbole intermittent est-il allumé à cet instant ?
 *
 * Le diagramme représente la période des groupes de type FL et PP par une bande
 * jaune intermittente : une seconde allumée, une seconde éteinte, l'alternance
 * étant calée sur le DÉBUT de la période et non sur l'origine du cycle. Le
 * symbole doit suivre exactement la même cadence, sans quoi les deux battent en
 * décalage sous les yeux de l'utilisateur.
 *
 * Sert aux deux types — le nom vient de la priorité piéton, seul cas traité à
 * l'origine — car le calcul ne dépend que du décalage et du vert du groupe.
 *
 * À noter : un groupe PP est VERT au regard du calcul de couleur pendant toute
 * sa période — jamais jaune. Se fier à la couleur pour décider de l'allumage ne
 * marche donc pas ; il faut retrouver la période depuis le décalage et le vert.
 *
 * @param {number} groupId - Identifiant du groupe de feux
 * @param {number} time - Instant du cycle (secondes)
 * @param {Object} context - { groups, simulationResult, cycleLength }
 * @returns {boolean}
 */
export const isPPLit = (groupId: number, time: number, context: PPLitContext = {}) => {
    const { groups = [], simulationResult = null, cycleLength = 100 } = context;
    const groupsData = simulationResult?.simulatedGroups || groups;
    const group = groupsData.find(g => g.id === groupId);
    if (!group) return false;

    const cycle = simulationResult?.simulatedCycleLength || cycleLength;
    if (!cycle) return false;

    const offset = simulationResult ? (group.simulatedOffset ?? group.offset) : group.offset;
    const green = simulationResult
        ? (group.simulatedGreen ?? group.durations?.green ?? 0)
        : (group.durations?.green || 0);
    if (green <= 0) return false;

    const deb = (((offset || 0) % cycle) + cycle) % cycle;
    const ecoule = (((time - deb) % cycle) + cycle) % cycle;
    if (ecoule >= green) return false; // hors de la période
    return Math.floor(ecoule) % 2 === 0;
};

export const isTimeInRange = (
    time: number,
    start: string | number | undefined,
    end: string | number | undefined,
    effectiveCycleLength: number
) => {
    const normalizedTime = time % effectiveCycleLength;
    const normalizedStart = parseInt(String(start));
    const normalizedEnd = parseInt(String(end));

    if (normalizedEnd > normalizedStart) {
        return normalizedTime >= normalizedStart && normalizedTime < normalizedEnd;
    } else {
        // Wrap-around case
        return normalizedTime >= normalizedStart || normalizedTime < normalizedEnd;
    }
};

/**
 * Le groupe est-il servi par une action « Contrôle de flot » ? Ces groupes
 * n'ont pas de vert à eux : c'est l'action qui dessine leur fonctionnement,
 * et leur flèche doit rester visible même sans Déb/Fin dans le formulaire.
 */
export const aControleDeFlot = (groupId: number, actionData: ActionMicro[] = []): boolean =>
    actionData.some(action =>
        action.action === 'Contrôle de flot'
        && numeroGroupe(action.gf) === groupId
        && action.deb !== '' && action.deb !== null && action.deb !== undefined
        && action.fin !== '' && action.fin !== null && action.fin !== undefined
    );

export interface ReposControleFlot {
    deb: number;
    duration: number;
}

/**
 * Bornes d'un contrôle de flot, prolongées par les points de repos.
 *
 * Au point de repos, l'état du carrefour est tenu pendant la durée de
 * l'attente : la zone en cours (trame, jaune ou rouge) s'allonge d'autant,
 * et les zones suivantes sont repoussées. Dans l'exemple, un repos à 44 s
 * pendant le rouge d'une action finissant à 45 s porte ce rouge à 65 s.
 */
export const zonesControleFlot = (
    deb: number,
    fin: number,
    amorce: number,
    jaune: number,
    repos: ReposControleFlot[] = []
): { intermittentEnd: number; orangeEnd: number; fin: number } => {
    let intermittentEnd = deb + amorce;
    let orangeEnd = intermittentEnd + jaune;
    let finEffective = fin;
    [...repos].sort((a, b) => a.deb - b.deb).forEach(r => {
        if (r.deb < deb || r.deb >= finEffective || !(r.duration > 0)) return;
        if (r.deb < intermittentEnd) {
            intermittentEnd += r.duration;
            orangeEnd += r.duration;
            finEffective += r.duration;
        } else if (r.deb < orangeEnd) {
            orangeEnd += r.duration;
            finEffective += r.duration;
        } else {
            finEffective += r.duration;
        }
    });
    return { intermittentEnd, orangeEnd, fin: finEffective };
};

/**
 * Couleur de la flèche d'un groupe à un instant donné.
 *
 * @param {number} groupId - Identifiant du groupe de feux
 * @param {number} time - Instant du cycle (secondes)
 * @param {Object} context - Données du plan de feux
 * @param {Array} context.groups - Groupes du projet
 * @param {Object|null} context.simulationResult - Résultat de simulation, s'il existe
 * @param {number} context.cycleLength - Longueur de cycle nominale
 * @param {Array} context.actionData - Lignes du tableau d'actions
 * @param {Array} context.selectedActions - Identifiants des actions cochées en simulation
 * @param {Array} context.conflictMatrix - Matrice des temps interverts
 * @returns {string} Couleur CSS
 */
export const getGroupColorAtTime = (
    groupId: number,
    time: number,
    context: GroupColorContext = {}
): string => {
    const {
        groups = [],
        simulationResult = null,
        cycleLength = 100,
        actionData = [],
        selectedActions = [],
        conflictMatrix = []
    } = context;

    // Use simulation result if available, otherwise use original groups
    const groupsData = simulationResult?.simulatedGroups || groups;
    const group = groupsData.find(g => g.id === groupId);

    if (!group) return 'rgb(255, 0, 0)'; // Red by default

    const effectiveCycleLength = simulationResult?.simulatedCycleLength || cycleLength;
    const offset = simulationResult ? (group.simulatedOffset ?? group.offset) : group.offset;
    const greenDuration = simulationResult ? (group.simulatedGreen ?? group.durations?.green ?? 0) : (group.durations?.green || 0);
    const orangeDuration = group.durations?.orange || 0;
    const greenCuts = simulationResult ? (group.greenCuts || []) : [];

    // Normalize time within cycle
    const normalizedTime = time % effectiveCycleLength;

    // Contrôle de flot : l'action décrit à elle seule le fonctionnement du
    // groupe — jaune/gris intermittent pendant le vert minimum, puis jaune,
    // puis rouge jusqu'à la fin. Elle prime sur le vert propre au groupe.
    const controleFlot = actionData.find(action =>
        action.action === 'Contrôle de flot'
        && numeroGroupe(action.gf) === groupId
        && action.deb !== '' && action.fin !== ''
    );
    if (controleFlot) {
        // Feu de contrôle de flot : clignotant d'amorce, jaune fixe, rouge,
        // puis clignotant de repos jusqu'au prochain DEB. Un feu ne s'éteint
        // jamais : hors de la plage de l'action, on clignote au lieu de couper.
        // Une seconde allumée, une seconde grise : l'instant affiché avance
        // en secondes entières, un rythme à la demi-seconde resterait invisible.
        const jauneGris = (valeur: number) => Math.floor(valeur) % 2 === 0 ? 'rgb(255, 255, 0)' : 'rgb(120, 120, 120)';
        const deb = ((parseInt(String(controleFlot.deb)) % effectiveCycleLength) + effectiveCycleLength) % effectiveCycleLength;
        const fin = parseInt(String(controleFlot.fin));
        const ecoule = ((normalizedTime - deb) % effectiveCycleLength + effectiveCycleLength) % effectiveCycleLength;
        // Les groupes simulés ne portent pas toujours mini et jaune : on
        // retombe sur le groupe du projet pour rester d'accord avec le diagramme.
        const origine = groups.find(g => g.id === groupId);
        // Durée d'amorce : même borne que l'incrustation du diagramme, qui lit
        // le champ « Mini » du groupe — ce n'est pas un vert, c'est l'amorce
        // réglementaire avant le jaune fixe.
        const amorce = Number(group.minGreen ?? origine?.minGreen) || 0;
        const jaune = Number(group.durations?.orange ?? origine?.durations?.orange) || 0;
        // La flèche suit la barre du diagramme, prolongation du point de repos
        // comprise : pendant l'attente, l'état tenu (le rouge, en pratique)
        // reste fixe et ne se remet pas à clignoter. Hors de la zone effective,
        // le feu clignote jusqu'au prochain DEB.
        if (fin > deb) {
            const zones = zonesControleFlot(deb, fin, amorce, jaune, simulationResult?.restPoints ?? []);
            const longueur = zones.fin - deb;
            if (ecoule >= longueur) return jauneGris(normalizedTime);
            if (ecoule < zones.intermittentEnd - deb) return jauneGris(ecoule);
            if (ecoule < zones.orangeEnd - deb) return 'rgb(255, 255, 0)';
            return 'rgb(255, 0, 0)';
        }
        // Action qui enjambe la fin du cycle : pas de prolongation calculée.
        if (!isTimeInRange(normalizedTime, deb, fin, effectiveCycleLength)) return jauneGris(normalizedTime);
        if (ecoule < amorce) return jauneGris(ecoule);
        if (ecoule < amorce + jaune) return 'rgb(255, 255, 0)';
        return 'rgb(255, 0, 0)';
    }

    // Seconde lucarne : action DÉCLARATIVE. calculateSimulatedDiagram ne la
    // traite pas — la cocher dans le panneau de simulation ne change rien au
    // diagramme simulé. La conditionner à cette coche l'éteignait donc dès
    // qu'une AUTRE action était cochée, alors que le diagramme continuait de
    // la dessiner : son filtre masque les actions SÉLECTIONNÉES (une action
    // appliquée par la simulation n'a plus à être annoncée), convention
    // exactement inverse. Les deux ne pouvaient jamais s'accorder.
    //
    // Les flèches l'honorent donc toujours, comme au survol et comme le fait
    // déjà la fenêtre détachée de l'image.
    const secondeLucarneAction = actionData.find(action =>
        action.action === 'Seconde lucarne' &&
        numeroGroupe(action.gf) === groupId &&
        action.deb !== '' &&
        action.fin !== ''
    );

    // Check for "Priorité piétons" action for this group
    const prioritePietonsAction = actionData.find(action =>
        action.action === 'Priorité piétons' &&
        numeroGroupe(action.gf) === groupId &&
        action.deb !== '' &&
        action.fin !== '' &&
        selectedActions.includes(action.id)
    );

    // Check if current time is in "Seconde lucarne" period
    if (secondeLucarneAction) {
        const inSecondeLucarne = isTimeInRange(
            normalizedTime,
            secondeLucarneAction.deb,
            secondeLucarneAction.fin,
            effectiveCycleLength
        );
        if (inSecondeLucarne) {
            return 'rgb(0, 180, 0)'; // Dark green for Seconde lucarne
        }
    }

    // Check if current time is in "Priorité piétons" period
    if (prioritePietonsAction) {
        const inPrioritePietons = isTimeInRange(
            normalizedTime,
            prioritePietonsAction.deb,
            prioritePietonsAction.fin,
            effectiveCycleLength
        );
        if (inPrioritePietons) {
            // Blinking yellow - alternate based on time (every 0.5s = blink)
            const blink = Math.floor(time * 2) % 2 === 0;
            return blink ? 'rgb(255, 255, 0)' : 'rgb(180, 180, 0)'; // Blinking yellow
        }
    }

    // Check for "Escamotage" action where this group is the TARGET (actGf1)
    // When escamotage is active (checked), the target group bar is cut
    const escamotageAction = actionData.find(action =>
        action.action === 'Escamotage' &&
        action.gf &&
        action.actGf1 &&
        parseInt(action.actGf1.toString().replace(/[Gg]/g, '').trim()) === groupId &&
        selectedActions.includes(action.id)
    );

    if (escamotageAction) {
        // Get source group info - use simulated data if available
        const sourceGfId = parseInt(String(escamotageAction.gf).replace(/[Gg]/g, '').trim()) || 0;
        const sourceGroup = groupsData.find(g => g.id === sourceGfId);

        if (sourceGroup && conflictMatrix && conflictMatrix.length > 0) {
            // Get intergreen times from conflict matrix
            const intergreenSourceToTarget = Number(conflictMatrix[sourceGfId - 1]?.[groupId - 1] || 0);
            const intergreenTargetToSource = Number(conflictMatrix[groupId - 1]?.[sourceGfId - 1] || 0);

            // Source group times - use simulated values if available
            const sourceOffset = simulationResult ? (sourceGroup.simulatedOffset ?? sourceGroup.offset) : sourceGroup.offset;
            const sourceGreen = simulationResult ? (sourceGroup.simulatedGreen ?? sourceGroup.durations?.green ?? 0) : (sourceGroup.durations?.green || 0);
            const sourceStart = sourceOffset % effectiveCycleLength;
            const sourceEndRaw = sourceStart + sourceGreen;
            const sourceEnd = sourceEndRaw === effectiveCycleLength ? effectiveCycleLength : (sourceEndRaw % effectiveCycleLength);

            // Calculate cut zone boundaries
            const cutStart = ((sourceStart - intergreenTargetToSource) % effectiveCycleLength + effectiveCycleLength) % effectiveCycleLength;
            const cutEndRaw = sourceEnd + intergreenSourceToTarget;
            const cutEnd = cutEndRaw === effectiveCycleLength ? effectiveCycleLength : (cutEndRaw % effectiveCycleLength);

            // Check if current time is in cut zone
            let isInCutZone = false;
            if (cutStart <= cutEnd) {
                isInCutZone = normalizedTime >= cutStart && normalizedTime < cutEnd;
            } else {
                // Wrap-around case
                isInCutZone = normalizedTime >= cutStart || normalizedTime < cutEnd;
            }

            if (isInCutZone) {
                // Calculate time elapsed in cut zone
                const timeInCut = cutStart <= normalizedTime
                    ? normalizedTime - cutStart
                    : (effectiveCycleLength - cutStart + normalizedTime);

                // Return orange for first orangeDuration seconds, then red
                if (timeInCut < orangeDuration) {
                    return 'rgb(255, 255, 0)'; // Orange/Yellow
                } else {
                    return 'rgb(255, 0, 0)'; // Red
                }
            }
        }
    }

    // Calculate phase boundaries
    const greenStart = offset;
    const greenEnd = (offset + greenDuration) % effectiveCycleLength;
    const orangeEnd = (offset + greenDuration + orangeDuration) % effectiveCycleLength;

    // Check if time is in green phase (handle wrap-around)
    let isGreen = false;
    if (greenEnd > greenStart) {
        isGreen = normalizedTime >= greenStart && normalizedTime < greenEnd;
    } else if (greenDuration > 0) {
        // Wrap-around case
        isGreen = normalizedTime >= greenStart || normalizedTime < greenEnd;
    }

    // If in green phase, check greenCuts (from simulation Escamotage actions)
    if (isGreen && greenCuts.length > 0) {
        for (const cut of greenCuts) {
            const cutDeb = Number(cut.deb);
            const cutFin = Number(cut.fin);
            if (cutDeb <= cutFin) {
                if (normalizedTime >= cutDeb && normalizedTime < cutFin) {
                    isGreen = false;
                    break;
                }
            } else {
                // Wrap-around cut
                if (normalizedTime >= cutDeb || normalizedTime < cutFin) {
                    isGreen = false;
                    break;
                }
            }
        }
    }

    // Check if group is escamoted (removed entirely by simulation)
    if (simulationResult && group.isEscamoted) {
        return 'rgb(255, 0, 0)'; // Always red
    }

    // Check if time is in orange phase
    let isOrange = false;
    if (orangeDuration > 0) {
        if (orangeEnd > greenEnd) {
            isOrange = normalizedTime >= greenEnd && normalizedTime < orangeEnd;
        } else if (orangeEnd < greenEnd) {
            // Wrap-around case
            isOrange = normalizedTime >= greenEnd || normalizedTime < orangeEnd;
        }
    }

    // Type FL (feu clignotant) : le diagramme ne trace aucune barre verte pour
    // ces groupes, mais une bande jaune intermittente. Le courant associé bat au
    // même rythme — même traitement que la priorité piéton, dont il reprend
    // l'horloge (1 s allumé / 1 s éteint, calée sur le début de la période) pour
    // rester en phase avec la bande.
    //
    // Hors de sa période, un feu clignotant n'est pas rouge : il est ÉTEINT. Le
    // rouge des groupes ordinaires lui prêtait un état qu'il ne connaît pas — il
    // passe au gris, la même teinte qu'entre deux allumages : rien ne distingue
    // un éclat manquant d'une lampe hors service, et c'est bien le cas.
    if (group.type === 'FL') {
        const allume = isGreen && isPPLit(groupId, time, { groups, simulationResult, cycleLength });
        return allume ? 'rgb(255, 255, 0)' : 'rgb(120, 120, 120)';
    }

    if (isGreen) {
        return 'rgb(0, 255, 0)'; // Green
    } else if (isOrange) {
        return 'rgb(255, 255, 0)'; // Yellow (Jaune)
    } else {
        return 'rgb(255, 0, 0)'; // Red
    }
};
