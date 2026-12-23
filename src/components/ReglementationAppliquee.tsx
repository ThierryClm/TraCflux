import { selon } from '../i18n';
import './ReglementationAppliquee.css';

/**
 * Rubrique « Réglementation appliquée » des fenêtres À propos (éditeur et
 * onde verte) : rappelle que les contrôles suivent l'IISR française et que la
 * liste des territoires qui appliquent les mêmes règles n'est qu'indicative.
 *
 * Texte établi d'après le comparatif international de décembre 2026 ; le
 * modifier suppose de revoir ce comparatif, en français et en anglais.
 */
const ReglementationAppliquee = () => (
    <section className="reglementation-appliquee" aria-labelledby="reglementation-appliquee-titre">
        <h3 id="reglementation-appliquee-titre" className="reglementation-appliquee-titre">
            {selon('Réglementation appliquée', 'Applicable regulations')}
        </h3>
        {selon(
            <>
                <p>
                    TraCflux applique la réglementation française des carrefours à feux&#8239;: Instruction
                    interministérielle sur la signalisation routière (IISR), livre&nbsp;I, 6e&nbsp;partie. Ses contrôles
                    et ses valeurs par défaut en découlent&#8239;: jaune de 3 ou 5&nbsp;s, vert minimum de 6&nbsp;s,
                    attente maximale de 120&nbsp;s, rouge de dégagement calculé à 10&nbsp;m/s pour les véhicules
                    et 1&nbsp;m/s pour les piétons.
                </p>
                <p>
                    Les mêmes règles s’appliquent en Guadeloupe, en Martinique, en Guyane, à La Réunion, à Mayotte
                    et à Saint-Pierre-et-Miquelon. La Nouvelle-Calédonie a repris l’IISR dans sa propre réglementation
                    (2017), avec quelques différences.
                </p>
                <p>
                    Dans les autres pays et territoires, les règles diffèrent, parfois sur des points essentiels
                    (rouge&nbsp;+&nbsp;jaune, vert clignotant, durée du jaune, calcul des dégagements). Cette liste est
                    indicative, établie en décembre 2026, et <strong>ne constitue pas un avis juridique</strong>.
                    Avant toute mise en œuvre, vérifiez la réglementation en vigueur sur votre territoire et faites
                    valider le plan de feux par l’autorité compétente.
                </p>
            </>,
            <>
                <p>
                    TraCflux applies the French regulations for signalised intersections: Instruction
                    interministérielle sur la signalisation routière (IISR, the French interministerial instruction
                    on road signs), Book&nbsp;I, Part&nbsp;6. Its checks and default values follow from it: amber
                    of 3 or 5&nbsp;s, minimum green of 6&nbsp;s, maximum waiting time of 120&nbsp;s, clearance red
                    calculated at 10&nbsp;m/s for vehicles and 1&nbsp;m/s for pedestrians.
                </p>
                <p>
                    The same rules apply in Guadeloupe, Martinique, French Guiana, La Réunion, Mayotte and
                    Saint-Pierre-et-Miquelon. New Caledonia has adopted the IISR in its own regulations (2017),
                    with a few differences.
                </p>
                <p>
                    In other countries and territories, the rules differ, sometimes on essential points
                    (red&nbsp;+&nbsp;amber, flashing green, amber duration, clearance calculation). This list is
                    indicative, drawn up in December 2026, and <strong>does not constitute legal advice</strong>.
                    Before any implementation, check the regulations in force in your territory and have the
                    signal plan approved by the competent authority.
                </p>
            </>,
        )}
    </section>
);

export default ReglementationAppliquee;
