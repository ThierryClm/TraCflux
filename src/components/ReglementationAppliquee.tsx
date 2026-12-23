import './ReglementationAppliquee.css';

/**
 * Rubrique « Réglementation appliquée » des fenêtres À propos (éditeur et
 * onde verte) : rappelle que les contrôles suivent l'ISR française et que la
 * liste des territoires qui appliquent les mêmes règles n'est qu'indicative.
 *
 * Texte établi d'après le comparatif international de décembre 2026 ; le
 * modifier suppose de revoir ce comparatif.
 */
const ReglementationAppliquee = () => (
    <section className="reglementation-appliquee" aria-labelledby="reglementation-appliquee-titre">
        <h3 id="reglementation-appliquee-titre" className="reglementation-appliquee-titre">
            Réglementation appliquée
        </h3>
        <p>
            TraCflux applique la réglementation française des carrefours à feux&#8239;: Instruction
            interministérielle sur la signalisation routière (ISR), livre&nbsp;I, 6e&nbsp;partie. Ses contrôles
            et ses valeurs par défaut en découlent&#8239;: jaune de 3 ou 5&nbsp;s, vert minimum de 6&nbsp;s,
            attente maximale de 120&nbsp;s, rouge de dégagement calculé à 10&nbsp;m/s pour les véhicules
            et 1&nbsp;m/s pour les piétons.
        </p>
        <p>
            Les mêmes règles s’appliquent en Guadeloupe, en Martinique, en Guyane, à La Réunion, à Mayotte
            et à Saint-Pierre-et-Miquelon. La Nouvelle-Calédonie a repris l’ISR dans sa propre réglementation
            (2017), avec quelques différences.
        </p>
        <p>
            Dans les autres pays et territoires, les règles diffèrent, parfois sur des points essentiels
            (rouge&nbsp;+&nbsp;jaune, vert clignotant, durée du jaune, calcul des dégagements). Cette liste est
            indicative, établie en décembre 2026, et <strong>ne constitue pas un avis juridique</strong>.
            Avant toute mise en œuvre, vérifiez la réglementation en vigueur sur votre territoire et faites
            valider le plan de feux par l’autorité compétente.
        </p>
    </section>
);

export default ReglementationAppliquee;
