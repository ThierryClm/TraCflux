/**
 * Couleurs d'état d'un plan de feu, portées par `pf.color` et reprises par
 * l'onglet du plan, le bouton Valider et la liste du dossier imprimé.
 *
 * - vert : validé (plan vérifié, conforme) ;
 * - rouge : invalidé (plan écarté) ;
 * - bleu : en service (plan actuellement exploité).
 */
import { t } from '../i18n';

export const PF_VALIDE = '#4CAF50';
export const PF_INVALIDE = '#e74c3c';
export const PF_EN_SERVICE = '#2196F3';

/**
 * Signification de la couleur d'un plan, pour l'infobulle de son onglet.
 * Chaîne vide quand le plan n'a pas de couleur : l'infobulle ne détaille
 * alors rien, elle se contente des gestes de l'onglet.
 */
export const etatPlanTexte = (color?: string | null): string => color === PF_VALIDE
    ? t('Validé (vert) : plan vérifié')
    : color === PF_INVALIDE
        ? t('Invalidé (rouge) : plan écarté')
        : color === PF_EN_SERVICE
            ? t('En service (bleu) : plan actuellement exploité')
            : '';
