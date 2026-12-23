import { useMemo, useState, useEffect, useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import RechercheAide from './RechercheAide';
import { allerAuMenu, menuAccessible } from '../utils/renvoiMenu';

/**
 * Aide en ligne (menu Aide) — contenu partagé entre App.tsx et GreenWavePage.tsx.
 *
 * Le composant gère lui-même :
 *  - la ref vers le conteneur scrollable (helpContentRef)
 *  - l'état du sommaire (helpToc)
 *  - l'effet qui scanne les h3/h4 pour construire le sommaire au montage
 *
 * Props :
 *  - initialAnchor (string, optionnel) : si fourni, scrolle vers l'élément
 *    portant cet id 300 ms après le montage (utile pour l'ouverture via
 *    ?openHelp=ondeVerte qui doit cibler "help-onde-verte").
 */
export interface HelpContentProps {
    initialAnchor?: string | null;
    /** Case « Page principale » de Mise en page → Infobulles. */
    tooltipsEnabled?: boolean;
    /** Referme l'aide affichée dans la page, qui recouvrirait le menu demandé. */
    onFermer?: () => void;
}

/** Renvoi vers une section de l'aide, désignée par son titre. */
const VoirSection = ({ titre, children }: { titre: string; children?: ReactNode }) => (
    <a href="#" className="help-lien" data-aide-section={titre}>{children ?? titre}</a>
);

/** Renvoi vers la barre de menus : « Menu → Sous-menu → Entrée ». */
const VoirMenu = ({ chemin, children }: { chemin: string; children?: ReactNode }) => (
    <a href="#" className="help-lien help-lien-menu" data-aide-menu={chemin}>{children ?? chemin}</a>
);

/** Entrée du sommaire : un chapitre (h3) et ses sections (h4). */
interface ChapitreAide {
    id: string;
    title: string;
    sections: { id: string; title: string }[];
}
/**
 * Figure de l'aide : une capture du carrefour exemple, légendée et agrandissable.
 * L'adresse est absolue (à partir de la page), pour rester valide dans la
 * fenêtre détachée de l'aide, dont le document est vide.
 */
const AideFigure = ({ nom, legende, zoom, petite = false, reduite = false, demiZoom = false }: {
    nom: string; legende: string; zoom?: string; petite?: boolean; reduite?: boolean; demiZoom?: boolean;
}) => {
    const [agrandie, setAgrandie] = useState(false);
    const src = new URL(`aide/${nom}`, window.location.href).href;
    // Le clic remplace l'image par un détail recadré sur le sujet de la section,
    // dans le fil du texte, sans voile : l'aide reste utilisable.
    const srcZoom = zoom ? new URL(`aide/${zoom}`, window.location.href).href : src;
    const classes = ['aide-figure'];
    if (petite) classes.push('aide-figure-petite');
    if (reduite) classes.push('aide-figure-reduite');
    if (agrandie) classes.push('aide-figure-agrandie');
    if (agrandie && demiZoom) classes.push('aide-figure-demi-zoom');
    return (
        <figure className={classes.join(' ')}>
            <button type="button" className="aide-figure-image" disabled={!zoom}
                onClick={() => { if (zoom) setAgrandie(a => !a); }}
                title={zoom ? (agrandie ? 'Revenir à l\'image' : 'Cliquez pour agrandir') : undefined}>
                <img src={agrandie ? srcZoom : src} alt={legende} loading="lazy" />
            </button>
            <figcaption>
                {legende}
                {zoom && <span className="aide-figure-agrandir"> ({agrandie ? 'cliquez pour revenir' : 'cliquez pour agrandir'})</span>}
            </figcaption>
        </figure>
    );
};


const HelpContent = ({ initialAnchor = null, tooltipsEnabled = true, onFermer }: HelpContentProps) => {
    const helpContentRef = useRef<HTMLDivElement>(null);
    const [helpToc, setHelpToc] = useState<ChapitreAide[]>([]);
    // Rubrique ouverte depuis le sommaire : les flèches ▲ ▼ de la barre de
    // recherche passent alors d'une rubrique à la précédente ou à la suivante.
    const [rubriqueCourante, setRubriqueCourante] = useState<number | null>(null);
    // L'aide peut vivre dans une fenêtre détachée : ses ancres se cherchent
    // dans le document qui l'affiche, pas dans celui de l'application.
    const aller = (id: string, behavior: ScrollBehavior = 'auto') =>
        (helpContentRef.current?.ownerDocument ?? document).getElementById(id)?.scrollIntoView({ behavior, block: 'start' });

    // Toutes les rubriques (les h4 pointés du sommaire), dans l'ordre du texte :
    // les flèches passent de l'une à l'autre, y compris d'un chapitre au suivant.
    const rubriques = useMemo(() => helpToc.flatMap(c => c.sections), [helpToc]);
    const rangRubrique = useMemo(
        () => new Map(rubriques.map((r, index) => [r.id, index])),
        [rubriques]
    );

    // Ouvre la rubrique demandée par la barre de recherche, d'un cran à l'autre.
    const ouvrirRubrique = (index: number) => {
        const rubrique = rubriques[index];
        if (!rubrique) return;
        setRubriqueCourante(index);
        aller(rubrique.id, 'smooth');
    };

    // Build the help TOC by scanning h3 (chapters) and h4 (sections) and assigning ids
    useEffect(() => {
        const root = helpContentRef.current;
        if (!root) return;
        const slug = (s: string) => s.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').substring(0, 60);
        const toc: ChapitreAide[] = [];
        // Deux rubriques peuvent porter le même titre (« Présentation ») :
        // chacune garde une ancre distincte, sinon le sommaire et les flèches
        // confondraient les deux.
        const ancres = new Set<string>();
        let currentChapter: ChapitreAide | null = null;
        root.querySelectorAll<HTMLHeadingElement>('h3, h4').forEach(node => {
            // Remove any previously-injected "back to TOC" link before reading text
            const existing = node.querySelector('.back-to-toc');
            if (existing) existing.remove();
            const text = (node.textContent ?? '').trim();
            const base = node.id || slug(text);
            let ancre = base;
            for (let n = 2; ancres.has(ancre); n++) ancre = `${base}-${n}`;
            node.id = ancre;
            ancres.add(ancre);
            if (node.tagName === 'H3') {
                currentChapter = { id: node.id, title: text, sections: [] };
                toc.push(currentChapter);
            } else if (node.tagName === 'H4' && currentChapter) {
                currentChapter.sections.push({ id: node.id, title: text });
            }
        });
        setHelpToc(toc);
        // Aide ouverte directement sur une rubrique (lien profond) : elle devient la rubrique courante.
        const ouvert = initialAnchor
            ? toc.flatMap(c => c.sections).findIndex(s => s.id === initialAnchor)
            : -1;
        if (ouvert >= 0) setRubriqueCourante(ouvert);
    }, [initialAnchor]);

    // Scroll to anchor when initialAnchor is provided (deep link from URL param)
    useEffect(() => {
        if (!initialAnchor) return;
        const t = setTimeout(() => {
            aller(initialAnchor, 'smooth');
        }, 300);
        return () => clearTimeout(t);
    }, [initialAnchor]);

    // Les renvois du texte passent par ce seul écouteur : un élément d'une fenêtre
    // détachée n'est pas un Element de l'application, d'où `closest` sans instanceof.
    const surClicRenvoi = (e: MouseEvent<HTMLDivElement>) => {
        const lien = (e.target as Element).closest<HTMLElement>('[data-aide-section], [data-aide-menu]');
        if (!lien) return;
        e.preventDefault();
        const { aideSection, aideMenu } = lien.dataset;
        if (aideSection) {
            const titres = helpContentRef.current?.querySelectorAll<HTMLHeadingElement>('h3, h4') ?? [];
            const cible = [...titres].find(titre => titre.textContent?.trim() === aideSection);
            if (cible) {
                // Un renvoi vers une rubrique la rend courante : les flèches partent de là.
                const index = rangRubrique.get(cible.id);
                if (index !== undefined) setRubriqueCourante(index);
                aller(cible.id);
            }
        } else if (aideMenu && allerAuMenu(aideMenu)) {
            onFermer?.();
        }
    };

    return (
        <div className={`help-content${menuAccessible() ? '' : ' sans-menu'}`} ref={helpContentRef} onClick={surClicRenvoi}>
            <RechercheAide
                racine={helpContentRef}
                tooltipsEnabled={tooltipsEnabled}
                rubriquesAide={rubriques}
                rubriqueCourante={rubriqueCourante}
                onAllerRubrique={ouvrirRubrique}
            />
            {helpToc.length > 0 && (
                <nav id="help-sommaire" className="help-toc" style={{ background: '#2a2a2a', border: '1px solid #444', borderRadius: '6px', padding: '12px 16px', marginBottom: '20px' }}>
                    <h3 style={{ color: '#4ecdc4', marginTop: 0, marginBottom: '10px', fontSize: '1em' }}>Sommaire</h3>
                    {helpToc.map(chapter => (
                        <div key={chapter.id} style={{ marginBottom: '8px' }}>
                            <a
                                href={`#${chapter.id}`}
                                onClick={(e) => {
                                    e.preventDefault();
                                    // Le chapitre mène à sa première rubrique : les flèches partent de là.
                                    const premiere = chapter.sections[0] ? rangRubrique.get(chapter.sections[0].id) : undefined;
                                    if (premiere !== undefined) setRubriqueCourante(premiere);
                                    aller(chapter.id);
                                }}
                                style={{ color: '#4ecdc4', fontWeight: 'bold', textDecoration: 'none' }}
                            >
                                {chapter.title}
                            </a>
                            {chapter.sections.length > 0 && (
                                <ul style={{ margin: '4px 0 0 20px', padding: 0, listStyle: 'disc' }}>
                                    {chapter.sections.map(s => (
                                        <li key={s.id} style={{ margin: '2px 0' }}>
                                            <a
                                                href={`#${s.id}`}
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    const rang = rangRubrique.get(s.id);
                                                    if (rang !== undefined) setRubriqueCourante(rang);
                                                    aller(s.id);
                                                }}
                                                aria-current={rubriqueCourante !== null && rubriques[rubriqueCourante]?.id === s.id ? 'true' : undefined}
                                                style={{ color: '#ccc', textDecoration: 'none' }}
                                                onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }}
                                                onMouseLeave={(e) => { e.currentTarget.style.color = '#ccc'; }}
                                            >
                                                {s.title}
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    ))}
                </nav>
            )}
            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginBottom: '16px' }}>Chapitre 1 — Boite à outils d'optimisation des diagrammes de feu</h3>

            <section className="help-section">
                <h4>Présentation</h4>
                <p>Application de conception de diagrammes de feux pour carrefours à feux.</p>
                <p>Elle permet de concevoir, visualiser et valider les plans de feux d'un carrefour à feux tricolores. L'application couvre l'ensemble du processus : définition des groupes de feux (ou lignes de feu) et de leurs paramètres temporels (vert, orange, rouge), saisie de la matrice des temps de dégagement entre groupes conflictuels, configuration des actions de micro-régulation (adaptatif, escamotage, fermeture anticipée, ouverture anticipée), gestion des données de trafic et de capacité, et coordination des feux sur un axe via l'outil onde verte. Elle génère un dossier imprimable complet incluant le formulaire, les matrices, les diagrammes, le phasage bulle et les conditions de micro-régulation pour chaque plan de feu.</p>
                <p>Chaque modification se répercute instantanément sur l'ensemble de l'interface : ajustez un temps de vert dans le formulaire et le diagramme se redessine en temps réel ; déplacez une barre directement sur le diagramme et les valeurs du formulaire suivent ; modifiez la matrice des temps interverts et la détection des conflits se met à jour immédiatement. Cette interactivité permanente entre le formulaire, le diagramme, la matrice et le tableau des actions vous offre une vision globale et cohérente à chaque instant.</p>
                <p>Le glisser-déposer des barres, la surbrillance croisée entre le tableau des actions et le diagramme, les flèches de dépendance, le calcul automatique des conflits et des données trafic : tout est pensé pour vous accompagner dans la mise au point de vos plans de feux, de la première esquisse jusqu'à la validation finale.</p>
                <p><strong>Une ergonomie pensée pour tout utilisateur allant de néophyte à traficien ou expert.</strong> L'application met l'accent sur le détail qui fait la différence : les éléments du diagramme livrent leurs informations clés au simple survol, sans clic ; les états vides guident pas à pas le renseignement initial (types de groupes, matrice d'interverts, durées de vert) ; les opérations sensibles (sauvegarde, duplication, annulation) donnent lieu à des notifications discrètes ; le basculement entre plans de feux, le drag direct sur le diagramme ou la détection temps-réel des conflits se font sans rupture. Autant d'attentions qui laissent à l'utilisateur toute la place pour son analyse, plutôt que de le contraindre dans un enchaînement d'étapes figé. La souplesse de l'application épouse le niveau de connaissance de son utilisateur : accessible à qui découvre la régulation de trafic, elle déploie toute sa richesse aux mains d'un praticien expérimenté.</p>
            </section>

            <section id="help-interface" className="help-section">
                <h4>Interface principale</h4>
                <p><strong>Pour découvrir l'application :</strong> sur l'écran d'accueil (avant d'ouvrir un projet), cliquez sur <em>« Découvrir avec un projet exemple »</em> — un carrefour exemple anonymisé s'ouvre dans une nouvelle fenêtre. Le module Onde verte propose de même une onde verte exemple. Rien n'est enregistré tant que vous ne sauvegardez pas.</p>
                <ul>
                    <li><strong>En-tête :</strong> Nom du dossier (champ de 60 caractères de large), nombre de groupes, durée du cycle, zoom. Le nom du dossier est indépendant du nom du fichier JSON — affiché dans la barre de titre de la fenêtre — et du nom du carrefour, qui se saisit dans les Propriétés. Dans les propriétés, la case <em>Carrefour coordonné</em> est décochée par défaut et enregistrée avec le projet.</li>
                    <li><strong>Panneau gauche :</strong> Onglets Propriétés, Formulaire, Matrice et Trafic</li>
                    <li><strong>Zone centrale :</strong> Diagramme temporel et tableau des conditions de micro-régulation</li>
                    <li><strong>Onglets PF — la multiprogrammation :</strong> Gérez plusieurs plans de feux (PF1, PF2...). Chaque PF est un <em>programme complet et indépendant</em> du même carrefour (pointe du matin, pointe du soir, heure creuse, nuit, événementiel…) : cycle, durées de vert, offsets, matrice intervert et micro-régulation lui sont propres. Le basculement réel entre programmes (calendrier, trafic) reste assuré par le contrôleur sur le terrain ; TraCflux sert à les concevoir et les analyser.
                        <ul>
                            <li><em>Ajouter :</em> Cliquez sur le bouton "+" pour créer un nouveau plan de feux vierge.</li>
                            <li><em>Dupliquer :</em> Via le menu <VoirMenu chemin="Diagramme → Dupliquer" />, crée un nouvel onglet avec une copie du plan actuel.</li>
                            <li><em>Renommer :</em> Double-cliquez sur un onglet PF pour modifier son nom.</li>
                            <li><em>Réordonner :</em> Glissez-déposez un onglet PF pour modifier l'ordre des plans de feux.</li>
                            <li><em>Supprimer :</em> Via le menu <VoirMenu chemin="Diagramme → Supprimer" />, supprime l'onglet PF actif (impossible s'il n'en reste qu'un).</li>
                        </ul>
                    </li>
                    <li><strong>Indicateur Valider/Validé/En service :</strong> Cliquez sur <em>Valider</em> (quand aucun conflit) pour marquer l'onglet PF en <strong>vert</strong> (plan vérifié) ; Ctrl+clic pour le marquer en <strong>rouge</strong> (plan écarté) ; Alt+clic pour le marquer en <strong>bleu</strong> (plan de feu en service, celui qui est exploité). Un clic simple sur le bouton, quand le plan est coloré, annule son état. L'infobulle de chaque onglet rappelle la signification de sa couleur.</li>
                    <li><strong>Séparateur ajustable :</strong> La position du séparateur entre le diagramme et les conditions de micro-régulation est sauvegardée avec le projet.</li>
                    <li><strong>Renvois :</strong> Les liens en couleur du texte mènent à leur destination. Un renvoi vers une section y conduit directement ; un renvoi vers un menu, comme <VoirMenu chemin="Mise en page → Options de contraste" />, déplie ce menu dans la fenêtre principale et signale l'entrée, sans fermer l'aide ; les menus Mise en page et Diagramme demandent un projet ouvert. Le bouton flottant ↑ ramène au sommaire.</li>
                    <li><strong>Fenêtre de l'aide :</strong> L'aide s'ouvre dans sa propre fenêtre, non modale, comme les fenêtres détachées : on la déplace sur un autre écran et on continue à travailler dans l'application pendant qu'elle reste ouverte. Sa position est retenue d'une ouverture à l'autre ; la redemander la ramène au premier plan. Sur un téléphone, ou si le navigateur bloque les fenêtres, elle s'affiche dans la page.</li>
                    <li><strong>Rechercher dans l'aide :</strong> Saisissez un mot dans le champ en haut de cette fenêtre. Toutes ses occurrences sont surlignées, la courante en orange ; ▲ et ▼ (ou Entrée et Maj+Entrée) passent de l'une à l'autre, et le bouton <em>Chapitres</em> déroule la liste des sections qui contiennent le mot, avec leur nombre d'occurrences. La recherche ignore majuscules et accents : « ecran » trouve « écran ».</li>
                    <li><strong>Passer d'une rubrique à l'autre :</strong> sans mot saisi, ▲ et ▼ restent grisées jusqu'à ce que vous ouvriez une rubrique du sommaire (les entrées pointées sous un chapitre) ; à partir de là, elles mènent à la rubrique précédente ou suivante, y compris d'un chapitre au suivant, et le compteur indique la rubrique courante sur le total. Dès qu'un mot est saisi, les deux flèches reprennent leur rôle dans la recherche.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Mise en page de l'interface et optimisation de l'écran</h4>

                <p>Le menu <strong><VoirMenu chemin="Mise en page" /></strong> regroupe tous les leviers d'adaptation de l'affichage. Deux usages types :</p>

                <p><strong>① Optimiser sur petit écran ou en mobilité</strong> (ordinateur portable, sur le terrain, dans le train). L'objectif est de donner un maximum de place au diagramme en mono-fenêtre :</p>
                <ul>
                    <li><strong>Masquer le panneau de configuration</strong> (case <em>Affichage</em> du menu <em>Mise en page → Configuration</em>, ou bouton Paramètre de l'en-tête) : libère toute la largeur pour le diagramme.</li>
                    <li><strong>Masquer Commentaires, Remarques et Description des conditions micro</strong> : on ne garde que l'essentiel à l'écran. Pour chacun des trois, le choix <em>Automatique</em> n'affiche la colonne que pour les plans de feu qui en ont — pour la Description, ceux dont au moins une condition est décrite.</li>
                    <li><strong>Masquer le nom des groupes de feu dans le formulaire</strong> : récupère ~160 px supplémentaires.</li>
                    <li><strong>Dilatation du diagramme (Zoom)</strong> : dans <em>Mise en page → Diagramme</em>, ajustez l'échelle horizontale pour voir tout le cycle sans défilement (ou Ctrl + molette).</li>
                    <li><strong>Désactiver les Infobulles</strong> une fois l'outil bien en main : interface plus épurée.</li>
                    <li>Les <strong>séparateurs ajustables</strong> (vertical et horizontal) donnent la priorité à la zone qui vous importe.</li>
                </ul>

                <p><strong>Sur un téléphone ou une tablette</strong>, la mise en page s'adapte d'elle-même : sur un écran étroit, ou bas comme un téléphone tenu en paysage, le panneau des paramètres vient au-dessus du diagramme, et la page défile latéralement pour dérouler toute la fenêtre Diagramme, colonne des noms comprise ; dézoomer la montre en entier. L'usage visé est la consultation sur le terrain ; la saisie reste plus confortable sur un poste de travail, et les fenêtres détachées n'y ont pas d'objet.</p>

                <p><strong>② Tirer parti de plusieurs écrans</strong> (poste de travail fixe). L'objectif est d'étaler le travail :</p>
                <ul>
                    <li><strong>Détachement</strong> des fenêtres (matrice, formulaire, données trafic, conditions micro, variables micro, image du carrefour, remarques) sur un second écran, en gardant le diagramme en plein sur l'écran principal.</li>
                    <li>Cas d'usage : la <em>matrice intervert</em> visible en permanence pendant le réglage du diagramme ; l'<em>image du carrefour</em> partagée en visio ou posée sur un second écran lors d'une présentation ; les <em>remarques</em> (notes du présentateur) sur l'écran annexe.</li>
                    <li><strong>Zoom indépendant</strong> dans chaque fenêtre détachée (Ctrl + molette) sans toucher à la fenêtre principale — pratique pour un grand écran ou une fenêtre partagée en visio.</li>
                    <li>Chaque projet <strong>mémorise sa configuration de détachements</strong> et la restaure à l'ouverture.</li>
                    <li><strong>Des fenêtres solidaires, dans les deux sens :</strong> une fenêtre détachée n'est pas une copie figée. Survolez une flèche sur le plan du carrefour envoyé au second écran : la ligne du groupe s'allume dans le diagramme resté sur l'écran principal, en même temps que sa ligne dans le formulaire et dans les données trafic. Survolez une ligne du diagramme : ce sont les flèches du second écran qui s'allument (voir « <VoirSection titre="Survol et mise en relation" /> »). Le second écran devient un prolongement du plan de travail plutôt qu'un rangement.</li>
                </ul>

                <p>Le détail de chaque option figure ci-dessous.</p>

                <p><strong>Installer TraCflux comme application (optionnel) :</strong> pour une expérience plus proche d'une application native — raccourci dans le menu Démarrer, fenêtre sans onglets ni barre d'adresse, lancement direct depuis la barre des tâches — cliquez sur le bouton <strong>« Installer cette app »</strong> qui apparaît dans la barre d'adresse de Chrome ou Edge lorsque vous visitez TraCflux. Confirmez l'installation : TraCflux devient une vraie app sur votre poste, avec son propre raccourci. L'usage standard dans un onglet de navigateur reste évidemment possible et fonctionnellement identique ; l'installation ne fait que changer l'enveloppe visuelle.</p>
                <p><strong>Principe du détachement :</strong> les fenêtres détachées (matrice, formulaire, image du carrefour, données trafic, détecteurs, conditions micro, variables micro, remarques) sont conçues pour être <strong>placées sur un second écran</strong> pendant que la fenêtre principale reste sur votre écran de travail. Vous libérez ainsi tout l'espace de l'écran principal pour le diagramme, tout en gardant en permanence visible sur l'écran annexe la ressource dont vous avez besoin (matrice intervert pendant le réglage du diagramme, image du carrefour pendant une présentation à un client, etc.). Sans second écran, le détachement reste utile pour superposer ponctuellement une fenêtre sur la principale.</p>
                <ul>
                    <li><strong>Zoom du diagramme :</strong> Le curseur "Zoom" dans l'en-tête permet d'ajuster l'échelle horizontale du diagramme (de 4 à 20 px/s). Vous pouvez également utiliser <strong>Ctrl + molette de la souris</strong> pour zoomer ou dézoomer la page entière.</li>
                    <li><strong>Séparateur vertical :</strong> La barre de séparation entre le panneau de configuration (à gauche) et la zone du diagramme (à droite) est déplaçable par glisser-déposer. Sa position est sauvegardée automatiquement.</li>
                    <li><strong>Séparateur horizontal :</strong> La barre de séparation entre le diagramme (en haut) et le tableau des conditions de micro-régulation (en bas) est également déplaçable par glisser-déposer. Sa position est sauvegardée avec le projet.</li>
                    <li><strong>Mode essentiel :</strong> Le menu <strong><VoirMenu chemin="Mise en page → Mode essentiel" /></strong> allège d'un coup la fenêtre de travail : il masque les commentaires, les remarques, la réserve de capacité, les noms GF sur la matrice et le diagramme, la colonne DA du diagramme, l'onglet Détecteurs et la section Variables micro, et il retire la colonne Description du tableau des conditions. Le tableau des conditions de micro-régulation reste affiché. Les données du projet ne changent pas : décochez l'option pour retrouver l'outil complet, avec les préférences que vous aviez réglées.</li>
                    <li><strong>Masquer le panneau de configuration :</strong> Le bouton "Paramètre" dans l'en-tête permet de masquer ou d'afficher le panneau de configuration à gauche, libérant ainsi toute la largeur de l'écran pour le diagramme.</li>
                    <li><strong>Image du carrefour :</strong> Le menu Mise en page permet d'afficher ou masquer la fenêtre détachée de l'image du carrefour. L'option est grisée si aucune image n'est chargée. La fenêtre peut être déplacée sur un autre écran. Par défaut elle reste un miroir ; le bouton <em>✎ Corriger</em>, à côté des ciseaux, y active la modification des flèches et des détecteurs : sélection au clic, déplacement à la souris, déplacement au clavier avec les flèches, rotation au double-clic. Les réglages de l'élément sélectionné s'ouvrent dans une fenêtre détachée à part, que l'on peut poser sur un autre écran (rotation, zoom, longueur, groupe, dupliquer et supprimer pour une flèche ; type, longueur, retrait et retrait de l'image pour un détecteur) ; la fermer quitte le mode correction. Le bouton est orange, plein quand le mode est actif. Un second clic revient au miroir ; le mode se remet à l'arrêt à chaque ouverture de la fenêtre et reste inaccessible quand l'image est verrouillée.</li>
                    <li><strong>Matrice des temps interverts :</strong> Le menu Mise en page (ou le bouton "Détacher" dans l'onglet Matrice) ouvre la matrice dans une fenêtre séparée, déplaçable sur un autre écran. La matrice reste éditable depuis la fenêtre détachée.</li>
                    <li><strong>Détecteurs :</strong> Le menu Mise en page (ou le bouton "Détacher" dans l'onglet Détecteurs) ouvre le tableau des détecteurs dans une fenêtre séparée, déplaçable sur un autre écran. Il reste éditable depuis la fenêtre détachée, et son titre indique <em>(verrouillé)</em> quand la saisie l'est.</li>
                    <li><strong>Sauvegarde des détachements dans le projet :</strong> Chaque projet retrouve à l'ouverture sa propre configuration de fenêtres détachées (Formulaire, Matrice, Données trafic, Détecteurs, Image, Conditions micro, Variables micro). Les dimensions des popups s'adaptent au nombre de groupes du projet.</li>
                    <li><strong>Sauvegarde des options de mise en page dans le projet :</strong> Les états des cases de <em>Mise en page → Configuration</em> (<em>Affichage</em>, <em>Nom des GFx</em>, <em>Réserve de capacité</em>) et des réglages regroupés dans <em>Mise en page → Diagramme</em> (<em>Commentaires</em>, <em>Remarques</em>, <em>Description des conditions micro</em>) sont enregistrés avec le projet et restaurés à l'ouverture.</li>
                    <li><strong>Nouveau projet plus nu :</strong> Un nouveau projet s'ouvre sur le <em>Formulaire</em>, sans fenêtre détachée, avec les <em>Propriétés</em> fermées (une case de <em>Mise en page → Nouveau projet</em> permet de les ouvrir d'office) et la simulation comme le phasage bulle fermés. Vous ouvrez ensuite uniquement ce dont vous avez besoin.</li>
                    <li><strong>Sous-menus persistants :</strong> Les sous-menus <em>Mise en page</em> et <em>Détachements</em> restent ouverts après chaque clic sur une option, ce qui facilite le réglage de plusieurs cases à la suite.</li>
                    <li><strong>Fenêtres détachées au premier plan :</strong> Lorsque vous cliquez dans la fenêtre principale, les fenêtres détachées passent momentanément derrière. Elles remontent automatiquement au premier plan environ une seconde plus tard, sans voler le focus : tant qu'un champ de saisie ou une liste déroulante est en cours d'utilisation, elles attendent, et la liste ouverte le reste. Elles reviennent une fois que vous avez cliqué ailleurs. Le réglage vaut aussi pour une liste ouverte dans une fenêtre détachée, sur l'écran principal comme sur un second écran.</li>
                    <li><strong>Fenêtre détachée hors écran :</strong> Après un changement de poste ou la déconnexion d'un écran secondaire, décochez puis recochez la fenêtre concernée dans le menu <strong><VoirMenu chemin="Mise en page → Détachement" /></strong> : elle réapparaîtra centrée sur l'écran principal.</li>
                    <li><strong>Popups bloquées par le navigateur :</strong> Les navigateurs n'autorisent qu'une seule fenêtre détachée à la fois lors de l'ouverture d'un projet contenant plusieurs détachements. Pour les autoriser toutes en une fois, ajoutez le site à la liste des popups autorisés :
                        <ul>
                            <li><strong>Chrome / Edge / Brave :</strong> cliquez sur l'icône <em>popup bloqué</em> qui apparaît dans la barre d'adresse, puis choisissez « Toujours autoriser les popups depuis ce site ». Alternative : <code>chrome://settings/content/popups</code> → ajouter l'URL du site dans <em>« Sites autorisés à envoyer des popups »</em>.</li>
                            <li><strong>Firefox :</strong> Paramètres → Vie privée et sécurité → Permissions → Bloquer les fenêtres popups → <em>Exceptions</em> → ajouter le site.</li>
                        </ul>
                        Une fois autorisées, plus aucun message de blocage n'apparaîtra et toutes les fenêtres détachées s'ouvriront simultanément à l'ouverture d'un projet.
                    </li>
                    <li><strong>Largeur dynamique du panneau de configuration :</strong> Lorsque le nom des groupes de feux est masqué, ce panneau libère 160 px supplémentaires pour le diagramme.</li>
                    <li><strong>Remarques du diagramme :</strong> Le menu <strong><VoirMenu chemin="Mise en page → Détachement" /></strong> permet d'ouvrir le champ Remarques du plan de feu actif dans une fenêtre séparée, déplaçable sur un second écran. Pratique lors d'une projection : le diagramme reste visible sur l'écran principal pendant que vous gardez vos notes sur un écran annexe pour commenter la présentation. L'option est grisée tant que les <em>Remarques</em> ne sont pas affichées dans le menu Mise en page → Diagramme (impossible de détacher un champ masqué).</li>
                    <li><strong>Zoom indépendant dans chaque fenêtre détachée :</strong> Chaque popup (Formulaire, Matrice, Trafic, Détecteurs, Conditions micro, Variables micro, Image, Remarques) accepte le zoom natif du navigateur sans affecter la fenêtre principale. Utilisez <strong>Ctrl + molette de la souris</strong> pour zoomer/dézoomer, ou <strong>Ctrl++</strong> / <strong>Ctrl+-</strong>, et <strong>Ctrl+0</strong> pour revenir à 100 %. Pratique pour optimiser la lecture sur un grand écran ou dans une fenêtre partagée en visio, sans modifier la mise en page de l'application principale. Selon le navigateur, le niveau de zoom peut être mémorisé d'une session à l'autre.</li>
                    <li><strong>Confirmation à la fermeture :</strong> Si le projet a été modifié sans être sauvegardé, le navigateur affiche une confirmation avant de fermer l'onglet ou la fenêtre.</li>
                    <li><strong>Verrouillage de la saisie par section :</strong> Le menu <strong><VoirMenu chemin="Mise en page → Verrouillage saisie..." /></strong> s'ouvre sur <em>Tout verrouiller</em>, qui bascule d'un coup toutes les sections — et devient <em>Tout déverrouiller</em> quand tout est verrouillé — puis propose une case par section : <em>Propriétés</em>, <em>Formulaire</em>, <em>Détecteurs</em>, <em>Matrice</em>, <em>Trafic</em>, <em>Diagramme</em>, <em>Conditions de micro-régulation</em>, <em>Variables micro</em>, <em>Image du carrefour</em>, <em>Scénarios</em> et <em>Phasages bulles</em>. Le titre d’une section cochée indique <em>(verrouillé)</em>, y compris dans sa fenêtre détachée. Dans Trafic, cette mention remplace la case <em>Tous les Grp</em>, qui retrouve son état au déverrouillage. Une section cochée garde ses valeurs lisibles mais non modifiables : ses champs passent en lecture seule, ses listes et cases sont désactivées, y compris dans les fenêtres détachées. Très utile sur smartphone ou tablette, où toucher un champ pour faire défiler ouvre le clavier ou une liste de choix. Le réglage est enregistré avec le projet et retrouvé à son ouverture ; un nouveau projet part sans verrou. Pour l’image, le verrou bloque aussi le déplacement des flèches et les options, dans la fenêtre principale comme dans la fenêtre détachée ; le survol et le détachement restent disponibles. Décochez pour saisir à nouveau.</li>
                    <li><strong>Désactivation des infobulles par section :</strong> Le menu <strong><VoirMenu chemin="Mise en page → Infobulles" /></strong> ouvre un sous-menu de onze cases, à cocher individuellement :
                        <ul>
                            <li><em>Menu</em> : les commandes de la barre de menus ;</li>
                            <li><em>Page principale</em> : en-tête du projet, onglets des plans de feu, liste des conflits, comparateur de capacité, aide en ligne et fenêtres de dialogue ;</li>
                            <li><em>Configuration</em> : propriétés du carrefour et avertissement de l'onglet Formulaire ;</li>
                            <li><em>Formulaire</em> : tableau des groupes de feu, dont les désignations des signaux au survol ; cochée par défaut, cette case est indépendante de Configuration ;</li>
                            <li><em>Diagramme</em> : en-tête et commandes de lecture, colonne des groupes, barres de vert et V.Utile, commentaires, remarques et séparateur sous le diagramme ;</li>
                            <li><em>Matrice</em> : matrice des temps interverts et copie de matrice ;</li>
                            <li><em>Trafic</em> : tableau Trafic et réserve de capacité ;</li>
                            <li><em>Conditions de micro-régulation</em> : tableau des conditions et fenêtre Variables Priorité Bus ;</li>
                            <li><em>Actions micro</em> : bulle d'une action survolée dans le diagramme et panneau Simulation ;</li>
                            <li><em>Assistant conception</em> : fenêtre de l'assistant ;</li>
                            <li><em>Image du carrefour</em> : image, flèches et réglages, fenêtre détachée comprise.</li>
                        </ul>
                        Décocher une case masque toutes les infobulles de sa section, fenêtres détachées comprises ; les titres et textes affichés restent visibles — utile pour épurer l'interface une fois familiarisé avec l'outil. Préférence enregistrée au niveau de l'application (s'applique à tous les projets).</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Options de contraste</h4>
                <p>Le menu <VoirMenu chemin="Mise en page → Options de contraste" /> permet de choisir parmi 7 thèmes de couleurs pour l'interface :</p>
                <ul>
                    <li><strong>Blanc sur fond noir :</strong> Thème par défaut, texte clair sur fond sombre. Adapté au travail prolongé en environnement peu éclairé.</li>
                    <li><strong>Noir sur fond blanc :</strong> Thème clair, texte noir sur fond blanc. Proche du rendu à l'impression.</li>
                    <li><strong>Haut contraste :</strong> Fond bleu marine, titres jaunes, noms cyan. Conçu pour une lisibilité maximale, notamment en conditions de forte luminosité.</li>
                    <li><strong>Ambre :</strong> Fond anthracite, titres et accents ambrés/dorés. Thème chaleureux qui réduit la fatigue visuelle.</li>
                    <li><strong>Daltonien :</strong> Palette adaptée aux daltonismes courants (deutéranopie, protanopie). Privilégie les couleurs bleu/orange/cyan plutôt que vert/rouge — particulièrement utile dans une application traitant intensivement de feux tricolores.</li>
                    <li><strong>Sépia :</strong> Tons chauds beige et brun, inspirés des liseuses. Anti-fatigue pour les longues sessions de paramétrage.</li>
                    <li><strong>Bleu nuit :</strong> Palette Solarized Dark, alternative douce au thème sombre par défaut. Bleu-vert profond avec accents pastel.</li>
                </ul>
                <p>Le choix du thème est sauvegardé automatiquement dans le navigateur et propagé aux fenêtres détachées (matrice, formulaire, données trafic, conditions micro, variables micro, image du carrefour). Le sous-menu reste ouvert après sélection pour faciliter la comparaison entre thèmes.</p>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapitre 2 — Saisie des données d'entrée</h3>

            <section className="help-section">
                <h4>Propriétés</h4>
                <p>L'onglet <em>Propriétés</em> du panneau de gauche rassemble l'identité du carrefour et du dossier ; ces renseignements se retrouvent dans le dossier imprimé.</p>
                <ul>
                    <li><strong>Nom du carrefour :</strong> titre propre au carrefour, saisi ici et nulle part ailleurs. Il est indépendant du nom du dossier (en-tête) et du nom du fichier JSON (barre de titre de la fenêtre) : le modifier ne renomme ni l'un ni l'autre. Champ de 60 caractères.</li>
                    <li><strong>Commune :</strong> choisie dans la liste ou saisie libre. <strong>Id. commune</strong> et <strong>Id. carrefour</strong> sont des numéros de 0 à 255.</li>
                    <li><strong>Contrôleur</strong> et <strong>Programme :</strong> type de contrôleur et nom du programme, libres.</li>
                    <li><strong>Hors agglomération :</strong> porte le jaune des groupes véhicules et bus à 5 s au lieu de 3 s. <strong>Carrefour coordonné :</strong> décochée par défaut, enregistrée avec le projet.</li>
                    <li><strong>Numéro de dossier</strong> et <strong>Phase d'étude :</strong> ESQ (esquisse), AVP (avant-projet), PRO (projet), DCE (consultation), ACT (assistance), EXE (exécution), DOE (dossier ouvrage).</li>
                    <li><strong>Maître d'ouvrage</strong> (MOA) et <strong>Concepteur</strong> (MOE), avec leur logo, puis <strong>Entreprise</strong> et <strong>Auteur</strong>.</li>
                    <li><strong>Dates</strong> de création et de dernière modification, et <strong>Commentaires</strong> libres sur le projet.</li>
                </ul>
                <p>Le panneau se détache dans une fenêtre séparée par le bouton <em>Détacher</em>. Il se verrouille comme le reste du projet par <VoirMenu chemin="Mise en page → Verrouillage saisie..." />.</p>
            </section>

            <section id="help-config-groupes" className="help-section">
                <h4>Formulaire</h4>
                <p>Champs du formulaire (panneau de configuration), dans l'ordre des colonnes :</p>
                <AideFigure nom="formulaire.webp" legende="Les cinq premiers groupes du formulaire exemple : GF, nom, type, signal, courant, vert mini et jaune." />
                <ul>
                    <li><strong>GF :</strong> Numéro du groupe de feux (1, 2, 3…), attribué automatiquement. Sert de référence dans la matrice et les actions de micro-régulation.</li>
                    <li><strong>Nom :</strong> Libellé descriptif libre (ex. <em>« rue Tabaga »</em>). Affiché dans le diagramme.</li>
                    <li><strong>Type :</strong> Catégorie d'usager du groupe de feux.
                        <ul>
                            <li><em>V :</em> Véhicules</li>
                            <li><em>B :</em> Bus / transports en commun</li>
                            <li><em>P :</em> Piéton</li>
                            <li><em>CY :</em> Cycliste</li>
                            <li><em>FL :</em> Flèche d'anticipation</li>
                            <li><em>PP :</em> Priorité piéton</li>
                        </ul>
                    </li>
                    <li><strong>Signal :</strong> Signal lumineux de circulation du groupe, choisi dans la liste de l'ISR (livre 1, 6e partie, art. 109-3), rangée par famille : tricolores circulaires R11v / R11j, piétons R12 / R12m / R12pps, modaux R13, directionnels R14, anticipation R15 / R16, transports en commun R17 / R18, cycles R19, contrôle d'accès R22 / R23, arrêt R24 / R25, et le panneau A13b lumineux devant un passage piéton (art. 110-2). La liste se limite aux signaux du type choisi : V → R11, R14, R16, R22 ; B → R13b, R13bj, R15b, R17, R18 ; CY → R12m, R13c, R19 ; P → R12, R12m, R12pps ; FL et PP → A13b ; sans type, toute la liste. Chaque choix montre son code et le même pictogramme que dans l'image du carrefour, sur ordinateur comme sur téléphone. La désignation complète apparaît uniquement dans l'infobulle : au survol sur ordinateur ou par un appui prolongé sur téléphone, sans choisir le signal. Touchez ailleurs ou faites défiler pour fermer cette bulle. Ces infobulles sont activées par défaut et se règlent par <em><VoirMenu chemin="Mise en page → Infobulles → Formulaire" /></em>. Au choix du type, le signal et le courant sont proposés s'ils sont vides : V → R11v et TD, P → R12 et Piéton, CY → R13c et Cycle, B → R13b et TD, FL et PP → A13b ; un choix fait à la main est conservé s'il figure dans la liste du nouveau type. Facultatif ; repris dans le Formulaire du dossier imprimé, avec son pictogramme.</li>
                    <li><strong>Courant :</strong> Mouvement de trafic associé au groupe.
                        <ul>
                            <li><em>TD :</em> Tout droit</li>
                            <li><em>TàD :</em> Tourne à droite</li>
                            <li><em>TàG :</em> Tourne à gauche</li>
                            <li><em>TD_TàD :</em> Tout droit + tourne à droite</li>
                            <li><em>TD_TàG :</em> Tout droit + tourne à gauche</li>
                            <li><em>TD_G_D :</em> Tout droit + tourne à gauche et à droite</li>
                            <li><em>Piéton :</em> Mouvement piéton (2 sens)</li>
                            <li><em>Cycle :</em> Mouvement cycliste (2 sens)</li>
                        </ul>
                    </li>
                    <li><strong>Mini :</strong> Durée minimale du vert garantie (en secondes), utilisée par la micro-régulation. L'ISR (6e partie, art. 110 C1) impose au moins 6 s.</li>
                    <li><strong>Jaune :</strong> Durée du feu jaune/orange : 3 s en agglomération, 5 s hors agglomération ou pour un feu au jaune clignotant (ISR, 6e partie, art. 110 C1). <em>Pour les types Piéton et Cycliste, ce champ correspond au temps de dégagement (affiché dans le diagramme après le vert) : les feux piétons R12 n'ont pas de jaune, et le dégagement se calcule à 1 m/s pour un piéton.</em> L'infobulle de chaque case rappelle la règle selon le type du groupe.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Détecteurs (boucle, radar, BP)</h4>
                <p><strong>Activer le module :</strong> <VoirMenu chemin="Mise en page → Configuration → Détecteur" />. Décoché par défaut, il ajoute l'onglet <em>Détecteurs</em> et la colonne Détecteur des paramètres de l'image. Quand il est décoché, les détecteurs déjà posés restent visibles sur l'image, sans leur nom, mais l'onglet et la colonne disparaissent.</p>
                <p><strong>Créer et poser un détecteur :</strong> dans l'onglet Détecteurs, <em>Ajouter un détecteur</em> crée une ligne. Choisissez son nom, son type et son groupe de feu, renseignez sa longueur, puis cochez <em>Ajouter</em> dans la colonne Détecteur du tableau de l'image et cliquez sur le plan. Le placement d'un détecteur est exclusif avec <em>Ajouter une flèche</em>. <em>Retirer de l'image</em> conserve la ligne dans le tableau.</p>
                <p><strong>Trier le tableau :</strong> cliquez sur l'en-tête <em>Nom</em>, <em>Type</em> ou <em>GF</em> pour trier en ordre croissant (▲), cliquez de nouveau pour l'ordre décroissant (▼), une troisième fois pour revenir à l'ordre de saisie. Le tri ne change que l'affichage : l'ordre enregistré des détecteurs est conservé. Un détecteur sans groupe de feu reste en fin de liste.</p>
                <ul>
                    <li><strong>Types :</strong> boucle de pied de feu, boucle éloignée, boucle de comptage, radar et bouton poussoir. Le radar et le bouton n'ont pas de longueur ; la longueur se saisit pour les boucles.</li>
                    <li><strong>Longueur et retrait :</strong> la longueur par défaut est de 2 m pour une boucle de pied de feu et une boucle de comptage, 10 m pour une boucle éloignée. Le <em>retrait</em> est la distance entre la boucle et la ligne d'arrêt : il n'est pas demandé au pied de feu, qui est sur la ligne d'arrêt. Laissé vide pour une boucle éloignée ou de comptage, il est mesuré sur l'image à partir de la flèche du groupe.</li>
                    <li><strong>Échelle de l'image :</strong> le champ « Échelle 1 m = … px » de la colonne Détecteur règle la taille des symboles et la mesure des retraits. Il s'appuie sur une estimation de l'échelle du plan.</li>
                    <li><strong>Modifier un détecteur :</strong> cliquez sur son symbole. La fenêtre permet de passer d'un détecteur à l'autre par la liste des noms, de changer son type, de le faire tourner, de régler sa longueur ou son retrait, et de l'écarter de l'image. Les noms des boucles courtes sont placés au-dessus pour ne pas masquer l'animation. Cliquer sur une flèche ramène l'éditeur de la flèche à droite, même si un détecteur était sélectionné.</li>
                    <li><strong>Affichage :</strong> la case <em>Détecteur</em> montre le calque, <em>Afficher nom</em> ses noms, <em>Ajouter</em> arme le placement. Les options sont enregistrées avec le projet.</li>
                </ul>
                <p><strong>Animation en simulation :</strong> il s'agit d'une animation <strong>théorique</strong>, à vocation purement visuelle. Elle donne une idée de l'occupation des boucles au fil du cycle, mais ne prétend pas reproduire fidèlement le comportement réel des détecteurs : le sujet n'a pas été approfondi et ses résultats ne doivent pas servir à dimensionner un réglage ni à interpréter des mesures de terrain.</p>
                <p>Elle s'appuie sur quelques principes simples, à partir du trafic du jeu de données actif, de la durée du cycle, du vert du groupe de feu, du coefficient de voie, de la longueur de la boucle, de son retrait et de la vitesse du mouvement :</p>
                <ul>
                    <li><strong>Débit :</strong> un véhicule franchit la boucle toutes les 2 secondes divisées par le coefficient de voie, quelle que soit la capacité utilisée. Le premier véhicule libère la boucle à 2 secondes de vert divisées par le coefficient ; les passages suivants sont décalés d'autant. Chaque occupation dure (longueur de la boucle + 5 m) / vitesse du mouvement ; un tourne à gauche est donc occupé plus longtemps qu'un tout droit.</li>
                    <li><strong>File au vert :</strong> le nombre de véhicules du cycle est le trafic multiplié par le cycle, divisé par 3 600. La file s'écoule au rythme du débit ; lorsque la demande est servie avant la fin du vert, la boucle reste éteinte jusqu'au vert suivant. Si la capacité utilisée ne dépasse pas 90 %, 6 secondes sans véhicule le montrent, puis les véhicules du cycle suivant se répartissent sur le reste du cycle.</li>
                    <li><strong>Boucle de pied de feu :</strong> le premier véhicule arrivé après cette absence se pose sur la boucle et la maintient allumée jusqu'au vert suivant. Sa file est celle du groupe auquel elle est rattachée.</li>
                    <li><strong>Boucle éloignée :</strong> un véhicule occupe 6 m de file. Au retrait de 20 m, quatre véhicules franchissent la boucle sans s'y arrêter ; le cinquième la recouvre et fige l'occupation, qui reste allumée jusqu'à ce que la file se vide au vert suivant.</li>
                    <li><strong>Boucle de comptage :</strong> elle additionne les véhicules des groupes dont la flèche aboutit sur la même branche, y compris les tournants des transversales, et suit le même modèle de file à son propre retrait.</li>
                    <li><strong>Saturation :</strong> quand la file ne se vide pas avant la fin du vert, la boucle reste allumée pendant le rouge.</li>
                    <li><strong>Horloge :</strong> l'animation des boucles avance au dixième de seconde, indépendamment du diagramme qui déroule les secondes entières. Elle se met en pause, reprend et se recale sur le curseur avec la lecture.</li>
                </ul>
                <p>Les boucles ne s'animent qu'en mode Simulation. Hors simulation, elles restent dessinées à l'état de repos.</p>
            </section>

            <section id="help-matrice" className="help-section">
                <h4>Matrice des temps interverts</h4>
                <p>Définit les temps de dégagement (intervert) entre groupes conflictuels.
                Valeurs acceptées : 3 à 20 secondes.</p>
                <AideFigure nom="matrice.webp" legende="La matrice du plan PF_90 comparée à celle de PF1 : en vert les valeurs plus courtes, en rouge celles qui sont plus contraignantes." />
                <p>Dans les différents plans de feux, les valeurs de la matrice sont affichées selon un code couleur :</p>
                <ul>
                    <li><strong style={{ color: '#fff' }}>Blanc :</strong> Valeur de base, telle que définie dans le plan de feux de référence : le <em>premier onglet</em> de la barre des plans, quel que soit son nom. Déplacer un plan en première position en fait la référence.</li>
                    <li><strong style={{ color: '#4caf50' }}>Vert :</strong> Valeur réévaluée à la baisse par rapport au plan de référence pour tenir compte des temps de dégagement.</li>
                    <li><strong style={{ color: '#f44336' }}>Rouge :</strong> Valeur ajustée à la hausse par rapport au plan de référence.</li>
                    <li><strong style={{ color: '#fff', background: 'rgba(255,0,0,0.3)', padding: '0 4px', borderRadius: '2px' }}>Fond rouge :</strong> Conflit détecté — le temps de dégagement requis n'est pas respecté dans le diagramme.</li>
                    <li><strong style={{ color: '#fff', background: 'rgba(255,165,0,0.3)', padding: '0 4px', borderRadius: '2px' }}>Fond orange :</strong> Valeur manquante — une case symétrique (GFx→GFy / GFy→GFx) n'est pas renseignée, ce qui compromet la symétrie de la matrice.</li>
                </ul>
                <p>Au survol stable d'une case pendant <strong>une demi-seconde</strong>, une infobulle apparaît si elle a quelque chose à dire :</p>
                <ul>
                    <li>la valeur diffère du plan de référence → l'écart est précisé, avec le nom de ce plan : <em>« Augmentée / Réduite de X s vs PF de base (PF1_120) : a → b »</em> ;</li>
                    <li>la case est en <strong style={{ background:'rgba(255,0,0,0.3)', padding:'0 4px', borderRadius:'2px' }}>fond rouge</strong> → le problème est décrit : recouvrement des verts, ou intervert demandé supérieur au délai réel disponible entre fin de vert d'un groupe et début de vert de l'autre.</li>
                </ul>
                <p>Ce délai d'une demi-seconde évite l'apparition d'infobulles à la chaîne lors d'un balayage rapide de la grille.</p>
            </section>

            <section id="help-trafic" className="help-section">
                <h4>Données Trafic</h4>
                <p>L'onglet Trafic permet de saisir les données de trafic par groupe :</p>
                <AideFigure nom="trafic.webp" legende="Les données de trafic : coefficient, volume, V.Utile, capacité utilisée (verte, orange, rouge), retard et file maximum." />
                <ul>
                    <li><strong>Coef :</strong> Coefficient de voie correspondant aux courants de circulation du groupe de feu (partagé entre tous les jeux de données)</li>
                    <li><strong>Trafic :</strong> Volume de trafic (véh/h) - spécifique à chaque jeu de données. Appuyez sur la touche <em>c</em> pour indiquer un trafic coordonné : les véhicules arrivent en peloton pendant le vert, grâce à la coordination avec le carrefour amont (onde verte par exemple), et n'attendent pas au feu. Un petit "c" apparaît à côté de la valeur ; le Retard et la File d'attente du groupe sont mis à 0, tandis que le V.Utile et la capacité utilisée restent calculés sur le volume saisi. Appuyez à nouveau sur <em>c</em> pour retirer la coordination. Une infobulle le rappelle après 2,5 s de survol du champ.</li>
                    <li><strong>V.Utile :</strong> Durée de vert nécessaire pour passer le trafic. Formule = Trafic / (1800 × Coef / Cycle)</li>
                    <li><strong>Cap.U :</strong> Capacité utilisée pour passer le trafic affecté au groupe de feu. Formule = (V.Utile / Vert total) × 100%</li>
                    <li><strong>Retard :</strong> Temps d'attente théorique moyen en pied de feu hors saturation. Formule = (Cycle - Vert total)² / (2 × Cycle × (1 - Trafic / (1800 × Coef))). <em>Si une action "Début de bande passante" cible ce groupe (Action GF), alors Retard = max(0, Début de vert - Fin de l'action).</em></li>
                    <li><strong>File d'attente :</strong> File d'attente théorique maximale hors saturation. Formule = (partie entière de (Trafic × (Cycle - Vert total) / 3600 / Coef) + 1) × 6 mètres. <em>Si une action "Début de bande passante" cible ce groupe (Action GF), alors File d'attente = max(0, Début de vert - Fin de l'action).</em></li>
                    <li><strong>Vert total :</strong> Les calculs de Cap.U, Retard et File d'attente prennent en compte le temps de vert principal + la durée des secondes lucarnes du groupe. Exception : pour un groupe en aiguillage (« a »), seul le vert principal compte. Sa seconde lucarne s'ouvre à la place de l'autre branche de l'aiguillage et ne s'ajoute pas à chaque cycle.</li>
                </ul>
                <p><strong>Surbrillance interactive :</strong> Le survol des champs Coef, Trafic, V.Utile, Cap.U, Retard ou File d'attente met en surbrillance la barre correspondante dans le diagramme.</p>
                <p><strong>Jeux de données :</strong> La listbox "Donnée" permet de basculer entre plusieurs jeux de données trafic (HPM, HPS, etc.). Chaque jeu de données conserve ses propres valeurs de trafic.</p>
                <p><strong>Jeux de données personnalisés :</strong> Survolez le sélecteur "Donnée" et appuyez sur la touche <em>+</em> pour créer un nouveau jeu de données personnalisé (17 caractères max). Le nom est prérempli à partir du jeu actif. Les jeux personnalisés sont sauvegardés dans le projet et dans le stockage local.</p>
                <p><strong>Supprimer un jeu de données :</strong> Survolez le sélecteur "Donnée" et appuyez sur la touche <em>−</em> pour supprimer le jeu affiché, après confirmation. Ses volumes sont effacés ; la fenêtre nomme les plans de feux qui l'utilisaient et le jeu sur lequel ils passent (le premier autre jeu renseigné). « Projection », toujours proposé, ne se supprime pas, ni le dernier jeu de la liste.</p>
                <p><strong>Association PF / jeu de données :</strong> Chaque onglet PF mémorise le jeu de données trafic sélectionné. Lorsque vous changez d'onglet PF, le jeu de données associé est automatiquement restauré. Cette association est sauvegardée dans le projet.</p>
                <p><strong>Bouton Coller :</strong> Si le jeu de données sélectionné est vide, un bouton "Coller..." apparaît pour copier les données depuis un autre jeu de données.</p>
                <p><strong>Code couleur Cap.U :</strong></p>
                <ul>
                    <li><span style={{color: '#4caf50'}}>Vert</span> : &lt; 76% (fluide)</li>
                    <li><span style={{color: '#ff9800'}}>Orange</span> : 76-85% (chargé)</li>
                    <li><span style={{color: '#f44336'}}>Rouge</span> : 86-100% (saturé)</li>
                    <li><span style={{color: '#000', background: '#ff6b6b', padding: '0 4px'}}>Noir/Rouge</span> : &gt; 100% (sursaturé)</li>
                </ul>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapitre 3 — Les plans de feux</h3>

            <section id="help-diagramme" className="help-section">
                <h4>Champs de saisie</h4>
                <AideFigure nom="diagramme.webp" zoom="zoom-champs.webp" demiZoom legende="Le diagramme espace-temps du plan PF1_120 ; le clic agrandit les champs de saisie : GF, nom, DA, début, fin et durée." />
                <ul>
                    <li><strong>DA :</strong> Correspond au code trajet d'une ligne de bus en délai d'approche, communément noté T0, T1, T2... Il identifie la ligne : l'assistant conception y reconnaît les groupes à reposer (chapitre « Points de repos bus ») et indicera les variables de la condition d'attente (T1 donne DA1, TMAB1), et l'animation des boucles s'en sert pour le suivi du bus. Un groupe de bus sans code trajet n'est donc proposé à aucun repos.</li>
                    <li><strong>Déb (Début de vert) :</strong> Position de départ du vert dans le cycle (en secondes depuis le début du cycle)</li>
                    <li><strong>Fin (Fin de vert) :</strong> Position de fin du vert dans le cycle (en secondes depuis le début du cycle)</li>
                    <li><strong>Durée :</strong> Durée du feu vert, calculée automatiquement comme la différence entre Fin et Déb</li>
                    <li><strong>Indicateur aiguillage/escamotage :</strong> L'<em>aiguillage de phase</em> choisit dynamiquement la phase suivante parmi plusieurs possibles, selon l'arrivée réelle des usagers ; l'<em>escamotage</em> supprime une tranche du cycle. Lorsqu'une action <em>Escamotage</em> est définie dans les conditions de micro-régulation, un petit "e" s'affiche automatiquement en haut à droite du nom des groupes concernés (GF source et Action GF cibles). Les conflits où ce groupe est en première position (GFx dans "GFx ↔ GFy") sont alors grisés et non comptabilisés, ce qui peut permettre de valider le plan de feux. Il est également possible de poser manuellement cet indicateur : cliquez sur un nom de groupe puis utilisez <em>Alt+A</em> (aiguillage) ou <em>Alt+E</em> (escamotage) pour marquer le groupe. Un indicateur posé manuellement n'est pas écrasé par l'automatisme.</li>
                    <li><strong>Mode simulation :</strong> Lorsque l'onglet Simulation est actif, le diagramme passe en mode lecture seule : les valeurs DA, Déb, Fin et la durée du cycle ne sont plus modifiables. Le diagramme affiche en temps réel l'effet des actions de micro-régulation cochées dans le panneau de simulation. Les zones contractées (Adaptatif vertical, Escamotage de phase) réduisent visuellement le cycle, les fermetures anticipées ajustent les fins de vert, les verts escamotés restent visibles mais barrés de hachures sombres, et les actions de micro-régulation (Priorité piétons, Signal aide conduite, Flèche d'anticipation) suivent les décalages. Ce mode permet de vérifier le comportement du carrefour sous différentes combinaisons d'actions avant la mise en service.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Commentaires</h4>
                <p>Le champ <strong>Commentaire</strong> est associé à chaque <em>groupe de feu</em>. Il permet d'annoter individuellement une ligne du diagramme avec une information libre (par exemple une remarque technique, un rappel de configuration, un point à valider avec le maître d'ouvrage). Chaque groupe de feu possède son propre commentaire, qui reste affiché sur sa ligne dans le diagramme. Les commentaires sont sauvegardés avec le projet et sont communs à tous les plans de feux (une même annotation reste valable pour tous les PF d'un groupe de feu donné).</p>
                <ul>
                    <li><strong>Coloration du texte :</strong> Sélectionnez du texte puis appuyez sur <span style={{color: '#4CAF50'}}>+</span> (vert) ou <span style={{color: '#F44336'}}>−</span> (rouge).</li>
                    <li><strong>Coloration de toute la ligne :</strong> Sans sélection, <span style={{color: '#4CAF50'}}>+</span> ou <span style={{color: '#F44336'}}>−</span> colore tout le contenu.</li>
                    <li><strong>Basculer en blanc :</strong> Si une ligne entière est déjà colorée, appuyez à nouveau sur <span style={{color: '#4CAF50'}}>+</span> ou <span style={{color: '#F44336'}}>−</span> pour retirer la couleur.</li>
                    <li><strong>Affichage :</strong> Les commentaires sont affichés dans la colonne dédiée du diagramme. L'option <em><VoirMenu chemin="Mise en page → Diagramme → Commentaires" /></em> permet de les masquer globalement.</li>
                    <li><strong>Impression :</strong> Dans le dossier imprimé, la case <em>Commentaires</em> de chaque plan de feu les ajoute en texte simple, une ligne « GF x : » par groupe commenté. Voir <em><VoirSection titre="Impression du dossier" /></em>.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Remarques</h4>
                <p>Le champ <strong>Remarques</strong> est associé à chaque <em>plan de feu</em> (PF1, PF2, PF3...). Il permet de consigner des informations d'ensemble propres à un plan de feu : justification d'un choix de cycle, horaires d'activation, scénario de régulation, validation d'un comité, etc. Contrairement aux commentaires (par groupe), chaque plan de feu a ses propres remarques, indépendantes des autres PF. Changer d'onglet PF modifie le contenu affiché.</p>
                <ul>
                    <li><strong>Coloration du texte :</strong> Sélectionnez du texte puis appuyez sur <span style={{color: '#4CAF50'}}>+</span> (vert) ou <span style={{color: '#F44336'}}>−</span> (rouge).</li>
                    <li><strong>Taille du texte :</strong> Sélectionnez du texte puis appuyez sur <strong>▲</strong> (agrandir) ou <strong>▼</strong> (réduire). Utile pour hiérarchiser les informations (titre plus grand, détails plus petits).</li>
                    <li><strong>Mise en forme conservée :</strong> Si vous collez depuis un traitement de texte (Word, LibreOffice...), la mise en forme (taille de police, couleurs) est préservée.</li>
                    <li><strong>Longueur :</strong> jusqu'à 1 000 caractères par plan de feu, quel que soit le nombre de groupes. Sauts de ligne, ponctuation et mise en forme sont conservés ; au-delà de la hauteur du diagramme, la zone défile. Arrivée à la limite, la saisie s'arrête ; un collage trop long est réduit à la place restante.</li>
                    <li><strong>Affichage :</strong> Les remarques sont affichées dans une zone dédiée à droite du diagramme. L'option <em><VoirMenu chemin="Mise en page → Diagramme → Remarques" /></em> permet de les masquer globalement.</li>
                    <li><strong>Impression :</strong> Dans le dossier imprimé, la case <em>Remarques</em> de chaque plan de feu les ajoute en texte simple, avec leurs sauts de ligne. Voir <em><VoirSection titre="Impression du dossier" /></em>.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Manipulation du diagramme</h4>
                <ul>
                    <li><strong>Glisser-déposer :</strong> Déplacez les barres du diagramme avec la souris (bords gauche/droit pour redimensionner)</li>
                    <li><strong>Actions glissables :</strong> Les overlays d'actions peuvent aussi être redimensionnés par glisser-déposer</li>
                    <li><strong>Zoom :</strong> Utilisez le curseur dans l'en-tête</li>
                    <li><strong>Dépendances :</strong> Affichez les flèches de dégagement avec le bouton "Dépendance"</li>
                    <li><strong>Surbrillance :</strong> Survolez une action dans le tableau ou le diagramme pour la mettre en évidence (voir <em><VoirSection titre="Survol et mise en relation" /></em> ci-dessous)</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Menu Diagramme</h4>
                <ul>
                    <li><strong>Nouveau plan de feu :</strong> Crée un onglet « Nouveau PF » vierge, avec les mêmes groupes et la même matrice : verts (Déb, Fin), DA, conditions et variables micro vides. Une fenêtre propose ensuite le jeu de trafic du plan (s'il existe des données) : <em>Associer ce jeu</em> l'associe sans fermer la fenêtre (le bouton se grise), pour enchaîner sur <em>Suggérer le cycle…</em> ou <em>Fermer</em> ; <em>Associer et suggérer le cycle…</em> fait les deux d'un coup ; sans trafic, elle invite à le saisir dans l'onglet Trafic.</li>
                    <li><strong>Dupliquer :</strong> Crée un nouvel onglet PF avec une copie du diagramme actuel</li>
                    <li><strong>Modification du diagramme :</strong> sous-menu qui regroupe les opérations qui remanient le diagramme : <em><VoirMenu chemin="Diagramme → Modification du diagramme → Déplacer un groupe de feu">Déplacer un groupe de feu</VoirMenu></em>, <em><VoirMenu chemin="Diagramme → Modification du diagramme → Glisser">Glisser</VoirMenu></em>, <em><VoirMenu chemin="Diagramme → Modification du diagramme → Insérer">Insérer</VoirMenu></em>, <em><VoirMenu chemin="Diagramme → Modification du diagramme → Réduire">Réduire</VoirMenu></em> et <em><VoirMenu chemin="Diagramme → Modification du diagramme → Intégrer un bi-Carrefour">Intégrer un bi-Carrefour</VoirMenu></em> (ou <em><VoirMenu chemin="Diagramme → Modification du diagramme → Rétablir en uni-carrefour">Rétablir en uni-carrefour</VoirMenu></em>), détaillées ci-dessous.</li>
                    <li><strong>Glisser :</strong> Décale tous les groupes d'un nombre de secondes donné</li>
                    <li><strong>Insérer :</strong> Insère du temps dans le cycle à une position donnée</li>
                    <li><strong>Réduire :</strong> Réduit la plage de temps dans le cycle à une position donnée</li>
                    <li><strong>Déplacer un groupe :</strong> Déplace un groupe vers une nouvelle position. <em>Cette action synchronise automatiquement les données (diagramme, matrice, actions, données de trafic) dans tous les plans de feux.</em> La fenêtre reste ouverte après chaque déplacement pour enchaîner plusieurs opérations ; seuls la croix ou le bouton Annuler la ferment.</li>
                    <li><strong>Intégrer un bi-Carrefour :</strong> Permet de séparer visuellement le carrefour en deux zones en désignant un groupe de feu de séparation. Une ligne blanche horizontale et verticale apparaît dans la matrice des temps interverts (onglet Formulaire et onglet Matrice), ainsi qu'une ligne blanche de séparation dans le diagramme du plan de feu. Le menu bascule ensuite en « Rétablir en uni-carrefour » pour supprimer la séparation. Cette option est sauvegardée avec le projet.</li>
                    <li><strong>Assistant conception :</strong> Propose une durée de cycle à partir du trafic et des groupes déterminants de chaque phase, puis le placement des groupes associés, les adaptatifs verticaux, les fermetures anticipées et les points de repos bus (voir la <VoirSection titre="Assistant conception">section du même nom</VoirSection>)</li>
                    <li><strong>Scénarios :</strong> sous-menu qui liste les scénarios de simulation enregistrés dans les plans de feu du projet ; grisé tant qu'aucun plan n'en a enregistré. Choisir un scénario rend actif le plan de feu qui le porte, l'ouvre et affiche la simulation (voir « <VoirSection titre="Simulation" /> »)</li>
                    <li><strong>Options :</strong> Affiche la légende visuelle des actions</li>
                </ul>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapitre 4 — La micro-régulation</h3>

            <section id="help-actions" className="help-section">
                <h4>Tableau des conditions de micro-régulation</h4>
                <AideFigure nom="conditions.webp" zoom="zoom-conditions.webp" legende="Les conditions du plan ACTUEL : actions, plages, Action GF et variables micro indicées." />
                <ul>
                    <li><strong>GF :</strong> Groupe fonctionnel concerné par l'action</li>
                    <li><strong>Action :</strong> Type d'action (liste déroulante)</li>
                    <li><strong>Description :</strong> Description libre (30 caractères max)</li>
                    <li><strong>Déb/Fin :</strong> Temps de début et fin de l'action dans le cycle</li>
                    <li><strong>Abrv :</strong> Abréviation affichée sur le diagramme</li>
                    <li><strong>Action_Micro :</strong> Action de micro-régulation appliquée au diagramme (40 caractères)</li>
                    <li><strong>Plage 1/2 :</strong> Groupes délimitant la zone verticale (Adaptatif)</li>
                    <li><strong>Action GF 1-4 :</strong> Groupes liés à l'action (Fermeture anticipée, Escamotage)</li>
                </ul>
                <p>Les colonnes <strong>Description</strong>, <strong>Abrv</strong> et <strong>Action_Micro</strong> sont <strong>redimensionnables</strong> : glissez la poignée à droite de leur en-tête pour ajuster la largeur (les autres colonnes ne bougent pas) ; double-clic sur la poignée pour revenir à la largeur par défaut. Les largeurs choisies sont enregistrées avec le projet.</p>
            </section>

            <section className="help-section">
                <h4>Actions de micro-régulation</h4>
                <p>Permet de définir des actions spéciales sur le diagramme. Survolez une ligne pour mettre en surbrillance l'action correspondante dans le diagramme (et inversement).</p>
                <ul>
                    <li><strong>Adaptatif vertical :</strong> Zone d'adaptation du temps de vert (rectangle bleu). Utilisez Plage1/Plage2 pour définir les groupes concernés.</li>
                    <li><strong>Contrôle de flot :</strong> Communément utilisé dans les carrefours à sens giratoire pour contrôler certaines branches amont de l'entrée à favoriser. Affiche une barre intermittente jaune/gris de DEB à (DEB + amorce, borne du champ Mini), puis orange pour la durée de jaune, puis rouge jusqu'à FIN. Hors de cette plage, le feu clignote jaune/gris jusqu'au prochain DEB : un feu ne s'éteint jamais. Un point de repos qui tombe dans la plage tient l'état en cours pendant toute l'attente : la zone s'allonge d'autant et les suivantes sont repoussées. Sur l'image du carrefour, la flèche animée du groupe suit ces phases et reste visible même sans Déb/Fin dans le formulaire ; en simulation, elle prend la couleur du diagramme.</li>
                    <li><strong>Seconde lucarne :</strong> Deuxième phase de vert (vert foncé + orange). Crée une barre supplémentaire sur la ligne du groupe.</li>
                    <li><strong>Escamotage de phase :</strong> Phase pouvant être supprimée (rectangle gris transparent sur toute la hauteur).</li>
                    <li><strong>Escamotage :</strong> Escamotage lié à un groupe spécifique. Définissez GF (source) et Action GF 1 (cible) pour afficher les flèches de dépendance. Si les valeurs Déb et Fin sont renseignées, le rectangle hachuré est positionné sur cette plage au lieu de la phase verte par défaut du groupe, ce qui permet de cibler une seconde lucarne.</li>
                    <li><strong>Ouverture anticipée :</strong> Anticipation du passage au vert (barre hachurée verte).</li>
                    <li><strong>Fermeture anticipée :</strong> Anticipation du passage au rouge (accolade orange sous la barre). Les flèches rouges Action GF partent de la fin de cette accolade, y compris en simulation et dans les exports. En ajoutant un ou plusieurs groupes de feux dans Action GF, on réalise de fait des glissements.</li>
                    <li><strong>Signal aide conduite :</strong> Signal d'information conducteur (orange clignotant + bleu fixe).</li>
                    <li><strong>Début/Fin de bande passante :</strong> Ligne discontinue affichant la synchronisation à l'ouverture ou à la fermeture entre 2 groupes de feu.</li>
                    <li><strong>Priorité piétons :</strong> Action pour la priorité aux piétons.</li>
                    <li><strong>Instant Co :</strong> Point de synchronisation dans le cycle. Si Plage 1/2 non renseignées, s'applique à tous les groupes.</li>
                    <li><strong>Point de repos :</strong> Point de repos dans le cycle : pendant l'attente, les barres des contrôles de flot prolongent la zone tenue et leurs flèches gardent cet état, sans se remettre à clignoter. Si Plage 1/2 non renseignées, s'applique à tous les groupes. À sa création, la Description reçoit « attente maxi 10 secondes » : le nombre, en violet, est la durée du repos appliquée en simulation, modifiable à la main (30 s au plus). Le nombre est lu juste après « maxi » ou « max » (« maxi 15'' »), ou juste avant (« 12'' max »). Si la colonne Description était masquée, elle passe en <em>Automatique</em> pour montrer le texte proposé.</li>
                    <li><strong>Synchro BTS :</strong> Synchronisation avec le système BTS. Si Plage 1/2 non renseignées, s'applique à tous les groupes.</li>
                </ul>
                <p><strong>Flèches des repères :</strong> un Point de repos, une Synchro BTS ou un Instant Co se dessine par deux flèches verticales à son instant. La flèche du haut est logée dans la barre des secondes : elle reste visible quand les lignes du diagramme défilent, quelle que soit la plage. La flèche du bas se place sous le dernier groupe de la plage, et sous le diagramme à l'impression. L'une comme l'autre se survolent pour afficher la seconde dans l'infobulle et se glissent pour déplacer l'instant.</p>
                <p><strong>Variables DIASER (Priorité Bus).</strong> Les actions de micro-régulation dédiées à la priorité bus s'appuient sur les variables définies par la norme <strong>DIASER</strong>, protocole d'échange standard entre le contrôleur de carrefour et les véhicules de transport en commun. Elles sont saisies dans les colonnes <code>Action_Micro</code> et <code>Description</code>.</p>

                <h5 style={{ marginTop: '20px', marginBottom: '10px', color: '#aaa' }}>Légende des symboles</h5>
                <div className="legend-container" style={{ gap: '8px' }}>
                    <div className="legend-item">
                        <div className="legend-preview legend-adaptatif"></div>
                        <span>Adaptatif vertical</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-controle-flot">
                            <div className="legend-cf-intermittent"></div>
                            <div className="legend-cf-orange"></div>
                            <div className="legend-cf-red"></div>
                        </div>
                        <span>Contrôle de flot</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-bande-debut">
                            <svg viewBox="0 0 80 20" preserveAspectRatio="none">
                                <line x1="5" y1="2" x2="58" y2="16" stroke="#00cc00" strokeWidth="0.8" strokeDasharray="4,3" />
                                <path d="M58,16 L68,18 L62,10 Z" fill="#00cc00" />
                            </svg>
                        </div>
                        <span>Début de bande passante</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-escamotage-group">
                            <svg viewBox="0 0 80 20" preserveAspectRatio="none">
                                <defs>
                                    <pattern id="help-escam-hatch" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(-45)">
                                        <line x1="0" y1="0" x2="0" y2="4" stroke="#1565C0" strokeWidth="2" />
                                    </pattern>
                                </defs>
                                <rect x="20" y="5" width="40" height="10" fill="url(#help-escam-hatch)" stroke="#1565C0" strokeWidth="0.5" strokeDasharray="2,2" />
                                <line x1="5" y1="3" x2="20" y2="10" stroke="#1565C0" strokeWidth="0.8" strokeDasharray="3,2" />
                                <line x1="75" y1="3" x2="60" y2="10" stroke="#1565C0" strokeWidth="0.8" strokeDasharray="3,2" />
                            </svg>
                        </div>
                        <span>Escamotage</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-escamotage"></div>
                        <span>Escamotage de phase</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-fermeture">
                            <span className="brace-point"></span>
                        </div>
                        <span>Fermeture anticipée</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-bande-fin">
                            <svg viewBox="0 0 80 20" preserveAspectRatio="none">
                                <line x1="5" y1="2" x2="58" y2="16" stroke="#00cc00" strokeWidth="0.8" strokeDasharray="4,3" />
                                <path d="M58,16 L68,18 L62,10 Z" fill="#00cc00" />
                            </svg>
                        </div>
                        <span>Fin de bande passante</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-instant-co"></div>
                        <span>Instant Co</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-ouverture"></div>
                        <span>Ouverture anticipée</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-point-repos"></div>
                        <span>Point de repos</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-priorite-pietons"></div>
                        <span>Priorité piétons</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-lucarne"></div>
                        <span>Seconde lucarne</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-signa">
                            <div className="legend-signa-orange"></div>
                            <div className="legend-signa-blue"></div>
                        </div>
                        <span>Signal aide conduite</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-synchro-bts"></div>
                        <span>Synchro BTS</span>
                    </div>
                </div>
            </section>

            <section className="help-section">
                <h4>Volet « Priorité bus »</h4>
                <p>
                    TraCflux traite la priorité aux transports en commun comme une composante à
                    part entière de la micro-régulation, et non comme un module ajouté en
                    périphérie. L'outil met à disposition le vocabulaire de modélisation — délai
                    d'approche (DA), temps maxi d'attente bus (TMAB), temps passé dans la phase
                    (TPPh), avant-vert (AVer) — et les mécanismes associés — allongement et
                    ouverture anticipée du vert, escamotage de phase, point de repos — pour
                    accorder au bus un avantage temporel <strong>lisible</strong>. La philosophie
                    reste inchangée : l'application représente et met en évidence la stratégie que
                    vous concevez ; elle ne l'impose pas et ne la calcule pas à votre place. Les
                    temps interverts et la cohérence du cycle demeurent la référence — la priorité
                    bus s'y inscrit sans jamais les contourner.
                </p>
            </section>

            <section className="help-section">
                <h4>Détection des conflits</h4>
                <p>L'application détecte automatiquement les conflits entre groupes antagonistes :</p>
                <ul>
                    <li><strong>Dégagement insuffisant :</strong> Le temps entre la fin du vert d'un groupe et le début du vert d'un autre est inférieur au temps requis dans la matrice.</li>
                    <li><strong>Chevauchement des phases vertes :</strong> Deux groupes antagonistes ont leurs phases vertes qui se chevauchent.</li>
                    <li><strong>Seconde lucarne chevauche vert :</strong> Une seconde lucarne chevauche la phase verte d'un groupe antagoniste.</li>
                    <li><strong>Chevauchement des secondes lucarnes :</strong> Deux secondes lucarnes de groupes antagonistes se chevauchent.</li>
                </ul>
                <p><em>Note : Les conflits de chevauchement sont automatiquement ignorés lorsqu'un Escamotage ou Escamotage de phase est défini entre les deux groupes concernés.</em></p>
            </section>

            <section className="help-section">
                <h4>Survol et mise en relation</h4>
                <p>Un même groupe de feux est représenté à plusieurs endroits à la fois : une ligne dans le diagramme, une ligne dans le formulaire, une ligne dans les données Trafic, une ou plusieurs flèches sur le plan du carrefour. Le survol les relie : <strong>poser la souris sur l'une de ces représentations met toutes les autres en évidence.</strong></p>
                <ul>
                    <li><strong>Survoler une flèche du plan</strong> teinte la ligne du groupe dans le diagramme, fait ressortir toutes ses barres de phase, et surligne sa ligne dans le formulaire et dans les données Trafic.</li>
                    <li><strong>Survoler une ligne du diagramme</strong> allume les flèches correspondantes sur le plan du carrefour.</li>
                    <li><strong>Survoler une ligne des données Trafic</strong> produit le même effet, et signale par une teinte rouge un groupe dont la capacité est dépassée.</li>
                    <li><strong>Survoler une action de micro-régulation</strong>, dans son tableau ou dans le panneau de simulation, cerne son incrustation dans le diagramme d'un liseré jaune.</li>
                </ul>
                <p>Sur le plan du carrefour, la flèche survolée est entourée d'un halo qui pulse doucement. Sa couleur s'adapte au fond de l'image : <strong>magenta sur un plan clair</strong>, <strong>blanc sur une vue aérienne sombre</strong>. Ce n'est pas un défaut d'affichage si elle change en passant d'un carrefour à l'autre — un halo blanc serait invisible sur un plan au trait, une couleur vive moins franche sur une photo.</p>
                <p><strong>Ces liens franchissent les fenêtres détachées, dans les deux sens.</strong> Le plan du carrefour posé sur un second écran réagit au survol du diagramme resté sur le premier, et réciproquement. Il en va de même du miroir du diagramme, du formulaire et des données Trafic : une fenêtre détachée n'est pas une copie figée, elle reste solidaire du reste.</p>
                <p><strong>Une flèche ne réagit que sur son tracé</strong>, avec quelques pixels de marge pour la viser facilement, quelles que soient sa taille et son orientation. Le carré vide qui l'entoure laisse la souris atteindre les flèches voisines : passer d'une flèche à l'autre déplace aussitôt la mise en évidence, même sur un plan dense. Il en va de même dans la fenêtre détachée et, avec la case <em>Signaux</em>, sur le feu dessiné. Là où deux flèches se croisent, celle du dessus répond.</p>
                <p><em>Si votre système est réglé sur « mouvement réduit », le halo reste affiché mais ne pulse pas.</em></p>
            </section>

            <section className="help-section">
                <h4>Image du carrefour</h4>
                <p><strong>Charger un fond de plan :</strong> Cliquez sur le bouton <em>Charger / Changer image</em> dans la zone Image du carrefour. Le menu propose trois sources : <strong>Parcourir…</strong> (sélectionner un fichier), <strong>Capture écran…</strong> (saisir une image de tout votre écran, une fenêtre ou un onglet — pratique pour récupérer une carte ou un plan affiché dans un autre logiciel) ou <strong>Coller (presse-papiers)…</strong>. Pour ne capturer qu'une <em>zone précise</em>, utilisez l'outil de capture de Windows (<strong>Win+Maj+S</strong>) qui permet de tracer un rectangle, puis choisissez <strong>Coller (presse-papiers)…</strong>. Capture écran et collage nécessitent un contexte sécurisé (localhost ou HTTPS). Dans tous les cas l'image suit le même traitement (optimisation, recadrage). Les formats de fichier acceptés sont les principaux formats web reconnus par votre navigateur :</p>
                <ul>
                    <li><strong>JPEG</strong> (.jpg, .jpeg) — recommandé pour les <em>photos aériennes</em> (Géoportail, Google Maps, cadastre, IGN, drones…) et les captures d'écran de logiciels CAO</li>
                    <li><strong>PNG</strong> (.png) — recommandé pour les <em>plans au trait, schémas, captures nettes</em> avec fond transparent ou blanc</li>
                    <li><strong>SVG</strong> (.svg) — vectoriel, idéal pour les <em>schémas exportés depuis AutoCAD, Illustrator</em> ou autres outils vectoriels (reste net à tout zoom)</li>
                    <li><strong>WebP, GIF, BMP, AVIF</strong> — également acceptés (formats web courants)</li>
                </ul>
                <p><strong>Optimisation automatique :</strong> à l'import, l'image est automatiquement redimensionnée et ré-encodée en WebP pour alléger le projet, sans dégrader la lisibilité du fond de plan. Un message en bas à droite confirme le gain obtenu (par exemple « 848 Ko → 279 Ko »). Les images <strong>SVG</strong> (vectorielles) sont conservées telles quelles. L'optimisation a lieu une seule fois, à l'import : l'image n'est pas re-compressée ensuite. Elle reste embarquée en base64 dans le projet sauvegardé ; l'image source sur votre disque n'est jamais modifiée.</p>
                <p>Note sur les formats non supportés : les fichiers <strong>TIFF / GeoTIFF</strong> (.tif), <strong>HEIC</strong> (photos iPhone) et autres formats spécialisés ne sont pas affichés par les navigateurs. Convertissez-les au préalable en JPEG ou PNG (la plupart des visionneuses d'images, ou un export depuis un SIG, savent le faire).</p>

                <p>Une fois l'image chargée, elle affiche les flèches des groupes de feux avec un code couleur dynamique :</p>
                <ul>
                    <li><strong>Survol du diagramme :</strong> En survolant le diagramme, les flèches changent de couleur selon la phase à l'instant survolé :
                        <ul>
                            <li><span style={{color: '#00cc00'}}>Vert</span> : Phase verte normale</li>
                            <li><span style={{color: '#00aa00'}}>Vert foncé</span> : Seconde lucarne active</li>
                            <li><span style={{color: '#ff9900'}}>Orange</span> : Phase orange/jaune</li>
                            <li><span style={{color: '#cc0000'}}>Rouge</span> : Phase rouge</li>
                        </ul>
                    </li>
                    <li><strong>Mode simulation :</strong> Les flèches suivent le temps de la simulation en cours</li>
                    <li><strong>Escamotage :</strong> Quand un escamotage est actif, la flèche du groupe cible passe à l'orange puis au rouge pendant la zone de coupure</li>
                    <li><strong>Mouvement supprimé :</strong> un groupe sans début ni fin de vert dans le diagramme du plan — un tourne-à-gauche écarté quand le trafic est faible, par exemple — n'affiche plus sa flèche ni son numéro sur le plan, y compris dans la fenêtre détachée. La flèche revient d'elle-même dès qu'un vert lui est rendu. En simulation, un groupe escamoté disparaît de la même façon. Le signal suit la même règle : en vue Signaux, le feu d'un groupe sans vert n'est pas dessiné.</li>
                    <li><strong>Déplacement au clavier :</strong> Sélectionnez une flèche en cliquant sur son tracé, puis utilisez les touches fléchées du clavier (gauche, droite, haut, bas) pour la déplacer point par point. Le focus doit être sur l'image du carrefour (ne fonctionne pas quand l'image est détachée).</li>
                    <li><strong>Glisser-déposer :</strong> Cliquez et maintenez sur le tracé d'une flèche pour la déplacer. La flèche suit le mouvement de la souris sans se recentrer sur le point de clic. Un clic à côté du tracé compte comme un clic sur l'image.</li>
                </ul>
                <p><strong>Cases Flèche et Signaux :</strong> « Flèche » affiche les flèches des groupes, avec leurs numéros et leurs noms. « Signaux » affiche à leur place un feu ISR pour chaque groupe dont le champ <em>Signal</em> du formulaire est renseigné, d'après les figures de l'ISR (livre 1, 6e partie). Les deux vues sont <strong>exclusives</strong> : cocher l'une décoche l'autre ; elles peuvent aussi rester toutes deux décochées. En vue Signaux, seuls les groupes qui ont un signal sont dessinés — un groupe sans signal disparaît — et les bulles de phasage ne changent pas. Le numéro de groupe passe au coin haut droit du feu. La case Signaux est grisée tant qu'aucun groupe n'a de signal renseigné.</p>
                <ul>
                    <li><strong>Couleur :</strong> Le feu suit l'état du groupe comme la flèche, au survol du diagramme comme en simulation. Un signal ne montre toutefois que ce qu'il possède : le piéton passe du vert au rouge sans jaune, et le signal R17 ou R18 reste blanc (barre verticale ou inclinée au vert, disque au jaune, barre horizontale au rouge).</li>
                    <li><strong>Jaune clignotant :</strong> Les signaux R15, R16, R19 et ceux dont le vert est remplacé par du jaune clignotant (R11j, R13bj, R13cj, R22j…) ne clignotent que pendant la lecture ; à l'arrêt, ils restent en jaune fixe. Hors du vert du groupe, les signaux R15, R16 et R19, qui n'ont qu'une lampe, sont éteints.</li>
                    <li><strong>Réglages :</strong> Tant que la case est cochée, les réglages sont grisés, pour tous les groupes : rotation, zoom, longueur, retour, groupe et suppression ne s'appliquent qu'aux flèches, et le double-clic ne tourne plus rien. Les noms des groupes sont masqués et leur case est grisée. Cochez Flèche pour retrouver les flèches et leurs réglages, avec les mêmes valeurs. Le signal reste à l'endroit et se déplace comme la flèche. Il prend la moitié du zoom de la flèche pour laisser voir le plan ; sur les traversées piétonnes et cycles, sa taille est fixe, à 0,8 sur ce même réglage.</li>
                </ul>

                <p>Le survol d'une flèche l'entoure d'un halo et met en évidence le groupe partout ailleurs — diagramme, formulaire, données Trafic. Voir <em><VoirSection titre="Survol et mise en relation" /></em>.</p>
            </section>

            <section className="help-section">
                <h4>Raccourcis clavier</h4>

                <p><strong>Projet</strong></p>
                <ul>
                    <li><strong>Ctrl+N :</strong> Nouveau projet (réinitialise l'application)</li>
                    <li><strong>Ctrl+O :</strong> Ouvrir un projet</li>
                    <li><strong>Ctrl+S :</strong> Enregistrer le projet</li>
                </ul>

                <p><strong>Édition</strong></p>
                <ul>
                    <li><strong>Ctrl+Z :</strong> Annuler la dernière action</li>
                    <li><strong>Ctrl+Y</strong> (ou <strong>Ctrl+Maj+Z</strong>) <strong>:</strong> Refaire la dernière action annulée</li>
                </ul>

                <p><strong>Diagramme</strong></p>
                <ul>
                    <li><strong>Alt+A :</strong> Pose ou retire un <em>aiguillage</em> sur un groupe. Cliquez d'abord sur l'étiquette du groupe, à gauche de sa ligne, pour lui donner le focus.</li>
                    <li><strong>Alt+E :</strong> Pose ou retire un <em>escamotage</em>, de la même façon. Les deux raccourcis fonctionnent en bascule : un second appui retire le marqueur.</li>
                </ul>

                <p><strong>Image du carrefour</strong></p>
                <ul>
                    <li><strong>Flèches directionnelles :</strong> Déplacent point par point la flèche sélectionnée sur l'image du carrefour (focus requis sur l'image)</li>
                </ul>

                <p><strong>Commentaires et Remarques</strong></p>
                <ul>
                    <li><strong>+</strong> et <strong>−</strong> : Colorent le texte sélectionné en vert ou en rouge (voir les sections <VoirSection titre="Commentaires" /> et <VoirSection titre="Remarques" />)</li>
                    <li><strong>▲</strong> et <strong>▼</strong> : Agrandissent ou réduisent le texte sélectionné dans les Remarques</li>
                </ul>

                <p><strong>Aide</strong></p>
                <ul>
                    <li><strong>Ctrl+F :</strong> Place le curseur dans la recherche de l'aide, quand celle-ci est ouverte</li>
                    <li><strong>Entrée</strong> / <strong>Maj+Entrée :</strong> Occurrence suivante / précédente</li>
                    <li><strong>Échap :</strong> Efface la recherche</li>
                </ul>

                <p><strong>Affichage</strong></p>
                <ul>
                    <li><strong>Ctrl + molette</strong> (ou <strong>Ctrl +</strong> / <strong>Ctrl −</strong>) <strong>:</strong> Zoom du navigateur — agrandit toute l'interface, textes et champs compris. S'applique indépendamment dans chaque fenêtre détachée. À ne pas confondre avec la <em>Dilatation du diagramme</em>, qui étire l'échelle des temps sans changer la taille des textes.</li>
                </ul>

                <p>L'élément actif au clavier est toujours signalé par un contour visible, dont la couleur suit le thème choisi dans <em><VoirMenu chemin="Mise en page → Options de contraste" /></em>.</p>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapitre 5 — Autres actions</h3>

            <section className="help-section">
                <h4>Lecture et Sauvegarde des projets</h4>
                <ul>
                    <li><strong>Sauvegarde automatique :</strong> Les données sont sauvegardées automatiquement dans le navigateur (local storage)</li>
                    <li><strong>Nouveau projet :</strong> Menu <VoirMenu chemin="Fichier → Nouveau projet" /> réinitialise l'application (actif uniquement si le projet a été modifié)</li>
                    <li><strong>Ouvrir un projet :</strong> Menu <VoirMenu chemin="Fichier → Ouvrir un projet" /> permet de charger un fichier JSON depuis le disque. Les répertoires récents sont proposés en sous-menu.</li>
                    <li><strong>Restaurer un projet récent :</strong> Menu <VoirMenu chemin="Fichier → Restaurer un projet récent…" /> recharge un projet sauvegardé automatiquement dans le navigateur. Le bouton <strong>i</strong> de la fenêtre rappelle qu'il s'agit des dernières versions enregistrées sur ce poste : vérifiez qu'un projet partagé n'a pas été modifié entre-temps par un autre utilisateur.</li>
                    <li><strong>Sauvegarder :</strong> Menu <VoirMenu chemin="Fichier → Sauvegarder" /> exporte le projet au format JSON sur le disque. Les répertoires récents sont proposés en sous-menu.</li>
                    <li><strong>Firefox, Safari et Brave :</strong> Ces navigateurs n'ont pas les fenêtres Ouvrir / Enregistrer de Chrome et Edge (Brave les désactive pour protéger la vie privée). <em>Ouvrir un projet</em> passe par le sélecteur de fichier classique, et <em>Sauvegarder</em> télécharge le fichier JSON sous le nom du projet, dans le dossier des téléchargements — sauf si le navigateur est réglé pour demander où enregistrer (Firefox : Paramètres → Général → Fichiers et applications ; Brave : Paramètres → Téléchargements). Les répertoires récents n'y sont pas proposés.</li>
                    <li><strong>Importer Excel :</strong> Menu <VoirMenu chemin="Fichier → Importer → Projet Excel..." /> charge les données depuis un fichier Excel (.xlsx). Les répertoires récents sont proposés en sous-menu.</li>
                </ul>
                <h5 style={{ marginTop: '15px', marginBottom: '10px', color: '#aaa' }}>Sécurité de la sauvegarde</h5>
                <p>L'application inclut des protections contre la perte de données :</p>
                <ul>
                    <li><strong>Validation des données :</strong> La sauvegarde est refusée si les groupes, plans de feux ou matrice de conflits sont vides</li>
                    <li><strong>Détection de corruption :</strong> Alerte si les données à sauvegarder semblent anormalement petites</li>
                    <li><strong>Backup automatique :</strong> Une copie de secours est créée avant d'écraser une sauvegarde existante</li>
                    <li><strong>Confirmation de sécurité :</strong> Demande de confirmation si la nouvelle sauvegarde est significativement plus petite que l'ancienne</li>
                    <li><strong>Gestion des erreurs :</strong> Messages d'erreur explicites en cas de problème (espace insuffisant, données invalides)</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Interopérabilité</h4>
                <p>Les menus <VoirMenu chemin="Fichier → Importer" /> et <VoirMenu chemin="Fichier → Exporter" /> portent l'axe d'évolution envisagé pour échanger des données de programmation de carrefours à feux avec d'autres systèmes, qu'ils soient propriétaires ou ouverts.</p>
                <p>L'objectif à terme est de faciliter la reprise et la restitution de plans de feux entre TraCflux et les principaux environnements du marché, afin d'éviter les ressaisies et de fluidifier le travail des traficiens. Cette capacité d'interopérabilité constitue un potentiel important de l'outil et un levier d'ouverture vers l'écosystème existant.</p>
                <p><em>Cette fonctionnalité n'est pas opérationnelle dans la présente version : elle est présentée à titre d'orientation produit.</em> Seule exception, à l'état d'ébauche : la reprise des projets DiagFeux, décrite dans <em><VoirSection titre="Import DiagFeux" /></em>.</p>
            </section>

            <section className="help-section">
                <h4>Liens externes</h4>
                <p>Menu <VoirMenu chemin="Fichier → Liens externes" /> permet de créer des raccourcis vers des fichiers ou URLs associés au projet :</p>
                <ul>
                    <li><strong>Ajouter un lien :</strong> Renseignez un nom et un chemin (fichier local ou URL)</li>
                    <li><strong>Format du chemin :</strong>
                        <ul>
                            <li>URL : <code>https://exemple.com</code></li>
                            <li>Fichier local : <code>C:\Documents\plan.pdf</code></li>
                        </ul>
                    </li>
                    <li><strong>Ouvrir un lien :</strong> Double-cliquez sur le lien pour l'ouvrir</li>
                    <li><strong>Fichiers PDF :</strong> S'ouvrent directement dans le navigateur (lecteur intégré)</li>
                    <li><strong>Sauvegarde :</strong> Les liens sont sauvegardés avec chaque projet (pas globalement)</li>
                </ul>
                <p><em>Note : Pour des raisons de sécurité, le navigateur ne peut pas lancer d'applications externes (Word, Excel). Ces fichiers seront proposés en téléchargement.</em></p>
            </section>

            <section className="help-section">
                <h4>Impression du dossier</h4>
                <p>Le menu <strong><VoirMenu chemin="Fichier → Imprimer le projet..." /></strong> ouvre un dialog de sélection des sections à inclure dans le dossier imprimé, et du format de page.</p>
                <AideFigure nom="dossier.webp" petite legende="La fenêtre d'impression du dossier : format de page et sections à inclure, plan de feu par plan de feu." />
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Format de page : paysage ou portrait</h5>
                <p>Le sélecteur se trouve en tête du dialog. Le <strong>paysage</strong> est la valeur par défaut : c'est lui qui donne au diagramme la largeur qu'exige un cycle long. Le <strong>portrait</strong> offre 190 mm utiles au lieu de 277, mais 240 mm de hauteur au lieu de 148 — plus favorable aux pages de tableaux. Le format retenu est mémorisé avec le projet.</p>
                <p>Le choix se fait sur la durée du cycle, par une règle simple. Chaque format a un <strong>cycle de référence</strong> : 120 secondes en paysage, 80 en portrait. En deçà de ce seuil, une seconde vaut toujours la même largeur, quel que soit le plan de feu — deux plans de durées différentes restent donc comparables à la règle. Au-delà, le diagramme est comprimé pour tenir dans la page.</p>
                <p>Autrement dit : un carrefour à cycle long veut le paysage, sous peine d'un diagramme tassé ; un carrefour à cycle court gagne au portrait, qui laisse plus de hauteur aux tableaux et à la matrice.</p>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Sélection des sections</h5>
                <p>Le dialog présente des cases à cocher organisées en deux niveaux :</p>
                <ul>
                    <li><strong>Sections globales</strong> (niveau principal) :
                        <ul>
                            <li><em>Image du carrefour :</em> Photo ou schéma du carrefour avec les flèches des groupes de feux</li>
                            <li><em>Numéros de GF :</em> Affiche les numéros des groupes de feux sur l'image (option disponible si l'image contient des flèches). Sur la page imprimée, la forme qui entoure le numéro dit la nature du courant : <strong>rectangle</strong> pour un flux véhicule, <strong>triangle</strong> pour une traversée piétonne, <strong>cercle</strong> pour une priorité piéton (courant PP), qui n'est ni l'un ni l'autre</li>
                            <li><em>Formulaire :</em> Tableau des groupes avec leurs paramètres (type, courant, durées)</li>
                            <li><em>Matrice de sécurité :</em> Matrice globale des temps de dégagement entre groupes de feux, tous plans de feux confondus</li>
                            <li><em>Matrice des temps interverts :</em> Matrice de dégagement entre groupes conflictuels pour le plan de feu actif</li>
                        </ul>
                    </li>
                    <li><strong>Sections par plan de feu</strong> (une ligne par PF) :
                        <ul>
                            <li>Chaque plan de feu dispose de sa propre case à cocher</li>
                            <li>Les PF validés sont signalés en vert et cochés par défaut ; les autres sont décochés</li>
                            <li>Cocher/décocher un PF active/désactive automatiquement ses sous-options</li>
                        </ul>
                    </li>
                    <li><strong>Sous-options par PF</strong> (indentées sous chaque PF) :
                        <ul>
                            <li><em>Commentaires :</em> Les commentaires des groupes du PF, une ligne « GF x : » par groupe commenté. Proposée seulement si le PF a des commentaires</li>
                            <li><em>Remarques :</em> Les remarques du PF, avec leurs sauts de ligne. Proposée seulement si le PF a des remarques</li>
                            <li><em>Sections vides :</em> Image du carrefour, Phasage bulle (instants tous à 0), Variables micro, Données de trafic et Réserve de capacité (jeu de trafic vide) restent dans la liste, mais grisées et décochées ; elles ne s'impriment pas. Commentaires et remarques s'impriment en texte simple, dans la police du dossier, sans couleur ni taille</li>
                            <li><em>Conditions de micro-régulation :</em> Tableau des actions de micro-régulation du PF</li>
                            <li><em>Variables micro :</em> Variables personnalisées de micro-régulation du PF</li>
                            <li><em>Phasage bulle :</em> Représentation graphique des phases du PF sous forme de bulles sur l'image du carrefour (disponible si l'image et les flèches existent)</li>
                            <li><em>Données de trafic et capacité :</em> Tableau des données trafic associées au PF</li>
                            <li><em>Réserve de capacité :</em> Capacité offerte, degré de saturation, réserve, attente et file moyennes, courant par courant</li>
                        </ul>
                    </li>
                    <li><strong>Scénarios</strong> (dernière case de la liste) :
                        <ul>
                            <li>Liste les <strong>scénarios enregistrés</strong> de chaque plan de feu, regroupés par plan, avec leur nombre d'actions et leur cycle simulé ; « Tout coché » et « Tout décoché », simples facilités de coche, n'y figurent pas</li>
                            <li>Chaque scénario est <strong>recalculé sur son plan</strong>, d'après sa version enregistrée — et non d'après les cases cochées à l'écran</li>
                            <li>À la première ouverture de cette boîte, le scénario choisi de chaque plan naît coché ; ensuite, tes choix s'enregistrent avec le projet. La case <em>Scénarios</em> coche ou décoche tout</li>
                            <li>Elle reste inerte tant qu'aucun scénario n'est enregistré dans l'onglet Simulation</li>
                            <li><em>Pour chaque scénario coché</em>, des options communes à tous :
                                <ul>
                                    <li><em>Diagramme simulé :</em> Titré du scénario, de son plan et de son cycle simulé, avec l'écart au cycle nominal</li>
                                    <li><em>Liste des actions :</em> Les actions que la simulation prend en compte, chacune avec sa coche ; les actions écartées restent visibles, en gris</li>
                                    <li><em>Liste des conflits :</em> Les conflits du diagramme simulé, escamotages cochés déduits</li>
                                    <li><em>Données de trafic et calcul de capacité :</em> Le tableau de l'écran, nourri des temps simulés, avec le jeu de trafic du plan</li>
                                    <li><em>Réserve de capacité :</em> Mêmes formules, groupes aux temps simulés ; les groupes qu'une action inhibe n'y affichent plus de capacité, comme dans le tableau de trafic</li>
                                </ul>
                            </li>
                            <li><em>Tableau comparatif des scénarios :</em> Une page par plan de feu, une ligne par scénario coché, la première rappelant le plan nominal — actions, cycle simulé, conflits, courant dimensionnant, degré de saturation et réserve, aux couleurs de la réserve de capacité</li>
                        </ul>
                    </li>
                </ul>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Organisation du document imprimé</h5>
                <p>Le dossier est structuré comme suit :</p>
                <ul>
                    <li><strong>Page de titre :</strong> Nom du carrefour</li>
                    <li><strong>Sections globales :</strong> Image du carrefour, formulaire, matrice de sécurité et matrice des temps interverts (si cochées)</li>
                    <li><strong>Pour chaque PF coché :</strong> Diagramme du plan de feu, suivi de ses conditions de micro-régulation, variables micro, phasage bulle, données de trafic/capacité et réserve de capacité (selon les sous-options cochées)</li>
                    <li><strong>Scénarios</strong> (s'il y en a de cochés) : À la suite de leur plan de feu — même si son diagramme est décoché — d'abord le tableau comparatif du plan, puis chaque scénario : diagramme simulé, actions, conflits, trafic et réserve selon les options</li>
                    <li><strong>Pied de page :</strong> « TraCflux » et le numéro de version, en bas à gauche de chaque page</li>
                </ul>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Paramètres d'impression recommandés</h5>
                <ul>
                    <li><strong>Couleur :</strong> Sélectionnez "Couleur" pour imprimer les barres du diagramme en couleur</li>
                    <li><strong>Marges :</strong> Sélectionnez "Minimum" ou "Aucune" pour maximiser l'espace</li>
                    <li><strong>Graphiques d'arrière-plan :</strong> Activez cette option pour imprimer les couleurs des barres de phase et le quadrillage</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Export en PNG</h4>
                <p>Le menu <strong><VoirMenu chemin="Fichier → Exporter en PNG" /></strong> propose un sous-menu permettant de capturer indépendamment sept vues de l'application :</p>
                <ul>
                    <li><strong>Formulaire :</strong> le tableau des groupes (nom, type, courant, durées, vert minimum) tel qu'affiché dans l'onglet Formulaire</li>
                    <li><strong>Diagramme :</strong> le diagramme temporel du plan de feu actif (sans les fenêtres latérales commentaires/remarques, qui sont masquées dans le PNG)</li>
                    <li><strong>Matrice interverts :</strong> la matrice des temps de dégagement, dans son intégralité (l'export ne dépend pas de la zone visible à l'écran si la matrice est plus large que la fenêtre)</li>
                    <li><strong>Conditions de micro-régulation :</strong> le tableau des actions du plan de feu actif</li>
                    <li><strong>Image du carrefour :</strong> la zone d'image seule, sans le bandeau de titre et sans les contrôles d'édition</li>
                    <li><strong>Capacité utilisée :</strong> le tableau de capacité avec un titre formaté « Capacité utilisée par groupe de feu — Diagramme &lt;PF&gt; / avec le trafic &lt;jeu actif&gt; » (en lieu et place du header d'édition normalement affiché)</li>
                    <li><strong>Phasage bulle :</strong> la représentation circulaire des phases du PF actif</li>
                </ul>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Conditions d'activation</h5>
                <p>Chaque entrée du sous-menu est <strong>cliquable uniquement si la vue correspondante est actuellement affichée à l'écran</strong>. Sinon elle est grisée et un tooltip explique quoi activer. Par exemple, « Capacité utilisée » n'est cliquable qu'en étant sur l'onglet Trafic ; « Phasage bulle » n'est cliquable qu'en mode Phasage bulle ; etc.</p>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Rendu du PNG</h5>
                <p>Quel que soit le thème actif dans l'application (Sombre, Sépia, Bleu nuit, etc.), <strong>le PNG est toujours généré en thème clair (noir sur fond blanc)</strong>. Justification : éviter les aplats de noir lors de l'impression sur papier (économie d'encre, lisibilité). La taille des polices est ajustée pour que le contenu rentre dans les colonnes proportionnelles d'origine.</p>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Téléchargement et presse-papiers</h5>
                <p>Au clic, le PNG est <strong>simultanément</strong> :</p>
                <ul>
                    <li>📥 <strong>Téléchargé</strong> dans votre dossier Téléchargements (nom : <code>{`{Projet}_{PF}_{Vue}_{date}.png`}</code>)</li>
                    <li>📋 <strong>Copié dans le presse-papiers</strong> — un simple <kbd>Ctrl+V</kbd> dans Word, PowerPoint, un mail ou tout outil graphique colle directement l'image sans passer par le fichier</li>
                </ul>
                <p>Un toast de confirmation indique le nom du fichier et le statut du presse-papiers. Si la copie dans le presse-papiers échoue (Safari, contexte HTTP non sécurisé, autorisation refusée), le téléchargement reste opérationnel et le toast le signale.</p>
            </section>

            <section className="help-section">
                <h4>Import DiagFeux</h4>
                <p>Le menu <strong><VoirMenu chemin="Fichier → Importer → Projet DiagFeux (.dfe)" /></strong> reprend une étude réalisée avec DiagFeux, le logiciel du CERTU (aujourd'hui Cerema), pour éviter de la ressaisir. Cette fonction reste une <strong>ébauche</strong> : elle n'a pas encore été confrontée à un vrai fichier <code>.dfe</code>. Le résultat est une base de reprise à vérifier, pas une conversion fidèle.</p>
                <ol>
                    <li><strong>Choisir le fichier.</strong> Une confirmation rappelle cette réserve et, si un projet est ouvert, qu'il sera remplacé : enregistrez-le avant.</li>
                    <li><strong>Lire les points à vérifier.</strong> Une fenêtre liste, à la fin de l'import, ce qui demande un contrôle ou n'a pas été repris.</li>
                    <li><strong>Contrôler le projet.</strong> Les décalages et les dégagements du fichier sont conservés tels quels : les conflits éventuels s'affichent dans TraCflux et restent à traiter.</li>
                </ol>
                <ul>
                    <li><strong>Repris :</strong> les groupes, avec leur type déduit du signal ; les plans de fonctionnement et leur cycle, chacun dans son onglet, jusqu'à 15, le scénario définitif étant affiché à l'ouverture ; les décalages et les durées de vert ; les matrices des temps interverts ; les propriétés du carrefour et les dates.</li>
                    <li><strong>Trafics :</strong> les volumes dont l'affectation à un groupe est certaine sont agrégés par groupe, sans compter deux fois un courant partagé. Les autres, notamment en mode tableur, sont conservés dans les commentaires du projet.</li>
                    <li><strong>Phasage :</strong> chaque groupe devient indépendant. Une ligne peut rester verte sur deux phases consécutives, y compris à cheval sur la fin du cycle. Les ouvertures disjointes, ou une présence sur toutes les phases, sont refusées lorsqu'elles ne peuvent pas être converties fidèlement.</li>
                    <li><strong>Verts minimaux :</strong> ils sont communs à tous les plans dans TraCflux. S'ils diffèrent entre scénarios, le maximum est retenu et les valeurs sources figurent dans les remarques des plans.</li>
                    <li><strong>Non repris :</strong> la géométrie (branches, voies, îlots, passages piétons, fond de plan). Chargez une image dans <em>Image du carrefour</em> et placez-y les flèches des groupes.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Import Excel</h4>
                <p>
                    L'application embarque un import Excel (<code>.xlsx</code>) capable de
                    charger en un seul geste la configuration complète d'un carrefour
                    (groupes, plans de feux, matrice de dégagement, données trafic).
                    Cet importeur est cependant <strong>conçu pour une structure de
                    fichier Excel précise</strong> — celle utilisée historiquement par
                    l'auteur pour ses propres projets. Il n'est pas exploitable tel
                    quel sur des fichiers Excel issus d'autres pratiques ou d'autres
                    outils : chaque organisation a ses propres conventions de feuilles,
                    de colonnes et de nommage.
                </p>
                <p>
                    Un <strong>import sur mesure reste possible</strong>, à condition de
                    réaliser un <strong>développement spécifique</strong> fondé sur la
                    connaissance exacte de la structure du fichier source. Cette piste
                    devient pertinente lors d'un <strong>basculement de parc</strong>
                    vers TraCflux, lorsque le volume de projets à reprendre rend la
                    ressaisie manuelle peu réaliste.
                </p>
                <p>
                    Le canal recommandé est alors le dépôt GitHub du projet : une issue
                    décrivant le besoin (volume de projets concernés, exemple de fichier
                    anonymisé, format des feuilles) permet de discuter ou de contribuer
                    un développement <em>open source</em>. Le format <code>.json</code>
                    natif de TraCflux sert de structure cible — la valeur ajoutée d'un
                    parseur consiste uniquement à bien lire votre format Excel source.
                </p>
                <p>
                    <strong>Sécurité — fichiers d'origine externe :</strong> n'importer que des
                    fichiers <code>.xlsx</code> d'origine connue (vos propres feuilles ou celles
                    de collègues identifiés). La bibliothèque de lecture utilisée (<code>xlsx</code>
                    / SheetJS) comporte deux vulnérabilités connues sans correctif diffusé sur le
                    registre npm officiel. Un fichier malveillant ouvert via l'import pourrait
                    perturber l'onglet du navigateur. Dans l'usage local mono-utilisateur de
                    TraCflux, le risque est faible (vecteur de type phishing) et aucun risque ne
                    pèse sur le système d'exploitation. La FAQ et le README détaillent la situation.
                </p>
                <h5 style={{ marginTop: '14px', marginBottom: '8px', color: '#aaa' }}>Structure attendue par l'importeur fourni</h5>
                <p>À titre informatif (un exemple, non un standard) :</p>
                <ul>
                    <li><strong>Feuille Formulaire :</strong> groupes de feux (nom, type, durées)</li>
                    <li><strong>Feuille PF :</strong> Diagramme et matrice de dégagement pour chaque plan de feux</li>
                    <li><strong>Feuille Trafic :</strong> Données de trafic par groupe — une colonne <em>X</em> pour le coefficient de voie (Coef), une colonne <em>Y</em> pour un premier jeu de données (nom porté par une cellule d'en-tête dédiée), et éventuellement une colonne <em>Z</em> pour un second jeu.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Authentification</h4>
                <p>L'application nécessite une connexion pour accéder aux fonctionnalités :</p>
                <ul>
                    <li><strong>Premier utilisateur :</strong> Le premier compte créé devient automatiquement administrateur</li>
                    <li><strong>Niveaux de permissions :</strong></li>
                    <ul>
                        <li><em>Lecture seule :</em> Consultation uniquement (ouvrir, imprimer, onde verte)</li>
                        <li><em>Modification partielle :</em> Ouvrir, enregistrer, importer Excel, imprimer, dupliquer</li>
                        <li><em>Modification totale :</em> Toutes les fonctionnalités + gestion des utilisateurs</li>
                    </ul>
                    <li><strong>Gestion des utilisateurs :</strong> Menu "Utilisateurs" (admin uniquement) pour créer, modifier ou supprimer des comptes</li>
                    <li><strong>Import/Export :</strong> Possibilité d'exporter et importer la liste des utilisateurs en JSON</li>
                </ul>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapitre 6 — Aide à la conception et à l'optimisation</h3>

            <section id="help-atelier-assistant" className="help-section">
                <h4>Atelier : construire un carrefour avec l'assistant</h4>
                <p>Cet atelier suit l'ordre réel d'une étude simple, du projet vierge au dossier imprimé. Comptez une demi-heure de lecture, ou une heure en manipulant. Gardez le <strong>carrefour exemple</strong> ouvert à côté pour comparer.</p>
                <ol>
                    <li><strong>Créer le projet et décrire les groupes.</strong> <VoirMenu chemin="Fichier → Nouveau projet" />, puis onglet <em>Formulaire</em> : nom, type, signal, courant, mini et jaune. Pour un bus, renseignez son <strong>code trajet</strong> dans DA (T0, T1…) : c'est lui qui ouvrira le point de repos bus. <em>À voir :</em> les groupes encore vides sont ignorés par l'analyse ; la matrice vide, elle, est signalée.</li>
                    <li><strong>Saisir les trafics.</strong> Onglet <em>Trafic</em> : volumes du jeu actif et coefficients de voie. <em>À voir :</em> la capacité utilisée se dessine, un courant saturé passe au noir.</li>
                    <li><strong>Remplir la matrice.</strong> Onglet <em>Matrice</em> : temps interverts des paires antagonistes. Une case manquante ou une asymétrie est signalée. <em>À voir :</em> plus aucun fond rouge dans le diagramme.</li>
                    <li><strong>Ouvrir l'assistant.</strong> <VoirMenu chemin="Diagramme → Assistant conception..." />, actif si type, mini et jaune sont renseignés sur 80 % des groupes et si la matrice l'est (voir « <VoirSection titre="Assistant conception" /> »). Choisissez le nombre de phases et le groupe déterminant de chacune ; lisez la capacité utilisée et les dégagements proposés.</li>
                    <li><strong>Valider le cycle.</strong> <em>Valider</em> dans le chapitre <em>Durée de cycle</em> inscrit toute la répartition : débuts et verts des déterminants, puis groupes associés. Invalider le chapitre restitue le diagramme d'origine.</li>
                    <li><strong>Groupes associés, puis points de repos bus.</strong> Validez les groupes associés proposés, puis le chapitre <em>Points de repos bus</em> : un repos par groupe à code trajet, description « attente bus théorique maxi 10 secondes », condition indicée d'après le DA (T1 → DA1, TMAB1). <em>À voir :</em> la bande de repos, et le rouge du contrôle de flot prolongé pendant l'attente.</li>
                    <li><strong>Lire les propositions de micro-régulation.</strong> Adaptatifs, fermetures, repos : appliquez-les, puis adaptez chaque condition à la détection réelle. <em>À voir :</em> le résultat dans l'onglet <em>Simulation</em>, et les flèches de l'image du carrefour.</li>
                    <li><strong>Contrôler et imprimer.</strong> <VoirMenu chemin="Diagramme → Analyse du diagramme..." /> : règles non respectées d'abord, puis recommandations et suggestions. Corrigez, puis <VoirMenu chemin="Fichier → Imprimer le projet..." />.</li>
                </ol>
                <p><strong>Ce que l'atelier ne remplace pas.</strong> Les données d'entrée restent les vôtres ; l'assistant propose, il ne certifie pas. Le phasage, la priorité bus, la coordination et la connaissance du site restent au concepteur ; l'analyse du diagramme est un contrôle, pas une validation réglementaire.</p>
            </section>

            <section id="help-demarche" className="help-section">
                <h4>Démarche conseillée sur un nouveau carrefour</h4>
                <p>L'application est structurée pour suivre une démarche progressive. Voici une séquence qui fonctionne bien :</p>
                <ol>
                    <li><strong>Décrire les groupes de feux</strong> dans le formulaire (onglet <em>Formulaire</em>) : nom, type (véhicules, bus, piéton, cycle…), signal, courant et durée de vert minimale. Pour un service de bus, renseignez aussi son <strong>code trajet</strong> dans la colonne <em>DA</em> (T0, T1…) : il identifie la ligne et ouvre le point de repos bus de l'assistant.</li>
                    <li><strong>Renseigner la matrice des temps interverts</strong> : les temps de dégagement requis entre groupes conflictuels. Une matrice non symétrique ou des cases manquantes sont signalées (fond orange).</li>
                    <li><strong>Construire le PF1</strong>, le plan de feux de référence (fonctionnement nominal en heure creuse, par exemple) : ajustez offsets et durées de vert dans le diagramme. L'<em>assistant de conception de diagramme</em> (voir « <VoirSection titre="Assistant conception" /> ») peut en proposer une première version à partir des trafics : groupes déterminants, cycle, verts, puis groupes associés. Validez ensuite son chapitre <em>Points de repos bus</em> pour chaque groupe à code trajet. L'application contrôle en temps réel que les interverts sont respectés (fond rouge en cas de conflit).</li>
                    <li><strong>Vérifier les conflits restants</strong> : la liste sous la matrice indique les paires en violation. Au survol d'une case rouge, une infobulle décrit le problème (recouvrement de verts ou délai insuffisant).</li>
                    <li><strong>Décliner les autres PF</strong> (HPM, HPS, HC, HN, variantes priorité bus…) à partir du PF1 : les différences sont colorées (rouge = augmenté, vert = réduit) et explicitées par infobulle au survol, ce qui rend immédiatement visible ce qui change d'un plan à l'autre.</li>
                    <li><strong>Affiner</strong> : conditions de micro-régulation et scénarios testés en simulation, données trafic, onde verte si plusieurs carrefours sont coordonnés.</li>
                </ol>
                <p>Vous pouvez à tout moment ouvrir le <strong>projet exemple</strong> depuis l'écran d'accueil pour comparer avec un carrefour déjà entièrement renseigné.</p>
            </section>

            <section className="help-section">
                <h4>Simulation</h4>
                <p>L'onglet Simulation permet de tester l'effet des actions de micro-régulation sur le diagramme, <strong>sans modifier le projet original</strong>. Vous cochez les actions à activer, le diagramme se redessine avec le cycle simulé, et vous visualisez conflits et décalages. Décocher les cases revient instantanément à l'état initial.</p>
                <AideFigure nom="simulation.webp" reduite legende="L'onglet Simulation : scénario choisi et actions du plan, à cocher pour voir leur effet." />
                <p><strong>Les actions se combinent :</strong> chacune s'applique au cycle déjà transformé par les précédentes. Un point de repos décale la suite pour tous les groupes, un adaptatif partiel seulement pour les groupes de sa plage. Une action dont la zone chevauche la fin du cycle (de 102 à 8 s sur un cycle de 120 s, par exemple) est prise en compte de part et d'autre. Le vert escamotable est barré d'un <strong>bandeau hachuré</strong> sur sa moitié basse, le vert restant visible au-dessus ; l'escamotage coché le fait disparaître. Survoler une action dans la liste allume ses flèches dans l'image du carrefour.</p>
                <p><strong>Un scénario</strong> est une combinaison d'actions cochées, sous un titre. Chaque <strong>plan de feu</strong> peut en porter plusieurs : ils sont enregistrés avec le projet et se retrouvent à la réouverture. La liste <em>Scénario</em>, en tête du panneau, propose dans l'ordre les deux scénarios fixes <em>Tout coché</em> et <em>Tout décoché</em>, les scénarios du plan (par ordre alphabétique, avec leur nombre d'actions), puis <em>+ Nouveau scénario…</em>, qui demande un titre et retient les cases cochées à cet instant. Les scénarios fixes ne se modifient ni ne se suppriment, et leurs titres sont réservés : des cases changées à partir de l'un d'eux s'enregistrent sous un nouveau scénario. Le titre du scénario choisi titre la section correspondante du dossier imprimé.</p>
                <p>Cocher ou décocher une action ne modifie pas le scénario enregistré : un <strong>●</strong> orange signale l'écart, et le bouton <em>Enregistrer…</em> le met à jour. Dans sa fenêtre, changer le titre propose de <em>Renommer</em> le scénario ou d'en <em>Créer une copie</em>. <em>Supprimer…</em> retire le scénario de la liste, après confirmation, en laissant les cases cochées. Ouvrir un scénario alors que le ● est affiché demande quoi faire des modifications : <em>Annuler</em> reste sur le scénario modifié sans rien perdre, <em>Abandonner</em> ouvre le scénario demandé en oubliant les modifications, <em>Enregistrer</em> les garde avant de l'ouvrir. Rechoisir le scénario modifié lui-même permet ainsi de revenir à sa version enregistrée.</p>
                <p><strong>Actions sans case individuelle :</strong> début et fin de bande passante, priorité piétons, signal d'aide à la conduite, synchro BTS, Instant Co et flèche d'anticipation n'apparaissent pas dans la liste du panneau et « Tout coché » ne les sélectionne pas. La synchro BTS intervient dans la compensation uniquement lorsque l'option dédiée est cochée. Les flèches Synchro BTS et Instant Co restent dessinées sur le diagramme simulé, à leur instant saisi, sauf les synchros BTS remplacées par une attente de compensation.</p>
                <ul>
                    <li><strong>Actions cochables :</strong> Chaque action définie dans les conditions de micro-régulation peut être cochée individuellement. Le diagramme se met à jour en temps réel pour visualiser l'effet combiné des actions sélectionnées.</li>
                    <li><strong>Ordre de traitement :</strong> Les actions sont traitées dans l'ordre suivant : Point de repos → Ouverture anticipée → Fermeture anticipée → Escamotage (groupe) → Adaptatif vertical → Escamotage de phase. Chaque action s'applique sur le diagramme virtuel résultant des actions précédentes.</li>
                    <li><strong>Compenser les contractions à la synchro BTS :</strong> cette option, proposée uniquement si le plan comporte une synchro BTS avec un instant valide et décochée par défaut, permet de simuler le maintien de la coordination entre plusieurs carrefours, notamment dans une onde verte. Un adaptatif vertical ou un escamotage de phase peut raccourcir le cycle et avancer le retour des phases suivantes. Lorsque l'option est cochée, la prochaine synchro BTS sert de point de repos : une attente restitue le temps réellement retranché avant cette synchro pour retrouver son rendez-vous temporel. Par exemple, un cycle de 90 s contracté de 8 s retrouve 90 s grâce à une attente de 8 s. Le diagramme matérialise cette attente par une bande qui remplace les flèches et l'abréviation de la synchro compensée. Sa durée est accessible au survol ; la durée du cycle reste affichée en tête du panneau, sans ajouter de ligne ni déplacer les cases à cocher.</li>
                    <li><strong>Plusieurs contractions ou synchros BTS :</strong> l'attente cumule les contractions réellement effectuées depuis la précédente synchro BTS, ou depuis le début du cycle pour la première. Les zones qui se chevauchent ne sont comptées qu'une fois ; une contraction déjà compensée ne l'est pas à nouveau. Un adaptatif limité à une plage de groupes, qui ne réduit pas la durée globale du cycle, ne crée pas d'attente globale. Les contractions situées après la dernière synchro ne sont pas compensées par celle-ci : la durée du cycle n'est maintenue que si toutes ses réductions sont compensées.</li>
                    <li><strong>Portée pour la coordination :</strong> cette option conserve le rendez-vous de synchronisation du plan simulé ; elle ne calcule ni les décalages entre carrefours ni les bandes passantes d'une onde verte. Les durées de cycle communes, les décalages et les temps de parcours restent à vérifier dans l'étude de coordination. Les points de repos explicites conservent leur propre durée, qui s'ajoute au cycle. Ce réglage de session est indépendant des cases enregistrées dans les scénarios et repart décoché à la réouverture de l'application. Décochée, l'option laisse les contractions raccourcir le cycle comme auparavant.</li>
                    <li><strong>Contractions cumulatives :</strong> L'Adaptatif vertical et l'Escamotage de phase contractent le diagramme. Les contractions s'ajustent aux contractions précédentes pour éviter les doubles déductions.</li>
                    <li><strong>Point de repos :</strong> Cocher un Point de repos à l'instant <em>t</em> fige le cycle le temps indiqué dans sa Description, le nombre accolé à « maxi » — « attente maxi 15 secondes », « maxi 15'' » ou « 15'' max » figent 15 s —, 30 s au plus, 10 s si la Description n'en dit rien : la durée du cycle s'allonge d'autant, les barres des contrôles de flot prolongent la zone tenue à <em>t</em> (un rouge tenu va jusqu'au-delà de FIN) et leurs flèches restent dans cet état — rouge fixe, sans clignotement — pendant l'attente, les groupes dont le vert traverse <em>t</em> sont étirés (ils restent verts pendant le freeze), les actions et groupes situés après <em>t</em> sont décalés vers la droite. Plusieurs Points de repos sont cumulables. Un Point de repos est automatiquement <em>inhibé</em> s'il tombe à l'intérieur d'une zone Adaptatif vertical ou Escamotage de phase sélectionnée. Visuellement, une bande grise hachurée libellée « Repos » signale l'emplacement de chaque Point de repos sur la timeline.</li>
                    <li><strong>Curseur de lecture et actions cochées :</strong> Cocher ou décocher une action pendant le déroulé ne l'interrompt pas, et le curseur reste au même instant du cycle d'origine. Après l'endroit concerné, il avance quand on ajoute un Point de repos ou rétablit une zone (Escamotage de phase, Adaptatif vertical décochés) et recule quand on retire un repos ou une zone ; avant, il ne bouge pas ; dans une zone retirée ou un repos décoché, il se place à son début. Un Adaptatif vertical avec plage ne change pas la durée du cycle : le curseur ne bouge pas.</li>
                    <li><strong>Fermeture anticipée et Action GF (ou glissements) :</strong> Lorsqu'une fermeture anticipée pointe sur la fin du vert d'un groupe cible (Action GF), la fin de ce vert est réduite. Si elle pointe sur le début, le début est avancé — on parle alors de <em>glissement</em>. La durée effective tient compte du chevauchement avec les zones AV/EP.</li>
                    <li><strong>Champs DA, Déb, Fin verrouillés :</strong> Lors d'une simulation active, les champs DA, Déb et Fin de la sidebar du diagramme sont désactivés (grisés, non cliquables). Les valeurs affichées sont calculées par la simulation et ne reflètent plus une saisie utilisateur — les modifier n'aurait pas de sens. La désactivation est levée dès qu'aucune action n'est cochée dans le panneau Simulation.</li>
                    <li><strong>Actions grisées :</strong> Les actions dont la plage [Déb, Fin] tombe entièrement dans une zone supprimée (AV ou EP) sont affichées en grisé dans la liste.</li>
                    <li><strong>Conflits simulés :</strong> Le tableau des conflits se met à jour selon les temps de vert simulés. Les groupes réduits à un vert nul sont exclus des conflits. Le survol d'un conflit affiche une flèche rouge pointillée dans le diagramme depuis les positions simulées.</li>
                    <li><strong>Données trafic :</strong> Les données V.Utile, Cap.U, Retard et File d'attente sont toujours affichées. Les valeurs inhibées par les actions cochées apparaissent en grisé.</li>
                    <li><strong>Tout coché / Tout décoché</strong> (en tête de la liste <em>Scénario</em>) : Scénarios fixes qui cochent ou décochent toutes les actions rejouées. Un plan sans scénario choisi affiche celui qui correspond à ses cases.</li>
                    <li><strong>Impression des scénarios :</strong> Les scénarios enregistrés de tous les plans de feu s'impriment dans le dossier (case <em>Scénarios</em>), que l'onglet Simulation soit ouvert ou non. Seule la version enregistrée s'imprime : enregistre tes modifications avant. Voir « <VoirSection titre="Impression du dossier" /> », plus bas.</li>
                    <li><strong>Choisir un scénario sans ouvrir l'onglet :</strong> le menu <strong><VoirMenu chemin="Diagramme → Scénarios" /></strong> liste les scénarios enregistrés de tous les plans de feu, plan par plan. Grisé tant qu'aucun plan n'en a enregistré, il ouvre sur un clic le scénario choisi : le plan de feu qui le porte devient actif et la simulation s'affiche. C'est le même choix que dans la liste <em>Scénario</em> de l'onglet Simulation ; un scénario modifié depuis son enregistrement propose d'abord de revenir à sa version enregistrée.</li>
                </ul>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Construire et justifier un scénario</h5>
                <p>Un scénario (« escamotage bus phase 1 », « priorité bus seule », « priorité bus + ouverture anticipée »…) est l'unité de travail pour proposer une évolution et la défendre devant un maître d'ouvrage. La démarche tient en six temps :</p>
                <ol>
                    <li><strong>Saisir les actions</strong> dans le tableau des conditions de micro-régulation du plan concerné. À ce stade, elles sont décrites mais inactives : le diagramme ne change pas.</li>
                    <li><strong>Ouvrir l'onglet Simulation et cocher une seule action.</strong> C'est la précaution qui fait gagner du temps : l'effet d'un escamotage seul se lit d'un coup d'œil, celui de quatre actions combinées se discute pendant une heure. Le diagramme passe en lecture seule et se redessine.</li>
                    <li><strong>Lire le cycle simulé</strong>, affiché en tête du diagramme avec son écart au cycle nominal, par exemple <code>122 s (−15 s)</code>. C'est souvent le premier argument : ce que l'action rend comme temps, et à qui.</li>
                    <li><strong>Vérifier les conflits</strong> listés sous les actions. Un escamotage coché prend en charge le dégagement du couple de groupes qu'il nomme : ce conflit-là disparaît de la liste, ce qui est normal. Les autres sont à traiter.</li>
                    <li><strong>Mesurer l'effet sur la capacité</strong> dans le tableau des données de trafic, sous le panneau : les groupes dont une action supprime le vert (escamotage de phase, fermeture anticipée, adaptatif vertical) n'affichent plus de capacité. Le jeu de trafic affiché (pointe du matin, du soir…) se choisit dans ce tableau. Le menu <em><VoirMenu chemin="Diagramme → Capacité des plans de feu" /></em> met côte à côte plans de feu et scénarios, à trafic égal si vous le demandez.</li>
                    <li><strong>Enregistrer le scénario</strong> depuis la liste <em>Scénario</em>, sous un nom parlant, puis recommencer pour chaque variante.</li>
                </ol>
                <p><strong>Le livrable :</strong> dans <em><VoirMenu chemin="Fichier → Imprimer le projet…" /></em>, la case <em>Scénarios</em> liste les scénarios enregistrés de chaque plan, à cocher un par un. Pour chaque plan, un tableau comparatif met les scénarios cochés côte à côte, le plan nominal en première ligne : actions, cycle simulé, conflits, courant dimensionnant, degré de saturation et réserve. Suit chaque scénario : son diagramme recalculé, titré de son nom et de son cycle simulé, avec au choix la liste des actions (celles écartées restant visibles en gris), les conflits, les données de trafic et la réserve de capacité. De quoi montrer ce qui a été retenu, ce qui a été écarté et ce que cela change. L'impression se prépare dans un onglet à part : l'application reste utilisable pendant que la boîte d'impression est ouverte.</p>
            </section>

            <section className="help-section">
                <h4>Assistant conception</h4>
                <p>L'<strong>assistant de conception de diagramme</strong> sert à <strong>dégrossir rapidement un plan de feux</strong> à partir des trafics. En quelques minutes, il pose une base cohérente et chiffrée — chemin critique, durée de cycle, répartition des verts, placement des groupes, premières conditions de micro-régulation — que l'on affine ensuite plutôt que de partir d'une page blanche. Le menu <strong><VoirMenu chemin="Diagramme → Nouveau plan de feu…" /></strong> crée un plan vierge (verts, débuts et fins vides, sans micro-régulation) et invite à lui associer un jeu de trafic, ou à en saisir un dans l'onglet <em>Trafic</em>.</p>
                <AideFigure nom="assistant.webp" legende="L'assistant conception : groupes déterminants, capacité prévue, cycle proposé et chapitres de micro-régulation." />
                <p>Sur le carrefour du TD « croix avec couloir bus d'approche », l'assistant produit en un clic un diagramme complet, <strong>sans aucun conflit</strong> avec la matrice. Les groupes sans vert n'étant pas comptés dans les conflits, un plan en cours de construction n'est pas couvert d'alertes. Ce qu'il apporte surtout : <strong>la rigueur et le temps</strong>. Les calculs fastidieux et les vérifications mécaniques sont faits, chaque proposition est justifiée, et l'on peut consacrer son énergie aux vrais choix de conception.</p>
                <p>Le menu <strong><VoirMenu chemin="Diagramme → Assistant conception…" /></strong> (disponible dès que le plan de feu affiché a du trafic dans son jeu de données) calcule une durée de cycle par la <strong>méthode de Webster</strong>.</p>
                <ul>
                    <li><strong>Phasage :</strong> choisissez le nombre de phases (2 à 6), puis, dans l'ordre du cycle, le <strong>groupe déterminant</strong> de chaque phase : son courant le plus chargé.</li>
                    <li><strong>Chemin critique proposé :</strong> si le diagramme est déjà renseigné (et qu'aucun phasage n'est enregistré pour le plan), le tableau est pré-rempli : phases lues sur le diagramme, groupe à la plus forte capacité utilisée dans chaque phase (pour une phase de piétons, la traversée la plus défavorable) et dégagements effectifs entre phases. Un vert piéton ou cycliste est rattaché à la phase qu'il recouvre le plus, même s'il est plus long qu'elle : c'est le recouvrement avec les verts de la phase qui compte, jamais son propre vert, sinon une traversée de 19 s accompagnant une phase de 10 s deviendrait une phase à part avec un déterminant sans trafic. C'est une règle générale, pas une certitude : vérifiez et corrigez si besoin. Le bouton <em>Relire le diagramme</em> refait la détection.</li>
                    <li><strong>Dégagements :</strong> le dégagement d'une phase vers la suivante est proposé par la matrice des temps interverts, du déterminant d'une phase vers celui de la suivante. Il reste modifiable : le dégagement le plus contraignant peut venir d'un autre groupe de la phase. Une case vide de la matrice est signalée en orange.</li>
                    <li><strong>Résultat :</strong> y = trafic / (1 800 × coefficient de voie) pour chaque phase, Y = Σ y, temps perdu L = Σ dégagements ; cycle minimal L / (1 − Y), cycle optimal de Webster (1,5 L + 5) / (1 − Y), cycle tenant un taux de saturation visé (85 % par défaut), et verts proposés par phase, proportionnels aux y et jamais sous le vert minimum. Une alerte s'affiche quand Y atteint 0,9 : le carrefour est saturé.</li>
                    <li><strong>Cycle proposé :</strong> le plus grand de deux cycles, celui de Webster et celui qui garde chaque déterminant sous le <em>taux de saturation visé</em> (85 % par défaut), arrondi à la dizaine supérieure (65,6 s donne 70 s). Webster optimise le retard mais peut laisser une phase au-dessus du seuil quand Y est élevé ; c'est alors le cycle de saturation qui est proposé, et la fenêtre le dit. Si les verts minimaux mangent la répartition et laissent encore un déterminant au-dessus du seuil, le cycle s'allonge de dix en dix. Les verts proposés sont calculés sur ce cycle, et la colonne <em>Cap. U prévue</em> montre la capacité obtenue avec ces verts — la valeur du diagramme actuel reste en infobulle, pour mesurer le chemin parcouru.</li>
                    <li><strong>Chapitres repliables :</strong> la fenêtre est découpée en chapitres — phases et groupes déterminants, durée de cycle, groupes associés, adaptatifs verticaux, fermetures anticipées, points de repos bus. À l'ouverture, seul le tableau des groupes déterminants est déployé ; les autres chapitres sont repliés, et chaque titre garde le résumé de ses valeurs (phases et déterminants, cycle proposé, zones AV et FA, repos…). Un clic sur le titre déploie ou réduit le chapitre.</li>
                    <li><strong>Fenêtre détachée :</strong> l'assistant s'ouvre dans sa propre fenêtre, comme les panneaux détachés : on la pose sur un autre écran pour garder tout l'espace du diagramme, et sa position est retenue d'une ouverture à l'autre. Si le navigateur bloque les fenêtres détachées, elle s'affiche dans la page, sans assombrir l'application.</li>
                    <li><strong>Diagramme pré-rempli :</strong> un groupe déterminant sans vert (Déb et Fin vides) est placé à la position proposée dès que le calcul est complet, si la phase tient dans le cycle du plan. Les groupes déjà réglés ne sont pas modifiés, sauf s’ils débordent le nouveau cycle (début + vert) : ils sont alors replacés à la position proposée.</li>
                    <li><strong>Boutons :</strong> <em>Appliquer le cycle</em> règle la durée du cycle du plan, inscrit la répartition calculée (chaque groupe déterminant reçoit son début et son vert proposés), place les groupes associés marqués « avec le cycle », puis inscrit les adaptatifs verticaux proposés (invalider le chapitre restitue le diagramme d'origine) ; <em>Enregistrer le phasage</em>, placé juste à droite du taux de saturation visé, garde les groupes déterminants et les dégagements avec le plan de feu — grisé tant que chaque phase n'a pas son déterminant, puis affiché « Phasage enregistré » jusqu'à la prochaine modification d'une phase, d'un dégagement ou du taux. Avec la case <em>Modifier ou pré-remplir le phasage bulle</em> cochée, les deux boutons règlent aussi le phasage bulle : une bulle par phase, au milieu du vert de son déterminant.</li>
                    <li><strong>Groupes associés :</strong> une fois les déterminants placés, la fenêtre propose la phase et les Déb–Fin des autres groupes, avec la <strong>source</strong> de chaque déduction, en badge : <em>Matrice</em> (le groupe rejoint la phase dont le déterminant ne lui est pas antagoniste ; il ouvre au plus tôt et ferme au plus tard que permettent les dégagements, vert le plus long permis), sinon <em>Même voie</em> (libellé commun avec un déterminant, par exemple « Av. du Parc nord » et « sud »), sinon <em>Flèche opposée</em> (sens opposé à celui d'un déterminant sur l'image du carrefour). Quand le groupe a déjà ses Déb–Fin dans le diagramme, ses valeurs portent le badge <em>Saisi</em> : c'est la saisie qui fait foi, et la déduction affichée à côté n'est plus qu'une explication, en retrait. La colonne <em>Placement</em> donne l'état, en couleur : <em>déjà réglé</em> (vert : valeurs du diagramme conformes à la proposition), <em>à mettre à jour</em> (ambre : valeurs du diagramme différentes de la proposition, le bouton <em>Mettre à jour</em> clignote), <em>avec le cycle</em> (bleu : Déb–Fin vides, le groupe sera inscrit par <em>Appliquer le cycle</em>), <em>à la main</em> (orange : déduction incertaine, signalée « à vérifier », avec une <strong>case à cocher</strong> — cocher le groupe le place <strong>tout de suite</strong> avec ses Déb–Fin proposés, et le chapitre passe en validé ; invalider le chapitre rétablit l'état d'avant). Une case n'apparaît que si une plage Déb–Fin est proposée. Une légende sous le tableau rappelle ces couleurs et celles des sources.</li>
                    <li><strong>Adaptatifs verticaux (proposition) :</strong> sous les groupes associés, la fenêtre propose pour chaque phase une zone d'adaptatif vertical. La zone finit au plus tôt des fins de vert des groupes de la phase (contracter au-delà rapprocherait un groupe de son antagoniste suivant, au détriment des temps interverts) et ne contient aucun début ni fin de vert. Elle s'allonge tant que, sur le cycle contracté, chaque groupe à trafic reste sous le <em>taux de saturation visé</em> et chaque groupe raccourci garde son vert mini ; la colonne <em>Limité par</em> dit ce qui l'arrête. Le taux visé des zones est réglable à part : <strong>90 %</strong> par défaut, au-dessus des 85 % du calcul de cycle, puisqu'une phase ne se contracte que lorsque sa demande est servie. Deux calculs : <em>Itératif</em> (par défaut) — la contraction d'une phase redonne de la capacité aux autres, d'où jusqu'à 3 passages ; le taux visé n'est alors tenu que si toutes les zones se contractent ensemble (colonne <em>Cap. U zone seule</em>, en orange au-delà ; taux fourni à titre indicatif, car sur le principe, la demande a été satisfaite) ; <em>Prudent</em> — chaque zone est calculée seule, et le taux tient quelle que soit la combinaison. <em>Appliquer le cycle</em> inscrit les zones dans les conditions de micro-régulation, après le cycle et les groupes associés : une ligne « Adaptatif vertical » par zone, abréviation <em>AV</em> suivie du numéro de phase (AV1, AV2…), description « Contraction théorique », condition « Contraction si absence de demande sur … » à adapter à la détection réelle. Les AV1, AV2… d'un passage précédent sont remplacés ; les autres conditions ne sont pas touchées. Vérifiez le résultat dans l'onglet Simulation.</li>
                    <li><strong>Fermetures anticipées avec glissements (proposition) :</strong> sous les adaptatifs, la fenêtre repère les groupes voitures dont la capacité utilisée, au cycle proposé, est sous un seuil (81 % par défaut, réglable). Leur temps disponible est le vert moins le V.utile ; on en propose environ les deux tiers en fermeture anticipée, en fin de vert, sans passer sous le vert mini. Les groupes antagonistes qui ouvrent ensuite (tous types) et peuvent ouvrir plus tôt sans conflit intervert avec leurs autres antagonistes sont placés en <em>Action GF</em> (4 au plus) : la fermeture pointe sur leur début de vert, d'où un glissement. La colonne <em>Non retenus</em> dit quel groupe empêche les autres de glisser. Sans glissement possible, rien n'est proposé pour ce groupe. <em>Appliquer le cycle</em> inscrit ces fermetures dans les conditions de micro-régulation (FA1, FA2…, « Fermeture théorique », « Fermeture si absence de demande sur … »), en remplaçant celles d'un passage précédent. Une fermeture qui tombe dans une zone d'adaptatif vertical ne joue que lorsque celui-ci n'est pas contracté.</li>
                    <li><strong>Points de repos bus (proposition) :</strong> pour chaque groupe porteur d'un <strong>code trajet</strong> dans la colonne DA, un point de repos dans les 5 dernières secondes de son vert, à l'instant où le plus de groupes sont au vert (ils profitent tous de l'attente), le plus tard possible à égalité. <em>Appliquer le cycle</em> l'inscrit : abréviation « Att bus », description « attente bus théorique maxi 10 secondes » (la valeur de TMABx, qui fixe la durée du repos en simulation), condition « Attente quittée si TPPh_L<em>n</em> + DAx &gt; N + TMABx », N étant le temps passé dans la phase bus à l'instant du repos, moins 1. Le code trajet du groupe est conservé et sert d'indice aux variables : pour un code T1, la condition utilise DA1 et TMAB1 (et AVert1 lorsqu'elle y figure), et la variable micro « TMAB1 = 10 » est ajoutée si le plan ne l'a pas. Sans chiffre dans le code, x reste à remplacer. Seuls les repos « attente bus théorique » d'un passage précédent sont remplacés ; un repos écrit à la main n'est pas touché.</li>
                    <li><strong>Phasage bulle :</strong> une fois le diagramme saisi, le bouton <em>Initialiser depuis les groupes déterminants</em> du panneau de réglage du phasage bulle crée une bulle par phase, au milieu du vert de son groupe déterminant.</li>
                </ul>
                <AideFigure nom="phasage.webp" legende="Le cadre du phasage bulle : les groupes affichés, et les boutons Tout cocher et Tout décocher." />
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Ce que l'assistant laisse au concepteur</h5>
                <p>L'assistant est un <strong>excellent point de départ</strong>, pas une conception clé en main. Il est d'autant plus utile qu'on sait ce qu'il fait et ce qu'il laisse à l'utilisateur :</p>
                <ul>
                    <li><strong>Les données d'entrée :</strong> trafics, coefficients, verts minimaux et temps interverts sont les vôtres ; la qualité de la proposition suit celle des données.</li>
                    <li><strong>La vérification des déductions :</strong> chaque placement affiche sa source ; une déduction incertaine (nom ambigu, matrice muette) est signalée « à vérifier » et laissée à votre main plutôt que posée d'office.</li>
                    <li><strong>La portée du cycle de Webster :</strong> repère reconnu, il minimise le retard moyen des véhicules, mais ne tient pas compte à lui seul de l'attente des piétons, de la coordination avec les carrefours voisins ou d'une priorité accordée aux transports en commun.</li>
                    <li><strong>Le phasage :</strong> nombre et ordre des phases, traitement des tourne-à-gauche, place des piétons et des cycles.</li>
                    <li><strong>Les fonctionnements conditionnels :</strong> l'assistant dimensionne les zones d'adaptatif vertical, mais la condition de contraction (détection, demande, priorité bus) reste à rédiger ; seconde lucarne et escamotage se construisent ensuite sur la base posée.</li>
                    <li><strong>La connaissance du site :</strong> géométrie fine, visibilité, comportement des usagers, objectifs de la collectivité.</li>
                </ul>
                <p>L'élaboration d'un diagramme de feux est une <strong>discipline à part entière</strong> : arbitrer entre sécurité, capacité, temps d'attente, lisibilité pour l'usager et stratégie de déplacement demande une approche de <strong>traficien ou d'expert</strong>. L'assistant est pensé pour servir cette expertise : il dégrossit le sujet avec méthode, pour que le concepteur se concentre sur ce qui fait la qualité d'un plan de feux.</p>
            </section>

            <section className="help-section">
                <h4>Analyse du diagramme</h4>
                <p>Le menu <strong><VoirMenu chemin="Diagramme → Analyse du diagramme..." /></strong> ouvre une fenêtre qui <strong>relit le plan de feu actif</strong> et rassemble ce qu'il n'applique pas : durées, attentes, traversées piétonnes, matrice des temps interverts, signaux, image du carrefour et capacité. Elle ne juge pas à votre place et ne modifie rien : elle <strong>signale</strong>, vous <strong>décidez</strong>.</p>
                <AideFigure nom="analyse.webp" legende="L'analyse du plan PF_90 : règles non respectées, recommandations et points d'attention, suggestions." />
                <p>L'intérêt est de disposer, avant de livrer un dossier, d'un <strong>regard systématique</strong> sur le plan : les oublis de saisie, les incohérences entre la matrice et le diagramme et les réglages qui s'écartent des règles ou des bonnes pratiques ressortent sans qu'il faille les chercher. L'analyse ne produit pas de note ni de score : un carrefour n'est pas « bon » ou « mauvais » en soi, et un point signalé peut être un choix assumé.</p>
                <p>Les constats sont classés en trois familles, affichées dans cet ordre :</p>
                <ul>
                    <li><strong>Règles non respectées (rouge, en premier).</strong> Ce qui doit être corrigé : vert sous le minimum réglementaire, jaune hors norme, attente au-delà de 120 s, conflit de la matrice, symétrie de la matrice non respectée, case de matrice incohérente, R11 et R14 sur des flèches voisines (carrefour non conforme)… Ces points engagent la sécurité ou la validité réglementaire du plan.</li>
                    <li><strong>Recommandations et points d'attention (orange).</strong> Les recommandations du guide Certu que le plan n'applique pas (cycle court, refuge au-delà de 12 m, retard piéton) et les <em>points d'attention</em>, qui ne sont pas des fautes mais méritent un regard : capacité utilisée élevée, attente piétonne au-delà du seuil de tolérance, temps intervert faible, matrice vide.</li>
                    <li><strong>Suggestions (bleu).</strong> Des compléments utiles sans urgence : vert entre le minimum et la valeur rationnelle en capacité, vert très long, groupe sans flèche sur l'image, signal non renseigné, capacité utilisée qui devient importante.</li>
                </ul>
                <p>Les conflits d'un groupe marqué <em>aiguillage</em> ou <em>escamotage</em> ne sont pas signalés, comme dans la liste des conflits : le fonctionnement est géré par la micro-régulation.</p>
                <p><strong>Les groupes sans type ou sans vert sont ignorés.</strong> Un plan en cours de construction, ou un carrefour qui comporte des groupes non renseignés, ne déclenche donc aucune alerte à leur sujet ; un compteur en tête de fenêtre indique combien de groupes ont été écartés. Chaque constat cite ses groupes (GFx), la marche à suivre et sa source — article de l'ISR, page du guide Certu ou règle de conception.</p>
                <p><strong>Seuils réglables.</strong> Le menu <strong><VoirMenu chemin="Diagramme → Options → Réglage des seuils..." /></strong> permet de modifier les valeurs que l'analyse compare aux données : vert minimum et vert de confort, vert rationnel en capacité, vert piéton souhaité, vert long, attentes (dont l'attente piétonne maximale, 50 s par défaut), retard moyen piéton (30 s par défaut, alors que le guide Certu juge déjà 20 s anormalement long), cycle minimum, traversée sans refuge, seuils de capacité (85 et 100 %, file d'attente moyenne à 100 m) et seuils de tourne-à-gauche (stockage naturel à 100 uvp/h, protection à 150, trafic d'en face par voie, produit TàG × trafic d'en face). Ces valeurs sont enregistrées pour <strong>l'application entière</strong>, tous projets confondus ; elles ne modifient jamais le projet lui-même. Un bouton <em>Réinitialiser</em> rétablit les valeurs par défaut.</p>
                <p>La fenêtre s'ouvre <strong>détachée</strong>, déplaçable sur un autre écran, comme l'assistant de conception ; si le navigateur bloque les fenêtres détachées, ou sur un téléphone, elle s'affiche dans la page. Elle se recalcule à chaque modification du plan, sans avoir à la rouvrir.</p>
            </section>

            <section className="help-section">
                <h4>Capacité des plans de feu et scénarios</h4>
                <p>Le menu <strong><VoirMenu chemin="Diagramme → Capacité des plans de feu…" /></strong> (disponible dès qu'il existe au moins deux plans de feu) ouvre, dans une <strong>fenêtre déplaçable et non modale</strong> (qui peut rester ouverte pendant que vous travaillez, voire sur un second écran), un tableau comparatif du <strong>vert utile</strong> et de la <strong>capacité utilisée</strong> entre plusieurs PF. Objectif : repérer d'un coup d'œil quel programme absorbe le mieux le trafic et où chaque PF arrive à saturation.</p>
                <ul>
                    <li><strong>Plans de feu et scénarios :</strong> la liste déroulante propose les plans de feu à cocher et, en retrait sous chacun, ses scénarios enregistrés dans l'onglet Simulation. Un plan s'évalue à ses valeurs nominales ; un scénario, sur le diagramme simulé de ses actions (cycle simulé, verts recalculés). On peut ainsi aligner les programmes de la journée (pointe, heure creuse, nuit), plusieurs versions d'un diagramme, ou un plan et ses variantes de micro-régulation. Un plan dont le jeu de trafic est vide est grisé, ses scénarios aussi ; avec un jeu unique appliqué à tous, tous redeviennent disponibles.</li>
                    <li><strong>Jeu de données trafic :</strong> deux modes. <em>« Jeu associé à chaque PF »</em> — chaque PF utilise son propre jeu de trafic. <em>Un jeu unique</em> (HPM, HPS, HC…) — le même trafic est appliqué à tous les PF cochés, ce qui isole l'effet du plan à trafic égal. Les jeux sans aucune donnée saisie apparaissent grisés et ne sont pas sélectionnables.</li>
                    <li><strong>Lecture du tableau :</strong> une ligne par groupe de feu VL, une colonne par plan ou scénario affichant Trafic, V.Utile et Cap.U. La case <em>Afficher le V.Utile</em> masque ou rétablit la colonne V.Utile. Lorsque toutes les colonnes partagent le même trafic, une seule colonne Trafic est affichée au début pour éviter la répétition. La capacité utilisée est colorée selon les seuils habituels (vert &lt; 76 %, orange ≤ 85 %, rouge ≤ 100 %, noir &gt; 100 %).</li>
                    <li><strong>Valeurs nominales :</strong> chaque PF est évalué avec son propre vert et son propre cycle, sans les actions de micro-régulation — c'est le sens d'une comparaison entre programmes. Seules les secondes lucarnes comptent dans le vert, pour retrouver les valeurs du tableau Trafic.</li>
                    <li><strong>Dossier imprimé :</strong> la case <em>Capacité des plans de feu et scénarios</em> de <em><VoirMenu chemin="Fichier → Imprimer le projet…" /></em> ajoute le tableau en fin de dossier, tel que réglé dans cette fenêtre (plans, scénarios, jeu de trafic, V.Utile). Ces réglages sont enregistrés avec le projet.</li>
                    <li><strong>Exporter (PNG) :</strong> le bouton génère une image du tableau, la télécharge et la copie dans le presse-papiers, prête à coller dans un rapport ou un courriel (couleurs comprises).</li>
                </ul>
            </section>

            <h3 id="help-onde-verte" style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapitre 7 — Onde verte</h3>

            <section className="help-section">
                <h4>Présentation</h4>
                <p>L'onde verte permet de coordonner les feux de signalisation le long d'un axe routier afin d'offrir aux usagers une progression fluide sans arrêt aux feux successifs.</p>
                <p>Directement connectée aux plans de feux de vos carrefours, l'onde verte se construit et se met à jour en temps réel : modifiez un offset, changez de plan de feu ou ajustez une vitesse, et le diagramme espace-temps se redessine instantanément. Chaque carrefour ajouté récupère automatiquement ses données depuis le projet sauvegardé, garantissant une cohérence permanente entre vos diagrammes de feux et la coordination d'axe. La synchronisation, le changement de plan de feu global ou individuel, et la visualisation immédiate des bandes passantes font de cet outil un véritable assistant pour optimiser la fluidité de vos axes routiers.</p>
            </section>

            <section className="help-section">
                <h4>Par où commencer</h4>
                <p>La méthode la plus intuitive consiste à démarrer par le carrefour le plus <strong>au sud</strong> de l'axe puis à ajouter les suivants vers le nord. Les interdistances entre carrefours seront ensuite ajustées.</p>
                <p>Si l'on souhaite par la suite ajouter un carrefour situé plus au sud de l'onde verte, alors il y a la possibilité de saisir des distances <strong>négatives</strong>. Cela évite notamment la ressaisie de l'ensemble des interdistances entre les carrefours existants.</p>
            </section>

            <section className="help-section">
                <h4>Création d'une onde verte</h4>
                <ul>
                    <li><strong>Menu Fichier → Onde verte :</strong> Ouvre l'assistant de création</li>
                    <li><strong>Ajout de carrefours :</strong> Sélectionnez des projets sauvegardés et ajoutez-les à la liste (minimum 2 carrefours requis)</li>
                    <li><strong>Plan de feu :</strong> Pour chaque carrefour, choisissez le plan de feu (PF) à utiliser</li>
                    <li><strong>Groupes de feux :</strong> Assignez un groupe pour le sens montant (GF montant) et un pour le sens descendant (GF descendant)</li>
                    <li><strong>Distances :</strong> Renseignez la distance en mètres pour chaque sens. La distance du sens descendant est pré-remplie automatiquement (distance montant + 20 m)</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Interaction avec les plans de feux</h4>
                <p>L'onde verte est directement liée aux données des carrefours :</p>
                <ul>
                    <li><strong>Chargement des données :</strong> Les groupes, durées de vert, offsets et durées de cycle sont automatiquement extraits du plan de feu sélectionné pour chaque carrefour</li>
                    <li><strong>Changement de PF individuel :</strong> Dans le tableau des données saisies, modifiez le PF d'un carrefour pour voir instantanément l'effet sur le diagramme</li>
                    <li><strong>Changement de PF global :</strong> Le sélecteur en haut de page permet de basculer tous les carrefours sur un même plan de feu simultanément. Les paramètres (vitesses, offsets) sont sauvegardés et restaurés automatiquement pour chaque PF</li>
                    <li><strong>Synchronisation :</strong> Le bouton "Synchroniser" recharge les données de tous les carrefours depuis les projets sauvegardés, intégrant ainsi les modifications apportées aux diagrammes de feux</li>
                    <li><strong>Détection des conflits de cycle :</strong> Si un carrefour a un cycle différent des autres, sa ligne est surlignée en rouge dans le tableau</li>
                    <li><strong>Actions prises en compte :</strong> Les secondes lucarnes et ouvertures anticipées définies dans les conditions de micro-régulation sont affichées sur le diagramme de l'onde verte</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Diagramme espace-temps</h4>
                <p>Le diagramme représente les phases de vert de chaque carrefour en fonction du temps (axe horizontal) et de la distance (axe vertical) :</p>
                <ul>
                    <li><strong>Barres vertes :</strong> Phases de vert du groupe montant, positionnées à la distance du GF montant</li>
                    <li><strong>Barres orange :</strong> Phases de vert du groupe descendant, positionnées à la distance du GF descendant</li>
                    <li><strong>Lignes de vitesse (tirets) :</strong> Représentent la progression des véhicules :
                        <ul>
                            <li><span style={{color: '#4CAF50'}}>Vert</span> : Sens montant (bas vers haut)</li>
                            <li><span style={{color: '#FF9800'}}>Orange</span> : Sens descendant (haut vers bas)</li>
                        </ul>
                    </li>
                    <li><strong>Bandes passantes :</strong> Zones colorées semi-transparentes montrant la fenêtre temporelle où les véhicules peuvent traverser tous les carrefours sans s'arrêter. La largeur en secondes est affichée dans la légende</li>
                    <li><strong>Affichage multi-cycles :</strong> Choisissez d'afficher 2 ou 3 cycles pour une meilleure visibilité de la coordination</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Contrôles interactifs</h4>
                <ul>
                    <li><strong>Vitesses :</strong> Ajustez les vitesses montante et descendante (10 à 130 km/h) pour modifier l'inclinaison des lignes de vitesse et le calcul des bandes passantes</li>
                    <li><strong>Glisser les lignes de vitesse :</strong> Cliquez et glissez horizontalement une ligne de vitesse pour ajuster l'offset en secondes. L'épaisseur de la ligne augmente pendant le glissement</li>
                    <li><strong>Zoom X :</strong> Curseur de 3 à 20 pixels/seconde pour ajuster l'échelle temporelle</li>
                    <li><strong>Zoom Y :</strong> Curseur de 0.5 à 3 pixels/mètre pour ajuster l'échelle des distances</li>
                    <li><strong>Lignes de vitesse :</strong> Case à cocher pour afficher ou masquer les lignes guides</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Tableau des données saisies</h4>
                <ul>
                    <li><strong>Ordre :</strong> Réorganisez les carrefours avec les boutons ↑ et ↓</li>
                    <li><strong>Carrefour :</strong> Nom du projet (lecture seule, issu du projet sauvegardé)</li>
                    <li><strong>PF :</strong> Sélection individuelle du plan de feu pour chaque carrefour</li>
                    <li><strong>Cycle :</strong> Durée du cycle (surligné en rouge si différent du cycle de référence, c'est-à-dire du cycle le plus fréquent)</li>
                    <li><strong>GF Montant :</strong> Groupe de feux et distance (en mètres) pour le sens montant</li>
                    <li><strong>GF Descendant :</strong> Groupe de feux et distance (en mètres) pour le sens descendant</li>
                    <li><strong>Ajouter :</strong> Le bouton "+" permet d'ajouter de nouveaux carrefours à la liste</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Barre d'outils</h4>
                <ul>
                    <li><strong>V. mont / V. desc :</strong> Vitesses montante et descendante en km/h (de 10 à 130). Déterminent l'inclinaison des lignes directrices et le calcul de la bande passante.</li>
                    <li><strong>Zoom X :</strong> Échelle horizontale du diagramme (en px/s)</li>
                    <li><strong>Zoom Y :</strong> Échelle verticale du diagramme (en px/m)</li>
                    <li><strong>Cycles :</strong> Nombre de cycles affichés (2 ou 3)</li>
                    <li><strong>Lignes directrices :</strong> Affiche ou masque les lignes de vitesse diagonales sur le diagramme</li>
                    <li><strong>Synchroniser :</strong> Actualise les données (offset, durée de vert, cycle) depuis les projets sauvegardés pour le plan de feu sélectionné de chaque carrefour</li>
                    <li><strong>Enregistrer :</strong> Exporte l'onde verte dans un fichier JSON sur le disque</li>
                    <li><strong>Imprimer :</strong> Génère une version imprimable du diagramme en format A4 paysage avec légende, vitesses et bandes passantes</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Sauvegarde et chargement</h4>
                <ul>
                    <li><strong>Création :</strong> Menu Onde verte → Créer une onde verte crée une nouvelle onde verte et l'ouvre dans un nouvel onglet</li>
                    <li><strong>Ouverture :</strong> Menu Onde verte → Ouvrir une onde verte charge une onde verte existante depuis le local storage</li>
                    <li><strong>Paramètres par PF :</strong> Les vitesses, offsets et options d'affichage sont sauvegardés séparément pour chaque plan de feu, permettant de comparer facilement différents scénarios</li>
                </ul>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Glossaire</h3>

            <section className="help-section">
                <h4>Glossaire</h4>
                <dl style={{ margin: 0 }}>
                    <dt><strong>Adaptatif vertical</strong></dt>
                    <dd>Neutralisation d'une plage du cycle afin de le raccourcir. Matérialisée dans le diagramme par un rectangle bleu.</dd>

                    <dt><strong>Aiguillage de phase</strong></dt>
                    <dd>Fonction de régulation qui choisit dynamiquement la phase suivante parmi plusieurs options possibles, selon l'arrivée réelle des usagers ou la configuration du trafic. Se pose ou se retire manuellement sur un groupe par <em>Alt+A</em>.</dd>

                    <dt><strong>Avant vert (AVer)</strong></dt>
                    <dd>Variable indiquant le temps résiduel avant l'apparition du vert d'un groupe. Utilisée dans les conditions de micro-régulation pour déclencher une action juste avant l'ouverture d'un feu. Reconnue avec ou sans le T final (AVer couvre aussi l'écriture AVert).</dd>

                    <dt><strong>Bande passante (début / fin)</strong></dt>
                    <dd>Repères qui marquent les bornes de progression d'un véhicule d'un feu à l'autre sur un axe. Ils se saisissent dans la table des conditions, mais relèvent de la représentation : ce sont des raccourcis de tracé, non des actions agissant sur le plan de feux. Représentés dans le diagramme par des flèches vertes en pointillé.</dd>

                    <dt><strong>Coefficient de voie</strong></dt>
                    <dd>Pondération appliquée au débit de saturation théorique d'une voie pour refléter les particularités locales (pente, tourne-à-gauche, largeur, etc.). Utilisé dans les calculs de capacité et de taux d'occupation.</dd>

                    <dt><strong>Courant</strong></dt>
                    <dd>Description textuelle du mouvement de trafic associé au groupe de feux (ex : « Entrée Nord », « Tourne-à-gauche Est »).</dd>

                    <dt><strong>Cycle</strong></dt>
                    <dd>Durée totale (en secondes) d'une séquence complète des phases du carrefour. Paramètre principal du diagramme.</dd>

                    <dt><strong>DA (Délai d'Approche)</strong></dt>
                    <dd>Temps de parcours entre un point d'appel (détecteur ou position géographique) et la ligne d'effet. Utilisé notamment pour la priorité bus et les flèches d'anticipation.</dd>

                    <dt><strong>Diagramme de feux</strong></dt>
                    <dd>Représentation temporelle d'un cycle de feux, où chaque groupe dispose d'une ligne et chaque phase (vert, orange, rouge) est visualisée par une barre colorée.</dd>

                    <dt><strong>Escamotage de phase</strong></dt>
                    <dd>Suppression d'une phase du cycle lorsqu'elle n'est pas demandée.</dd>

                    <dt><strong>Fermeture anticipée</strong></dt>
                    <dd>Action qui raccourcit la durée de vert d'un groupe de feux en anticipant sa fin. Représentée par une accolade sur la fin du vert. Lorsqu'elle est associée à une action sur un autre groupe de feu (champ <em>Action GF</em>), on parle également de <em>glissement</em>.</dd>

                    <dt><strong>Flèche d'anticipation</strong></dt>
                    <dd>Indication visuelle matérialisée par une barre intermittente jaune, représentant un dispositif visuel pour le conducteur (signal d'approche) en amont du groupe de feux.</dd>

                    <dt><strong>Gestion par groupe de feu</strong></dt>
                    <dd>Mode de régulation où chaque groupe de feux (GF) est piloté indépendamment, avec ses propres durées et conditions de vert. Offre une granularité fine mais demande une coordination rigoureuse.</dd>

                    <dt><strong>Gestion par phase</strong></dt>
                    <dd>Mode de régulation où les groupes compatibles sont regroupés en phases, pilotées de façon synchrone. Simplifie la configuration au prix d'une souplesse moindre qu'une gestion par groupe.</dd>

                    <dt><strong>Glissement</strong></dt>
                    <dd>Effet d'une fermeture anticipée associée à une action sur un autre groupe de feu (via le champ <em>Action GF</em>) : le début ou la fin du vert du groupe cible est décalé en cohérence avec le groupe source. Permet de propager une régulation entre groupes liés sans recopier la consigne.</dd>

                    <dt><strong>Groupe de feux (GF)</strong></dt>
                    <dd>Ensemble de feux tricolores d'un même mouvement, pilotés simultanément. Également appelé <em>ligne de feu</em> dans certains contextes métier. Chaque GF est caractérisé par un type (VL, TC, Piéton, Cycliste), un courant, une durée de vert minimal et des durées de phase.</dd>

                    <dt><strong>HPM, HPS, HC, HN</strong></dt>
                    <dd>Périodes types utilisées pour la caractérisation du trafic :
                        <ul style={{ marginTop: '4px' }}>
                            <li><strong>HPM</strong> — Heure de Pointe du Matin</li>
                            <li><strong>HPS</strong> — Heure de Pointe du Soir</li>
                            <li><strong>HC</strong> — Heure Creuse (ou Heure moyenne)</li>
                            <li><strong>HN</strong> — Heure de Nuit</li>
                        </ul>
                    </dd>

                    <dt><strong>Instant CO</strong></dt>
                    <dd>Position fixe du cycle où le contrôleur se met en attente de coordination. Matérialisé dans le diagramme par des flèches verticales orange.</dd>

                    <dt><strong>Intervert (temps d')</strong></dt>
                    <dd>Temps de dégagement minimal (en secondes) à respecter entre la fin du vert d'un groupe et le début du vert d'un groupe antagoniste. Stocké dans la matrice des interverts.</dd>

                    <dt><strong>Matrice des interverts</strong></dt>
                    <dd>Tableau NxN (N = nombre de groupes) indiquant les temps de dégagement nécessaires entre chaque paire de groupes conflictuels. Permet la détection automatique des conflits dans le diagramme.</dd>

                    <dt><strong>Micro-régulation</strong></dt>
                    <dd>Ensemble des mécanismes (adaptatif, escamotage, fermeture/ouverture anticipée, priorité…) permettant d'ajuster le cycle en fonction de la demande réelle (détections, bus, piétons).</dd>

                    <dt><strong>Onde verte</strong></dt>
                    <dd>Coordination temporelle de plusieurs carrefours successifs sur un même axe, de façon à ce qu'un véhicule qui roule à la vitesse prévue rencontre des feux verts de manière continue.</dd>

                    <dt><strong>Ouverture anticipée</strong></dt>
                    <dd>Action symétrique à la fermeture anticipée : elle avance le début du vert d'un groupe de feux par rapport à sa durée nominale.</dd>

                    <dt><strong>Phase</strong></dt>
                    <dd>Sous-période du cycle pendant laquelle un ensemble de groupes compatibles est simultanément au vert.</dd>

                    <dt><strong>Phasage bulle</strong></dt>
                    <dd>Représentation graphique synthétique des phases d'un cycle sous forme de bulles colorées, utilisée comme vue d'ensemble du plan de feu.</dd>

                    <dt><strong>Plan de feux (PF)</strong></dt>
                    <dd>Configuration temporelle complète d'un cycle de feux (durées, offsets, actions). Une application peut contenir plusieurs plans de feux (PF1, PF2, ...) permettant de comparer des scénarios ou de gérer différentes périodes horaires.</dd>

                    <dt><strong>Point de repos</strong></dt>
                    <dd>Position fixe du cycle où le contrôleur se met en attente d'un événement. Représenté dans le diagramme par des flèches verticales rouges.</dd>

                    <dt><strong>Priorité bus</strong></dt>
                    <dd>Ensemble de mécanismes (allongement de vert, escamotage de phase, point de repos, etc.) permettant d'accorder un avantage temporel aux transports en commun détectés à l'approche du carrefour.</dd>

                    <dt><strong>Priorité piétons</strong></dt>
                    <dd>Signal de type A13b signalant un conflit entre un temps piéton rendu prioritaire et un mouvement tournant.</dd>

                    <dt><strong>Seconde lucarne</strong></dt>
                    <dd>Second feu complémentaire pour un groupe, permettant un second vert dans le cycle — utilisé pour certains mouvements nécessitant deux créneaux (piéton bidirectionnel, par exemple).</dd>

                    <dt><strong>Synchro BTS</strong></dt>
                    <dd>Action de synchronisation de type « Base de Temps Système » — permet d'aligner le cycle local sur un signal de synchronisation externe (ex : coordination de carrefours en cascade). Représentée dans le diagramme par des flèches verticales bleues.</dd>

                    <dt><strong>TMAB (Temps Maxi d'Attente Bus)</strong></dt>
                    <dd>Durée d'attente maximale retenue pour un bus au carrefour. Sert de seuil dans les conditions de micro-régulation de la priorité bus.</dd>

                    <dt><strong>TPPh (Temps Passé dans la Phase)</strong></dt>
                    <dd>Variable de micro-régulation indiquant le temps écoulé depuis le début de la phase en cours. Utilisée dans les conditions conditionnelles (ex : allonger le vert tant que TPPh {'<'} X).</dd>

                    <dt><strong>Vert minimum (Vm)</strong></dt>
                    <dd>Durée minimale obligatoire du vert d'un groupe, pour garantir la sécurité et le confort des usagers (traversée piétonne complète, dégagement véhicule, etc.). Seuil en dessous duquel une alerte se déclenche.</dd>
                </dl>
            </section>

            {/* Bouton flottant "retour au sommaire" */}
            <button
                className="help-back-to-top"
                onClick={() => aller('help-sommaire')}
                title={tooltipsEnabled ? 'Retour au sommaire' : undefined}
                aria-label="Retour au sommaire de l'aide"
            >
                ↑
            </button>
        </div>
    );
};

export default HelpContent;
