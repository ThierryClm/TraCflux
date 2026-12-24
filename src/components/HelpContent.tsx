import { useMemo, useState, useEffect, useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import RechercheAide from './RechercheAide';
import { allerAuMenu, menuAccessible } from '../utils/renvoiMenu';
import { selon, t } from '../i18n';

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
                title={zoom ? (agrandie ? t("Revenir à l'image") : t('Cliquez pour agrandir')) : undefined}>
                <img src={agrandie ? srcZoom : src} alt={legende} loading="lazy" />
            </button>
            <figcaption>
                {legende}
                {zoom && <span className="aide-figure-agrandir"> ({agrandie ? t('cliquez pour revenir') : t('cliquez pour agrandir')})</span>}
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
                    <h3 style={{ color: '#4ecdc4', marginTop: 0, marginBottom: '10px', fontSize: '1em' }}>{t('Sommaire')}</h3>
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
            {selon(<AideFr />, <AideEn />)}

            {/* Bouton flottant "retour au sommaire" */}
            <button
                className="help-back-to-top"
                onClick={() => aller('help-sommaire')}
                title={tooltipsEnabled ? t('Retour au sommaire') : undefined}
                aria-label={t("Retour au sommaire de l'aide")}
            >
                ↑
            </button>
        </div>
    );
};

/* Texte de l'aide, une version par langue. Les renvois de menu gardent leur
   chemin français, clé de recherche dans la barre de menus : seul le texte
   affiché est traduit. Un renvoi de section nomme le titre affiché. */
const AideFr = () => (
        <>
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
                    <li><strong>Expertise IA :</strong> Prépare la demande confiée à un agent IA Molted, avec ou sans projet ouvert (voir la <VoirSection titre="Expertise IA">section du même nom</VoirSection>)</li>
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

            <section id="help-expertise-ia" className="help-section">
                <h4>Expertise IA</h4>
                <p><VoirMenu chemin="Diagramme → Expertise IA" /> ouvre la fenêtre <em>Expert IA</em>, qui prépare la demande confiée à un agent Molted. L'entrée reste active sans projet ouvert.</p>
                <ul>
                    <li><strong>Nature de l'étude :</strong> le bandeau annonce <em>Concevoir</em> ou <em>Optimiser le plan de feux</em> actif. On optimise quand le formulaire et la matrice sont saisis et que 80 % des groupes ont un début et une fin dans le diagramme. Sans projet ouvert, il propose de <em>concevoir un nouveau carrefour</em>.</li>
                    <li><strong>Données d'entrée exploitées par l'expert :</strong> une tuile par élément du dossier (propriétés, formulaire, matrice, trafic, détecteurs, plan du carrefour, conditions de micro-régulation, diagramme). Les éléments saisis sont cochés d'office ; un clic décoche une tuile : l'expert ne l'exploite pas, mais elle reste dans le fichier joint, qui est toujours complet. Il peut donc s'y référer, par exemple au plan du carrefour s'il doit le schématiser. <em>Compléter</em> ouvre la fenêtre de saisie d'un élément manquant, et la liste se met à jour d'elle-même.</li>
                    <li><strong>Prompt <em>Molted ›</em> :</strong> objectifs, contexte, contraintes et difficultés, en texte libre. La liste <em>Suggestions</em> ajoute des phrases toutes faites : données d'un carrefour équipé ou non équipé à partir de ses coordonnées XY, import d'un fichier CSV ou d'un projet DiagFeux, priorité aux transports en commun, piétons favorisés, cycle réduit dans la limite de 85 % de capacité utilisée, équations de micro-régulation, plans d'heure creuse et de nuit tirés de l'heure de pointe, conformité à l'IISR. Cocher une phrase l'ajoute au prompt, la décocher l'en retire.</li>
                    <li><strong>Valider et continuer :</strong> la demande est copiée dans le presse-papiers. <em>Créer mon compte</em> ouvre la page Molted.studio consacrée à TraCflux, dont l'agent connaît déjà l'outil, pour y créer son compte avec ses jours d'essai ; <em>J'ai déjà un compte</em> ouvre votre espace. Avec un projet ouvert, TraCflux enregistre aussi le projet complet sous le nom <em>Carrefour_expertise-ia.json</em> : collez la demande dans la discussion avec l'agent et joignez ce fichier.</li>
                    <li><strong>Importer l'étude rendue :</strong> enregistrez le fichier JSON rendu par l'agent, puis cliquez sur ce bouton dans la fenêtre <em>Expert IA</em>. Avec un projet ouvert, vous choisissez les plans de feux à reprendre : ils s'ajoutent en nouveaux onglets, à côté des vôtres, qui ne sont pas modifiés. Sans projet ouvert, le fichier s'ouvre comme un nouveau projet.</li>
                </ul>
                <p>Ce que l'agent apporte et ses limites sont présentés dans la section « <VoirSection titre="Avec un agent IA" /> » et sur la page <a href="https://molted.studio/fr/dreams/ai-agent-for-traffic-signal-design" target="_blank" rel="noopener noreferrer" className="help-lien">Molted.studio consacrée à TraCflux</a>, aussi accessible par <VoirMenu chemin="A propos → Molted.studio">À propos → Molted.studio</VoirMenu>.</p>
            </section>

            <section id="help-agent-ia" className="help-section">
                <h4>Avec un agent IA</h4>
                <p>TraCflux est un outil de conception, et le concepteur, c'est vous. Un agent IA, par exemple un <a href="https://molted.studio/fr/dreams/ai-agent-for-traffic-signal-design" target="_blank" rel="noopener noreferrer" className="help-lien">agent Molted</a>, peut s'en servir à votre demande, dans un navigateur, pour préparer et contrôler le travail.</p>
                <p><strong>Ce qu'il apporte</strong></p>
                <ul>
                    <li>Il reporte dans un projet les groupes, les trafics et les temps interverts que vous lui fournissez.</li>
                    <li>Il lance l'assistant de conception, la détection des conflits et l'analyse du diagramme, puis vous résume les résultats.</li>
                    <li>Il compare la capacité utilisée entre plusieurs plans de feux et scénarios.</li>
                    <li>Il prépare le dossier imprimé.</li>
                </ul>
                <p><strong>Ses limites</strong></p>
                <ul>
                    <li>Il peut se tromper : mal lire un comptage ou un plan, inverser deux groupes, combler une donnée absente par une hypothèse.</li>
                    <li>Il ne connaît pas le site : visibilité, usages réels, contraintes de l'exploitant.</li>
                    <li>TraCflux contrôle le plan par rapport aux données saisies. Si un temps intervert est faux, l'absence de conflit ne prouve rien.</li>
                    <li>Ni l'agent ni TraCflux ne certifient la conformité d'un plan à la réglementation.</li>
                    <li>TraCflux garde vos projets sur votre poste, mais les fichiers que vous confiez à un agent en sortent. Vérifiez que vous pouvez les partager.</li>
                </ul>
                <p><strong>Vous gardez la main</strong></p>
                <p>Le phasage, les verts minimaux, les temps interverts, les priorités et les conditions de micro-régulation restent vos décisions. Demandez à l'agent la source de chaque valeur et la liste de ses hypothèses, puis relisez le projet dans TraCflux. Ce qu'il produit reste une ébauche tant qu'une personne compétente ne l'a pas vérifiée et validée.</p>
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
        </>
);

const AideEn = () => (
        <>
            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginBottom: '16px' }}>Chapter 1 — Signal timing diagram optimisation toolbox</h3>

            <section className="help-section">
                <h4>Overview</h4>
                <p>An application for designing signal timing diagrams for signalised intersections.</p>
                <p>It lets you design, visualise and validate the signal plans of an intersection controlled by traffic signals. The application covers the whole process: defining the signal groups (or signal heads) and their timing parameters (green, amber, red), entering the clearance time matrix between conflicting groups, configuring micro-regulation actions (actuation, phase skipping, early cut-off, early start), managing traffic and capacity data, and coordinating the signals along a corridor with the green wave tool. It produces a complete printable report including the form, the matrices, the diagrams, the bubble phasing diagram and the micro-regulation conditions for each signal plan.</p>
                <p>Every change is reflected instantly across the whole interface: adjust a green time in the form and the diagram redraws in real time; drag a bar directly on the diagram and the form values follow; edit the intergreen matrix and conflict detection updates immediately. This constant interaction between the form, the diagram, the matrix and the action table gives you a complete, consistent picture at every moment.</p>
                <p>Drag-and-drop of bars, cross-highlighting between the action table and the diagram, dependency arrows, automatic calculation of conflicts and traffic data: everything is designed to support you in fine-tuning your signal plans, from the first sketch to final validation.</p>
                <p><strong>An interface designed for every user, from newcomer to traffic engineer or expert.</strong> The application focuses on the details that make the difference: diagram elements reveal their key information on simple hover, without clicking; empty states guide you step by step through the initial input (group types, intergreen matrix, green times); sensitive operations (saving, duplicating, undoing) trigger discreet notifications; switching between signal plans, dragging directly on the diagram and real-time conflict detection happen seamlessly. All these touches leave the user free to focus on the analysis, rather than forcing a rigid sequence of steps. The application adapts to its user's level of knowledge: approachable for someone discovering traffic control, it reveals its full depth in the hands of an experienced practitioner.</p>
            </section>

            <section id="help-interface" className="help-section">
                <h4>Main interface</h4>
                <p><strong>To discover the application:</strong> on the welcome screen (before opening a project), click <em>“Discover with an example project”</em> — an anonymised example intersection opens in a new window. The Green wave module likewise offers an example green wave. Nothing is saved until you save it.</p>
                <ul>
                    <li><strong>Header:</strong> Project name (a 60-character-wide field), number of groups, cycle time, zoom. The project name is independent of the JSON file name, shown in the window title bar, and of the intersection name, which is entered in the Properties. In the properties, the <em>Coordinated intersection</em> box is unticked by default and saved with the project.</li>
                    <li><strong>Left panel:</strong> Properties, Form, Matrix and Traffic tabs</li>
                    <li><strong>Central area:</strong> Timing diagram and micro-regulation conditions table</li>
                    <li><strong>PF tabs — multiple signal plans:</strong> Manage several signal plans (PF1, PF2...). Each PF is a <em>complete, independent programme</em> for the same intersection (morning peak, evening peak, off-peak, night, events…): cycle, green times, offsets, intergreen matrix and micro-regulation are specific to it. The actual switching between programmes (timetable, traffic) is still handled by the controller on site; TraCflux is used to design and analyse them.
                        <ul>
                            <li><em>Add:</em> Click the "+" button to create a new blank signal plan.</li>
                            <li><em>Duplicate:</em> The <VoirMenu chemin="Diagramme → Dupliquer">Diagram → Duplicate</VoirMenu> menu creates a new tab with a copy of the current plan.</li>
                            <li><em>Rename:</em> Double-click a PF tab to change its name.</li>
                            <li><em>Reorder:</em> Drag and drop a PF tab to change the order of the signal plans.</li>
                            <li><em>Delete:</em> The <VoirMenu chemin="Diagramme → Supprimer">Diagram → Delete</VoirMenu> menu deletes the active PF tab (not possible if only one remains).</li>
                        </ul>
                    </li>
                    <li><strong>Validate/Validated/In service indicator:</strong> Click <em>Validate</em> (when there is no conflict) to mark the PF tab in <strong>green</strong> (plan checked); Ctrl+click to mark it in <strong>red</strong> (plan rejected); Alt+click to mark it in <strong>blue</strong> (signal plan in service, the one actually operated). A simple click on the button, when the plan is coloured, clears its state. Each tab's tooltip recalls the meaning of its colour.</li>
                    <li><strong>Adjustable divider:</strong> The position of the divider between the diagram and the micro-regulation conditions is saved with the project.</li>
                    <li><strong>Cross-references:</strong> Coloured links in the text take you to their destination. A link to a section goes straight to it; a link to a menu, such as <VoirMenu chemin="Mise en page → Options de contraste">Layout → Contrast options</VoirMenu>, opens that menu in the main window and highlights the entry, without closing the help; the Layout and Diagram menus require an open project. The floating ↑ button returns to the contents.</li>
                    <li><strong>Help window:</strong> The help opens in its own non-modal window, like the detached windows: you can move it to another screen and keep working in the application while it stays open. Its position is remembered from one opening to the next; requesting it again brings it to the front. On a phone, or if the browser blocks windows, it is shown within the page.</li>
                    <li><strong>Searching the help:</strong> Type a word in the field at the top of this window. All its occurrences are highlighted, the current one in orange; ▲ and ▼ (or Enter and Shift+Enter) move from one to the next, and the <em>Chapters</em> button drops down the list of sections containing the word, with their number of occurrences. The search ignores case and accents: “diagfeux” finds “DiagFeux”.</li>
                    <li><strong>Moving from one topic to another:</strong> with no word entered, ▲ and ▼ stay greyed out until you open a topic from the contents (the bulleted entries under a chapter); from then on, they lead to the previous or next topic, including from one chapter to the next, and the counter shows the current topic out of the total. As soon as a word is entered, the two arrows go back to their search role.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Interface layout and screen optimisation</h4>

                <p>The <strong><VoirMenu chemin="Mise en page">Layout</VoirMenu></strong> menu gathers all the settings for adapting the display. Two typical uses:</p>

                <p><strong>① Optimising for a small screen or on the move</strong> (laptop, on site, on the train). The aim is to give the diagram as much room as possible in a single window:</p>
                <ul>
                    <li><strong>Hide the configuration panel</strong> (<em>Display</em> box of the <em>Layout → Configuration</em> menu, or the Settings button in the header): frees the full width for the diagram.</li>
                    <li><strong>Hide Comments, Remarks and Micro conditions description</strong>: keep only the essentials on screen. For each of the three, the <em>Automatic</em> choice shows the column only for the signal plans that have some — for the Description, those in which at least one condition is described.</li>
                    <li><strong>Hide signal group names in the form</strong>: gains about 160 px.</li>
                    <li><strong>Diagram scaling (Zoom)</strong>: in <em>Layout → Diagram</em>, adjust the horizontal scale to see the whole cycle without scrolling (or Ctrl + mouse wheel).</li>
                    <li><strong>Turn off Tooltips</strong> once you know the tool well: a cleaner interface.</li>
                    <li>The <strong>adjustable dividers</strong> (vertical and horizontal) give priority to the area that matters to you.</li>
                </ul>

                <p><strong>On a phone or tablet</strong>, the layout adapts by itself: on a narrow screen, or a short one such as a phone held in landscape, the settings panel moves above the diagram, and the page scrolls sideways to show the whole Diagram window, name column included; zooming out shows it in full. The intended use is consulting on site; input remains more comfortable on a workstation, and detached windows have no purpose there.</p>

                <p><strong>② Making the most of several screens</strong> (fixed workstation). The aim is to spread the work out:</p>
                <ul>
                    <li><strong>Detaching</strong> windows (matrix, form, traffic data, micro conditions, micro variables, intersection image, remarks) onto a second screen, keeping the diagram full-size on the main screen.</li>
                    <li>Use cases: the <em>intergreen matrix</em> always visible while adjusting the diagram; the <em>intersection image</em> shared in a video call or placed on a second screen during a presentation; the <em>remarks</em> (presenter notes) on the secondary screen.</li>
                    <li><strong>Independent zoom</strong> in each detached window (Ctrl + mouse wheel) without affecting the main window — handy for a large screen or a window shared in a video call.</li>
                    <li>Each project <strong>remembers its detached window configuration</strong> and restores it when opened.</li>
                    <li><strong>Linked windows, both ways:</strong> a detached window is not a frozen copy. Hover over an arrow on the intersection plan sent to the second screen: the group's row lights up in the diagram on the main screen, along with its row in the form and in the traffic data. Hover over a diagram row: the arrows on the second screen light up (see “<VoirSection titre="Hover and cross-highlighting" />”). The second screen becomes an extension of the workspace rather than mere storage.</li>
                </ul>

                <p>Each option is detailed below.</p>

                <p><strong>Installing TraCflux as an app (optional):</strong> for an experience closer to a native application — a shortcut in the Start menu, a window without tabs or address bar, direct launch from the taskbar — click the <strong>“Install this app”</strong> button that appears in the Chrome or Edge address bar when you visit TraCflux. Confirm the installation: TraCflux becomes a real app on your computer, with its own shortcut. Standard use in a browser tab is of course still possible and functionally identical; installing only changes the visual shell.</p>
                <p><strong>How detaching works:</strong> the detached windows (matrix, form, intersection image, traffic data, detectors, micro conditions, micro variables, remarks) are designed to be <strong>placed on a second screen</strong> while the main window stays on your working screen. This frees all the space on the main screen for the diagram, while keeping the resource you need permanently visible on the secondary screen (intergreen matrix while adjusting the diagram, intersection image during a client presentation, etc.). Without a second screen, detaching is still useful to overlay a window on the main one from time to time.</p>
                <ul>
                    <li><strong>Diagram zoom:</strong> The "Zoom" slider in the header adjusts the horizontal scale of the diagram (from 4 to 20 px/s). You can also use <strong>Ctrl + mouse wheel</strong> to zoom the whole page in or out.</li>
                    <li><strong>Vertical divider:</strong> The divider between the configuration panel (left) and the diagram area (right) can be dragged. Its position is saved automatically.</li>
                    <li><strong>Horizontal divider:</strong> The divider between the diagram (top) and the micro-regulation conditions table (bottom) can also be dragged. Its position is saved with the project.</li>
                    <li><strong>Essential mode:</strong> The <strong><VoirMenu chemin="Mise en page → Mode essentiel">Layout → Essential mode</VoirMenu></strong> menu lightens the working window in one go: it hides comments, remarks, spare capacity, GF names on the matrix and the diagram, the diagram's DA column, the Detectors tab and the Micro variables section, and it removes the Description column from the conditions table. The micro-regulation conditions table remains displayed. Project data does not change: untick the option to get the full tool back, with the preferences you had set.</li>
                    <li><strong>Hide the configuration panel:</strong> The "Settings" button in the header hides or shows the configuration panel on the left, freeing the full screen width for the diagram.</li>
                    <li><strong>Intersection image:</strong> The Layout menu shows or hides the detached window of the intersection image. The option is greyed out if no image is loaded. The window can be moved to another screen. By default it is a mirror; the <em>✎ Edit</em> button, next to the scissors, enables editing of arrows and detectors there: select by clicking, move with the mouse, move with the keyboard arrow keys, rotate by double-clicking. The settings of the selected element open in a separate detached window, which can be placed on another screen (rotation, zoom, length, group, duplicate and delete for an arrow; type, length, setback and removal from the image for a detector); closing it exits edit mode. The button is orange, filled when the mode is active. A second click returns to the mirror; the mode is switched off each time the window opens and is unavailable when the image is locked.</li>
                    <li><strong>Intergreen matrix:</strong> The Layout menu (or the "Detach" button in the Matrix tab) opens the matrix in a separate window that can be moved to another screen. The matrix remains editable from the detached window.</li>
                    <li><strong>Detectors:</strong> The Layout menu (or the "Detach" button in the Detectors tab) opens the detector table in a separate window that can be moved to another screen. It remains editable from the detached window, and its title shows <em>(locked)</em> when input is locked.</li>
                    <li><strong>Detached windows saved in the project:</strong> When opened, each project restores its own configuration of detached windows (Form, Matrix, Traffic data, Detectors, Image, Micro conditions, Micro variables). Popup sizes adapt to the number of groups in the project.</li>
                    <li><strong>Layout options saved in the project:</strong> The states of the <em>Layout → Configuration</em> boxes (<em>Display</em>, <em>GFx names</em>, <em>Spare capacity</em>) and of the settings grouped in <em>Layout → Diagram</em> (<em>Comments</em>, <em>Remarks</em>, <em>Micro conditions description</em>) are saved with the project and restored when it is opened.</li>
                    <li><strong>A barer new project:</strong> A new project opens on the <em>Form</em>, with no detached window, with <em>Properties</em> closed (a box in <em>Layout → New project</em> opens them automatically) and with the simulation and the bubble phasing diagram closed. You then open only what you need.</li>
                    <li><strong>Persistent submenus:</strong> The <em>Layout</em> and <em>Detached windows</em> submenus stay open after each click on an option, making it easier to set several boxes in a row.</li>
                    <li><strong>Detached windows in front:</strong> When you click in the main window, the detached windows temporarily move behind it. They come back to the front automatically about a second later, without stealing focus: while an input field or drop-down list is in use, they wait, and the open list stays open. They come back once you have clicked elsewhere. The same applies to a list opened in a detached window, on the main screen as on a second screen.</li>
                    <li><strong>Detached window off screen:</strong> After changing workstation or disconnecting a secondary screen, untick then tick the window concerned again in the <strong><VoirMenu chemin="Mise en page → Détachement">Layout → Detached windows</VoirMenu></strong> menu: it will reappear centred on the main screen.</li>
                    <li><strong>Popups blocked by the browser:</strong> Browsers allow only one detached window at a time when opening a project with several detached windows. To allow them all at once, add the site to the list of allowed popups:
                        <ul>
                            <li><strong>Chrome / Edge / Brave:</strong> click the <em>popup blocked</em> icon that appears in the address bar, then choose “Always allow popups from this site”. Alternatively: <code>chrome://settings/content/popups</code> → add the site URL under <em>“Allowed to send pop-ups”</em>.</li>
                            <li><strong>Firefox:</strong> Settings → Privacy &amp; Security → Permissions → Block pop-up windows → <em>Exceptions</em> → add the site.</li>
                        </ul>
                        Once allowed, no more blocking messages will appear and all detached windows will open together when a project is opened.
                    </li>
                    <li><strong>Dynamic width of the configuration panel:</strong> When signal group names are hidden, this panel frees an extra 160 px for the diagram.</li>
                    <li><strong>Diagram remarks:</strong> The <strong><VoirMenu chemin="Mise en page → Détachement">Layout → Detached windows</VoirMenu></strong> menu opens the Remarks field of the active signal plan in a separate window that can be moved to a second screen. Handy when projecting: the diagram stays visible on the main screen while you keep your notes on a secondary screen to comment on the presentation. The option is greyed out as long as <em>Remarks</em> are not displayed in the Layout → Diagram menu (a hidden field cannot be detached).</li>
                    <li><strong>Independent zoom in each detached window:</strong> Each popup (Form, Matrix, Traffic, Detectors, Micro conditions, Micro variables, Image, Remarks) accepts the browser's native zoom without affecting the main window. Use <strong>Ctrl + mouse wheel</strong> to zoom in/out, or <strong>Ctrl++</strong> / <strong>Ctrl+-</strong>, and <strong>Ctrl+0</strong> to return to 100%. Handy for optimising readability on a large screen or in a window shared in a video call, without changing the layout of the main application. Depending on the browser, the zoom level may be remembered from one session to the next.</li>
                    <li><strong>Confirmation on closing:</strong> If the project has been modified without being saved, the browser asks for confirmation before closing the tab or window.</li>
                    <li><strong>Input lock by section:</strong> The <strong><VoirMenu chemin="Mise en page → Verrouillage saisie...">Layout → Input lock...</VoirMenu></strong> menu opens with <em>Lock all</em>, which toggles all sections at once — and becomes <em>Unlock all</em> when everything is locked — followed by one box per section: <em>Properties</em>, <em>Form</em>, <em>Detectors</em>, <em>Matrix</em>, <em>Traffic</em>, <em>Diagram</em>, <em>Micro-regulation conditions</em>, <em>Micro variables</em>, <em>Intersection image</em>, <em>Scenarios</em> and <em>Bubble phasing diagrams</em>. The title of a ticked section shows <em>(locked)</em>, including in its detached window. In Traffic, this label replaces the <em>All groups</em> box, which recovers its state when unlocked. A ticked section keeps its values readable but not editable: its fields become read-only, its lists and boxes are disabled, including in detached windows. Very useful on a smartphone or tablet, where touching a field to scroll opens the keyboard or a choice list. The setting is saved with the project and restored when it is opened; a new project starts unlocked. For the image, the lock also blocks moving arrows and the options, in the main window as in the detached window; hover and detaching remain available. Untick to enter data again.</li>
                    <li><strong>Turning off tooltips by section:</strong> The <strong><VoirMenu chemin="Mise en page → Infobulles">Layout → Tooltips</VoirMenu></strong> menu opens a submenu of eleven boxes, to tick individually:
                        <ul>
                            <li><em>Menu</em>: the commands of the menu bar;</li>
                            <li><em>Main page</em>: project header, signal plan tabs, conflict list, capacity comparator, online help and dialog windows;</li>
                            <li><em>Configuration</em>: intersection properties and the Form tab warning;</li>
                            <li><em>Form</em>: signal group table, including signal designations on hover; ticked by default, this box is independent of Configuration;</li>
                            <li><em>Diagram</em>: header and playback controls, group column, green and Eff. green bars, comments, remarks and the divider below the diagram;</li>
                            <li><em>Matrix</em>: intergreen matrix and matrix copy;</li>
                            <li><em>Traffic</em>: Traffic table and spare capacity;</li>
                            <li><em>Micro-regulation conditions</em>: conditions table and Bus Priority Variables window;</li>
                            <li><em>Micro actions</em>: bubble of an action hovered in the diagram and Simulation panel;</li>
                            <li><em>Design assistant</em>: assistant window;</li>
                            <li><em>Intersection image</em>: image, arrows and settings, detached window included.</li>
                        </ul>
                        Unticking a box hides all the tooltips of its section, detached windows included; displayed titles and text remain visible — useful to declutter the interface once you are familiar with the tool. Preference saved at application level (applies to all projects).</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Contrast options</h4>
                <p>The <VoirMenu chemin="Mise en page → Options de contraste">Layout → Contrast options</VoirMenu> menu lets you choose from 7 colour themes for the interface:</p>
                <ul>
                    <li><strong>White on black:</strong> Default theme, light text on a dark background. Suited to long working sessions in dim surroundings.</li>
                    <li><strong>Black on white:</strong> Light theme, black text on a white background. Close to the printed output.</li>
                    <li><strong>High contrast:</strong> Navy background, yellow titles, cyan names. Designed for maximum readability, particularly in bright conditions.</li>
                    <li><strong>Amber:</strong> Charcoal background, amber/gold titles and accents. A warm theme that reduces eye strain.</li>
                    <li><strong>Colour-blind:</strong> Palette suited to common colour vision deficiencies (deuteranopia, protanopia). Favours blue/orange/cyan rather than green/red — particularly useful in an application dealing extensively with traffic signals.</li>
                    <li><strong>Sepia:</strong> Warm beige and brown tones, inspired by e-readers. Reduces fatigue during long configuration sessions.</li>
                    <li><strong>Midnight blue:</strong> Solarized Dark palette, a softer alternative to the default dark theme. Deep blue-green with pastel accents.</li>
                </ul>
                <p>The chosen theme is saved automatically in the browser and applied to the detached windows (matrix, form, traffic data, micro conditions, micro variables, intersection image). The submenu stays open after a selection to make comparing themes easier.</p>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapter 2 — Input data</h3>

            <section className="help-section">
                <h4>Properties</h4>
                <p>The <em>Properties</em> tab in the left panel gathers the identity of the intersection and of the project file; this information appears in the printed report.</p>
                <ul>
                    <li><strong>Intersection name:</strong> title of the intersection itself, entered here and nowhere else. It is independent of the project name (header) and of the JSON file name (window title bar): changing it renames neither. 60-character field.</li>
                    <li><strong>Municipality:</strong> chosen from the list or typed freely. <strong>Municipality ID</strong> and <strong>Intersection ID</strong> are numbers from 0 to 255.</li>
                    <li><strong>Controller</strong> and <strong>Programme:</strong> controller type and programme name, free text.</li>
                    <li><strong>Outside built-up area:</strong> sets the amber of vehicle and bus groups to 5 s instead of 3 s. <strong>Coordinated intersection:</strong> unticked by default, saved with the project.</li>
                    <li><strong>File number</strong> and <strong>Design stage:</strong> ESQ (sketch), AVP (preliminary design), PRO (detailed design), DCE (tender documents), ACT (contract award assistance), EXE (construction), DOE (as-built documents).</li>
                    <li><strong>Client</strong> (MOA) and <strong>Designer</strong> (MOE), with their logos, then <strong>Contractor</strong> and <strong>Author</strong>.</li>
                    <li><strong>Dates</strong> of creation and last modification, and free <strong>Comments</strong> on the project.</li>
                </ul>
                <p>The panel can be detached into a separate window with the <em>Detach</em> button. It is locked like the rest of the project through <VoirMenu chemin="Mise en page → Verrouillage saisie...">Layout → Input lock...</VoirMenu>.</p>
            </section>

            <section id="help-config-groupes" className="help-section">
                <h4>Form</h4>
                <p>Form fields (configuration panel), in column order:</p>
                <AideFigure nom="formulaire.webp" legende="The first five groups of the example form: GF, name, type, signal, movement, min. green and amber." />
                <ul>
                    <li><strong>GF:</strong> Signal group number (1, 2, 3…), assigned automatically. Used as the reference in the matrix and in micro-regulation actions.</li>
                    <li><strong>Name:</strong> Free descriptive label (e.g. <em>“rue Tabaga”</em>). Shown in the diagram.</li>
                    <li><strong>Type:</strong> User category of the signal group.
                        <ul>
                            <li><em>V:</em> Vehicles</li>
                            <li><em>B:</em> Bus / public transport</li>
                            <li><em>P:</em> Pedestrian</li>
                            <li><em>CY:</em> Cyclist</li>
                            <li><em>FL:</em> Advance arrow</li>
                            <li><em>PP:</em> Pedestrian priority</li>
                        </ul>
                    </li>
                    <li><strong>Signal:</strong> Traffic signal of the group, chosen from the ISR list (book 1, part 6, art. 109-3), sorted by family: circular three-aspect R11v / R11j, pedestrian R12 / R12m / R12pps, modal R13, directional R14, advance R15 / R16, public transport R17 / R18, cycle R19, access control R22 / R23, stop R24 / R25, and the illuminated A13b sign before a pedestrian crossing (art. 110-2). The list is limited to the signals of the chosen type: V → R11, R14, R16, R22; B → R13b, R13bj, R15b, R17, R18; CY → R12m, R13c, R19; P → R12, R12m, R12pps; FL and PP → A13b; with no type, the whole list. Each choice shows its code and the same pictogram as in the intersection image, on computer as on phone. The full designation appears only in the tooltip: on hover on a computer or by a long press on a phone, without choosing the signal. Tap elsewhere or scroll to close this bubble. These tooltips are on by default and are set through <em><VoirMenu chemin="Mise en page → Infobulles → Formulaire">Layout → Tooltips → Form</VoirMenu></em>. When the type is chosen, the signal and the movement are suggested if empty: V → R11v and TD, P → R12 and Piéton, CY → R13c and Cycle, B → R13b and TD, FL and PP → A13b; a manual choice is kept if it appears in the list of the new type. Optional; shown in the Form of the printed report, with its pictogram.</li>
                    <li><strong>Movement:</strong> Traffic movement associated with the group.
                        <ul>
                            <li><em>TD:</em> Straight ahead</li>
                            <li><em>TàD:</em> Right turn</li>
                            <li><em>TàG:</em> Left turn</li>
                            <li><em>TD_TàD:</em> Straight ahead + right turn</li>
                            <li><em>TD_TàG:</em> Straight ahead + left turn</li>
                            <li><em>TD_G_D:</em> Straight ahead + left and right turns</li>
                            <li><em>Piéton:</em> Pedestrian movement (both directions)</li>
                            <li><em>Cycle:</em> Cyclist movement (both directions)</li>
                        </ul>
                    </li>
                    <li><strong>Min:</strong> Guaranteed minimum green time (in seconds), used by micro-regulation. The ISR (part 6, art. 110 C1) requires at least 6 s.</li>
                    <li><strong>Amber:</strong> Duration of the amber signal: 3 s in built-up areas, 5 s outside built-up areas or for a flashing amber signal (ISR, part 6, art. 110 C1). <em>For the Pedestrian and Cyclist types, this field is the clearance time (shown in the diagram after the green): R12 pedestrian signals have no amber, and clearance is calculated at 1 m/s for a pedestrian.</em> Each cell's tooltip recalls the rule according to the group type.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Detectors (loop, radar, push button)</h4>
                <p><strong>Enabling the module:</strong> <VoirMenu chemin="Mise en page → Configuration → Détecteur">Layout → Configuration → Detector</VoirMenu>. Unticked by default, it adds the <em>Detectors</em> tab and the Detector column of the image settings. When it is unticked, detectors already placed remain visible on the image, without their names, but the tab and the column disappear.</p>
                <p><strong>Creating and placing a detector:</strong> in the Detectors tab, <em>Add a detector</em> creates a row. Choose its name, type and signal group, enter its length, then tick <em>Add</em> in the Detector column of the image table and click on the plan. Placing a detector is mutually exclusive with <em>Add an arrow</em>. <em>Remove from image</em> keeps the row in the table.</p>
                <p><strong>Sorting the table:</strong> click the <em>Name</em>, <em>Type</em> or <em>GF</em> header to sort in ascending order (▲), click again for descending order (▼), a third time to return to input order. Sorting changes only the display: the saved order of the detectors is kept. A detector with no signal group stays at the end of the list.</p>
                <ul>
                    <li><strong>Types:</strong> stop-line loop, advance loop, counting loop, radar and push button. The radar and the push button have no length; length is entered for loops.</li>
                    <li><strong>Length and setback:</strong> the default length is 2 m for a stop-line loop and a counting loop, 10 m for an advance loop. The <em>setback</em> is the distance between the loop and the stop line: it is not requested for the stop-line loop, which sits on the stop line. Left empty for an advance or counting loop, it is measured on the image from the group's arrow.</li>
                    <li><strong>Image scale:</strong> the “Scale 1 m = … px” field of the Detector column sets the size of the symbols and the measurement of setbacks. It relies on an estimate of the plan's scale.</li>
                    <li><strong>Editing a detector:</strong> click its symbol. The window lets you switch from one detector to another through the list of names, change its type, rotate it, set its length or setback, and remove it from the image. The names of short loops are placed above so as not to hide the animation. Clicking an arrow brings back the arrow editor on the right, even if a detector was selected.</li>
                    <li><strong>Display:</strong> the <em>Detector</em> box shows the layer, <em>Show name</em> its names, <em>Add</em> arms placement. The options are saved with the project.</li>
                </ul>
                <p><strong>Animation in simulation:</strong> this is a <strong>theoretical</strong> animation, purely visual in purpose. It gives an idea of loop occupancy over the cycle, but does not claim to reproduce the actual behaviour of detectors faithfully: the subject has not been studied in depth and its results must not be used to size a setting or to interpret field measurements.</p>
                <p>It is based on a few simple principles, using the traffic of the active dataset, the cycle time, the signal group's green, the lane coefficient, the loop length, its setback and the movement speed:</p>
                <ul>
                    <li><strong>Flow:</strong> a vehicle crosses the loop every 2 seconds divided by the lane coefficient, whatever the capacity used. The first vehicle clears the loop at 2 seconds of green divided by the coefficient; subsequent passages are offset by the same amount. Each occupancy lasts (loop length + 5 m) / movement speed; a left turn is therefore occupied longer than a straight-ahead movement.</li>
                    <li><strong>Queue at green:</strong> the number of vehicles per cycle is the traffic multiplied by the cycle, divided by 3,600. The queue discharges at the rate of the flow; when demand is served before the end of the green, the loop stays off until the next green. If the capacity used does not exceed 90%, a 6-second gap with no vehicle shows this, then the vehicles of the next cycle are spread over the rest of the cycle.</li>
                    <li><strong>Stop-line loop:</strong> the first vehicle arriving after this gap stops on the loop and keeps it on until the next green. Its queue is that of the group to which it is attached.</li>
                    <li><strong>Advance loop:</strong> a vehicle occupies 6 m of queue. At a 20 m setback, four vehicles cross the loop without stopping on it; the fifth covers it and freezes the occupancy, which stays on until the queue clears at the next green.</li>
                    <li><strong>Counting loop:</strong> it adds up the vehicles of the groups whose arrow ends on the same arm, including turning movements from the cross streets, and follows the same queue model at its own setback.</li>
                    <li><strong>Saturation:</strong> when the queue does not clear before the end of the green, the loop stays on during the red.</li>
                    <li><strong>Clock:</strong> the loop animation advances in tenths of a second, independently of the diagram, which steps through whole seconds. It pauses, resumes and resynchronises with the cursor along with playback.</li>
                </ul>
                <p>Loops are animated only in Simulation mode. Outside simulation, they are drawn in their idle state.</p>
            </section>

            <section id="help-matrice" className="help-section">
                <h4>Intergreen matrix</h4>
                <p>Defines the clearance (intergreen) times between conflicting groups.
                Accepted values: 3 to 20 seconds.</p>
                <AideFigure nom="matrice.webp" legende="The matrix of plan PF_90 compared with that of PF1: shorter values in green, more restrictive ones in red." />
                <p>In the different signal plans, the matrix values are shown with a colour code:</p>
                <ul>
                    <li><strong style={{ color: '#fff' }}>White:</strong> Base value, as defined in the reference signal plan: the <em>first tab</em> of the plan bar, whatever its name. Moving a plan to first position makes it the reference.</li>
                    <li><strong style={{ color: '#4caf50' }}>Green:</strong> Value revised downwards compared with the reference plan to account for clearance times.</li>
                    <li><strong style={{ color: '#f44336' }}>Red:</strong> Value adjusted upwards compared with the reference plan.</li>
                    <li><strong style={{ color: '#fff', background: 'rgba(255,0,0,0.3)', padding: '0 4px', borderRadius: '2px' }}>Red background:</strong> Conflict detected — the required clearance time is not met in the diagram.</li>
                    <li><strong style={{ color: '#fff', background: 'rgba(255,165,0,0.3)', padding: '0 4px', borderRadius: '2px' }}>Orange background:</strong> Missing value — a symmetrical cell (GFx→GFy / GFy→GFx) is not filled in, which compromises the symmetry of the matrix.</li>
                </ul>
                <p>When the pointer rests on a cell for <strong>half a second</strong>, a tooltip appears if it has something to say:</p>
                <ul>
                    <li>the value differs from the reference plan → the difference is given, with the name of that plan: <em>“Increased / Reduced by X s vs base PF (PF1_120): a → b”</em>;</li>
                    <li>the cell has a <strong style={{ background:'rgba(255,0,0,0.3)', padding:'0 4px', borderRadius:'2px' }}>red background</strong> → the problem is described: overlapping greens, or a required intergreen greater than the actual time available between the end of green of one group and the start of green of the other.</li>
                </ul>
                <p>This half-second delay prevents a string of tooltips from appearing when sweeping quickly across the grid.</p>
            </section>

            <section id="help-trafic" className="help-section">
                <h4>Traffic data</h4>
                <p>The Traffic tab is used to enter traffic data per signal group:</p>
                <AideFigure nom="trafic.webp" legende="Traffic data: coefficient, volume, eff. green, capacity used (green, orange, red), delay and maximum queue." />
                <ul>
                    <li><strong>Coef:</strong> Lane coefficient matching the traffic movements of the signal group (shared by all datasets)</li>
                    <li><strong>Traffic:</strong> Traffic volume (veh/h), specific to each dataset. Press the <em>c</em> key to mark the traffic as coordinated: vehicles arrive in a platoon during the green, thanks to coordination with the upstream intersection (a green wave, for example), and do not wait at the signal. A small "c" appears next to the value; the group's Delay and Queue are set to 0, while Eff. green and used capacity are still calculated from the entered volume. Press <em>c</em> again to remove the coordination. A tooltip reminds you of this after hovering over the field for 2.5 s.</li>
                    <li><strong>Eff. green:</strong> Green time needed to clear the traffic. Formula = Traffic / (1800 × Coef / Cycle)</li>
                    <li><strong>Used cap.:</strong> Capacity used to clear the traffic assigned to the signal group. Formula = (Eff. green / Total green) × 100%</li>
                    <li><strong>Delay:</strong> Average theoretical waiting time at the stop line, below saturation. Formula = (Cycle - Total green)² / (2 × Cycle × (1 - Traffic / (1800 × Coef))). <em>If a "Bandwidth start" action targets this group (Action GF), then Delay = max(0, Start of green - End of the action).</em></li>
                    <li><strong>Queue:</strong> Maximum theoretical queue, below saturation. Formula = (integer part of (Traffic × (Cycle - Total green) / 3600 / Coef) + 1) × 6 metres. <em>If a "Bandwidth start" action targets this group (Action GF), then Queue = max(0, Start of green - End of the action).</em></li>
                    <li><strong>Total green:</strong> The Used cap., Delay and Queue calculations take into account the main green time + the duration of the group's second windows. Exception: for a group with phase switching (« a »), only the main green counts. Its second window opens instead of the other branch of the switch and is not added to every cycle.</li>
                </ul>
                <p><strong>Interactive highlighting:</strong> Hovering over the Coef, Traffic, Eff. green, Used cap., Delay or Queue fields highlights the corresponding bar in the diagram.</p>
                <p><strong>Datasets:</strong> The "Dataset" list box switches between several traffic datasets (HPM, HPS, etc.). Each dataset keeps its own traffic values.</p>
                <p><strong>Custom datasets:</strong> Hover over the "Dataset" selector and press the <em>+</em> key to create a new custom dataset (17 characters max). The name is prefilled from the active dataset. Custom datasets are saved in the project and in local storage.</p>
                <p><strong>Deleting a dataset:</strong> Hover over the "Dataset" selector and press the <em>−</em> key to delete the displayed dataset, after confirmation. Its volumes are erased; the dialog names the signal plans that used it and the dataset they switch to (the first other dataset with data). « Projection », always offered, cannot be deleted, nor can the last dataset in the list.</p>
                <p><strong>Signal plan / dataset association:</strong> Each PF tab remembers the selected traffic dataset. When you switch PF tabs, the associated dataset is restored automatically. This association is saved in the project.</p>
                <p><strong>Paste button:</strong> If the selected dataset is empty, a "Paste..." button appears to copy the data from another dataset.</p>
                <p><strong>Used cap. colour code:</strong></p>
                <ul>
                    <li><span style={{color: '#4caf50'}}>Green</span>: &lt; 76% (free-flowing)</li>
                    <li><span style={{color: '#ff9800'}}>Orange</span>: 76-85% (heavy)</li>
                    <li><span style={{color: '#f44336'}}>Red</span>: 86-100% (saturated)</li>
                    <li><span style={{color: '#000', background: '#ff6b6b', padding: '0 4px'}}>Black/Red</span>: &gt; 100% (oversaturated)</li>
                </ul>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapter 3 — Signal plans</h3>

            <section id="help-diagramme" className="help-section">
                <h4>Input fields</h4>
                <AideFigure nom="diagramme.webp" zoom="zoom-champs.webp" demiZoom legende="The time-space diagram of plan PF1_120; click to enlarge the input fields: GF, name, DA, start, end and duration." />
                <ul>
                    <li><strong>DA:</strong> The route code of a bus line for approach time, commonly written T0, T1, T2... It identifies the line: the design assistant uses it to recognise the groups to hold at a rest point (« Bus rest points » step) and to index the variables of the waiting condition (T1 gives DA1, TMAB1), and the loop animation uses it to track the bus. A bus group without a route code is therefore not offered any rest point.</li>
                    <li><strong>Start (Start of green):</strong> Position of the start of green in the cycle (in seconds from the start of the cycle)</li>
                    <li><strong>End (End of green):</strong> Position of the end of green in the cycle (in seconds from the start of the cycle)</li>
                    <li><strong>Duration:</strong> Duration of the green signal, calculated automatically as the difference between End and Start</li>
                    <li><strong>Phase switching / skipping indicator:</strong> <em>Phase switching</em> dynamically chooses the next phase among several possible ones, depending on the actual arrival of road users; <em>skipping</em> removes a slice of the cycle. When a <em>Skipping</em> action is defined in the micro-regulation conditions, a small "e" automatically appears at the top right of the name of the groups concerned (source GF and target Action GF). Conflicts where this group is in first position (GFx in "GFx ↔ GFy") are then greyed out and not counted, which may allow the signal plan to be validated. You can also set this indicator manually: click a group name, then use <em>Alt+A</em> (phase switching) or <em>Alt+E</em> (skipping) to mark the group. A manually set indicator is not overwritten by the automatic one.</li>
                    <li><strong>Simulation mode:</strong> When the Simulation tab is active, the diagram becomes read-only: the DA, Start and End values and the cycle time can no longer be edited. The diagram shows in real time the effect of the micro-regulation actions ticked in the simulation panel. Contracted zones (Vertical actuation, Phase skipping) visually shorten the cycle, early cut-offs adjust the ends of green, skipped greens remain visible but are crossed with dark hatching, and the micro-regulation actions (Pedestrian priority, Driver assistance signal, Advance arrow) follow the shifts. This mode lets you check the behaviour of the intersection under different combinations of actions before commissioning.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Comments</h4>
                <p>The <strong>Comment</strong> field is attached to each <em>signal group</em>. It lets you annotate an individual row of the diagram with free information (for example a technical note, a configuration reminder, a point to confirm with the client). Each signal group has its own comment, which stays displayed on its row in the diagram. Comments are saved with the project and are common to all signal plans (the same annotation remains valid for every PF of a given signal group).</p>
                <ul>
                    <li><strong>Colouring text:</strong> Select some text, then press <span style={{color: '#4CAF50'}}>+</span> (green) or <span style={{color: '#F44336'}}>−</span> (red).</li>
                    <li><strong>Colouring the whole line:</strong> With no selection, <span style={{color: '#4CAF50'}}>+</span> or <span style={{color: '#F44336'}}>−</span> colours the whole content.</li>
                    <li><strong>Back to white:</strong> If a whole line is already coloured, press <span style={{color: '#4CAF50'}}>+</span> or <span style={{color: '#F44336'}}>−</span> again to remove the colour.</li>
                    <li><strong>Display:</strong> Comments are shown in the dedicated column of the diagram. The <em><VoirMenu chemin="Mise en page → Diagramme → Commentaires">Layout → Diagram → Comments</VoirMenu></em> option hides them globally.</li>
                    <li><strong>Printing:</strong> In the printed report, the <em>Comments</em> box of each signal plan adds them as plain text, one « GF x: » line per commented group. See <em><VoirSection titre="Printing the report" /></em>.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Remarks</h4>
                <p>The <strong>Remarks</strong> field is attached to each <em>signal plan</em> (PF1, PF2, PF3...). It records overall information specific to a signal plan: justification of a cycle time choice, activation times, control scenario, committee approval, etc. Unlike comments (per group), each signal plan has its own remarks, independent of the other plans. Switching PF tab changes the displayed content.</p>
                <ul>
                    <li><strong>Colouring text:</strong> Select some text, then press <span style={{color: '#4CAF50'}}>+</span> (green) or <span style={{color: '#F44336'}}>−</span> (red).</li>
                    <li><strong>Text size:</strong> Select some text, then press <strong>▲</strong> (larger) or <strong>▼</strong> (smaller). Useful to structure the information (larger heading, smaller details).</li>
                    <li><strong>Formatting kept:</strong> If you paste from a word processor (Word, LibreOffice...), the formatting (font size, colours) is preserved.</li>
                    <li><strong>Length:</strong> up to 1,000 characters per signal plan, whatever the number of groups. Line breaks, punctuation and formatting are kept; beyond the height of the diagram, the area scrolls. Once the limit is reached, typing stops; text pasted that is too long is cut to the remaining space.</li>
                    <li><strong>Display:</strong> Remarks are shown in a dedicated area to the right of the diagram. The <em><VoirMenu chemin="Mise en page → Diagramme → Remarques">Layout → Diagram → Remarks</VoirMenu></em> option hides them globally.</li>
                    <li><strong>Printing:</strong> In the printed report, the <em>Remarks</em> box of each signal plan adds them as plain text, with their line breaks. See <em><VoirSection titre="Printing the report" /></em>.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Working with the diagram</h4>
                <ul>
                    <li><strong>Drag and drop:</strong> Move the diagram bars with the mouse (left/right edges to resize)</li>
                    <li><strong>Draggable actions:</strong> Action overlays can also be resized by drag and drop</li>
                    <li><strong>Zoom:</strong> Use the slider in the header</li>
                    <li><strong>Dependencies:</strong> Show the clearance arrows with the "Dependency" button</li>
                    <li><strong>Highlighting:</strong> Hover over an action in the table or the diagram to highlight it (see <em><VoirSection titre="Hover and cross-highlighting" /></em> below)</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Diagram menu</h4>
                <ul>
                    <li><strong>New signal plan:</strong> Creates a blank « New PF » tab, with the same groups and the same matrix: greens (Start, End), DA, micro conditions and variables empty. A dialog then offers the plan's traffic dataset (if there is any data): <em>Associate this dataset</em> associates it without closing the dialog (the button greys out), so you can go on to <em>Suggest the cycle…</em> or <em>Close</em>; <em>Associate and suggest the cycle…</em> does both at once; with no traffic, it invites you to enter it in the Traffic tab.</li>
                    <li><strong>Duplicate:</strong> Creates a new PF tab with a copy of the current diagram</li>
                    <li><strong>Edit diagram:</strong> submenu grouping the operations that rework the diagram: <em><VoirMenu chemin="Diagramme → Modification du diagramme → Déplacer un groupe de feu">Move a signal group</VoirMenu></em>, <em><VoirMenu chemin="Diagramme → Modification du diagramme → Glisser">Shift</VoirMenu></em>, <em><VoirMenu chemin="Diagramme → Modification du diagramme → Insérer">Insert</VoirMenu></em>, <em><VoirMenu chemin="Diagramme → Modification du diagramme → Réduire">Reduce</VoirMenu></em> and <em><VoirMenu chemin="Diagramme → Modification du diagramme → Intégrer un bi-Carrefour">Add a twin intersection</VoirMenu></em> (or <em><VoirMenu chemin="Diagramme → Modification du diagramme → Rétablir en uni-carrefour">Revert to single intersection</VoirMenu></em>), described below.</li>
                    <li><strong>Shift:</strong> Shifts all groups by a given number of seconds</li>
                    <li><strong>Insert:</strong> Inserts time into the cycle at a given position</li>
                    <li><strong>Reduce:</strong> Removes a time range from the cycle at a given position</li>
                    <li><strong>Move a group:</strong> Moves a group to a new position. <em>This action automatically synchronises the data (diagram, matrix, actions, traffic data) in all signal plans.</em> The dialog stays open after each move so you can chain several operations; only the close cross or the Cancel button closes it.</li>
                    <li><strong>Add a twin intersection:</strong> Visually splits the intersection into two zones by designating a separating signal group. A horizontal and vertical white line appears in the intergreen matrix (Form tab and Matrix tab), as well as a white separating line in the signal plan diagram. The menu then switches to « Revert to single intersection » to remove the separation. This option is saved with the project.</li>
                    <li><strong>Design assistant:</strong> Suggests a cycle time from the traffic and the critical groups of each phase, then the placement of the associated groups, the vertical actuations, the early cut-offs and the bus rest points (see the <VoirSection titre="Design assistant">section of the same name</VoirSection>)</li>
                    <li><strong>AI review:</strong> Prepares the request handed to a Molted AI agent, with or without an open project (see the <VoirSection titre="AI review">section of the same name</VoirSection>)</li>
                    <li><strong>Scenarios:</strong> submenu listing the simulation scenarios saved in the project's signal plans; greyed out until a plan has saved one. Choosing a scenario activates the signal plan that holds it, opens it and shows the simulation (see « <VoirSection titre="Simulation" /> »)</li>
                    <li><strong>Options:</strong> Shows the visual legend of the actions</li>
                </ul>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapter 4 — Micro-regulation</h3>

            <section id="help-actions" className="help-section">
                <h4>Micro-regulation conditions table</h4>
                <AideFigure nom="conditions.webp" zoom="zoom-conditions.webp" legende="The conditions of plan ACTUEL: actions, ranges, Action GF and indexed micro variables." />
                <ul>
                    <li><strong>GF:</strong> Signal group concerned by the action</li>
                    <li><strong>Action:</strong> Action type (drop-down list)</li>
                    <li><strong>Description:</strong> Free description (30 characters max)</li>
                    <li><strong>Start/End:</strong> Start and end times of the action in the cycle</li>
                    <li><strong>Abbr:</strong> Abbreviation shown on the diagram</li>
                    <li><strong>Action_Micro:</strong> Micro-regulation action applied to the diagram (40 characters)</li>
                    <li><strong>Range 1/2:</strong> Groups bounding the vertical zone (Actuation)</li>
                    <li><strong>Action GF 1-4:</strong> Groups linked to the action (Early cut-off, Skipping)</li>
                </ul>
                <p>The <strong>Description</strong>, <strong>Abbr</strong> and <strong>Action_Micro</strong> columns are <strong>resizable</strong>: drag the handle to the right of their header to adjust the width (the other columns do not move); double-click the handle to return to the default width. The chosen widths are saved with the project.</p>
            </section>

            <section className="help-section">
                <h4>Micro-regulation actions</h4>
                <p>Defines special actions on the diagram. Hover over a row to highlight the corresponding action in the diagram (and vice versa).</p>
                <ul>
                    <li><strong>Vertical actuation:</strong> Green time adaptation zone (blue rectangle). Use Range1/Range2 to define the groups concerned.</li>
                    <li><strong>Flow control:</strong> Commonly used at roundabouts to control certain upstream approaches in favour of the entry to be given priority. Shows a flashing amber/grey bar from START to (START + lead-in, bounded by the Mini field), then amber for the amber duration, then red until END. Outside this range, the signal flashes amber/grey until the next START: a signal is never dark. A rest point falling within the range holds the current state for the whole wait: the zone is lengthened accordingly and the following ones are pushed back. On the intersection image, the group's animated arrow follows these phases and remains visible even without Start/End in the form; in simulation, it takes the colour of the diagram.</li>
                    <li><strong>Second window:</strong> Second green phase (dark green + amber). Creates an additional bar on the group's row.</li>
                    <li><strong>Phase skipping:</strong> Phase that can be skipped (transparent grey rectangle over the full height).</li>
                    <li><strong>Skipping:</strong> Skipping linked to a specific group. Set GF (source) and Action GF 1 (target) to show the dependency arrows. If the Start and End values are filled in, the hatched rectangle is placed on that range instead of the group's default green phase, which lets you target a second window.</li>
                    <li><strong>Early start:</strong> Brings forward the change to green (green hatched bar).</li>
                    <li><strong>Early cut-off:</strong> Brings forward the change to red (orange brace under the bar). The red Action GF arrows start from the end of this brace, including in simulation and in exports. Adding one or more signal groups in Action GF in effect creates shifts.</li>
                    <li><strong>Driver assistance signal:</strong> Driver information signal (flashing amber + steady blue).</li>
                    <li><strong>Bandwidth start/end:</strong> Dashed line showing the synchronisation at opening or closing between 2 signal groups.</li>
                    <li><strong>Pedestrian priority:</strong> Action giving priority to pedestrians.</li>
                    <li><strong>Instant Co:</strong> Synchronisation point in the cycle. If Range 1/2 are not filled in, it applies to all groups.</li>
                    <li><strong>Rest point:</strong> Rest point in the cycle: during the wait, the flow control bars extend the held zone and their arrows keep that state, without starting to flash again. If Range 1/2 are not filled in, it applies to all groups. When it is created, the Description receives « attente maxi 10 secondes »: the number, in purple, is the rest duration applied in simulation, editable by hand (30 s at most). The number is read just after « maxi » or « max » (« maxi 15'' »), or just before (« 12'' max »). If the Description column was hidden, it switches to <em>Automatic</em> to show the suggested text.</li>
                    <li><strong>BTS sync:</strong> Synchronisation with the BTS system. If Range 1/2 are not filled in, it applies to all groups.</li>
                </ul>
                <p><strong>Marker arrows:</strong> a Rest point, a BTS sync or an Instant Co is drawn as two vertical arrows at its time. The top arrow sits in the seconds bar: it remains visible when the diagram rows scroll, whatever the range. The bottom arrow sits below the last group of the range, and below the diagram when printed. Both can be hovered to show the second in the tooltip and dragged to move the time.</p>
                <p><strong>DIASER variables (Bus priority).</strong> The micro-regulation actions dedicated to bus priority rely on the variables defined by the <strong>DIASER</strong> standard, the standard exchange protocol between the intersection controller and public transport vehicles. They are entered in the <code>Action_Micro</code> and <code>Description</code> columns.</p>

                <h5 style={{ marginTop: '20px', marginBottom: '10px', color: '#aaa' }}>Symbol legend</h5>
                <div className="legend-container" style={{ gap: '8px' }}>
                    <div className="legend-item">
                        <div className="legend-preview legend-adaptatif"></div>
                        <span>Vertical actuation</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-controle-flot">
                            <div className="legend-cf-intermittent"></div>
                            <div className="legend-cf-orange"></div>
                            <div className="legend-cf-red"></div>
                        </div>
                        <span>Flow control</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-bande-debut">
                            <svg viewBox="0 0 80 20" preserveAspectRatio="none">
                                <line x1="5" y1="2" x2="58" y2="16" stroke="#00cc00" strokeWidth="0.8" strokeDasharray="4,3" />
                                <path d="M58,16 L68,18 L62,10 Z" fill="#00cc00" />
                            </svg>
                        </div>
                        <span>Bandwidth start</span>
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
                        <span>Skipping</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-escamotage"></div>
                        <span>Phase skipping</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-fermeture">
                            <span className="brace-point"></span>
                        </div>
                        <span>Early cut-off</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-bande-fin">
                            <svg viewBox="0 0 80 20" preserveAspectRatio="none">
                                <line x1="5" y1="2" x2="58" y2="16" stroke="#00cc00" strokeWidth="0.8" strokeDasharray="4,3" />
                                <path d="M58,16 L68,18 L62,10 Z" fill="#00cc00" />
                            </svg>
                        </div>
                        <span>Bandwidth end</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-instant-co"></div>
                        <span>Instant Co</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-ouverture"></div>
                        <span>Early start</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-point-repos"></div>
                        <span>Rest point</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-priorite-pietons"></div>
                        <span>Pedestrian priority</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-lucarne"></div>
                        <span>Second window</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-signa">
                            <div className="legend-signa-orange"></div>
                            <div className="legend-signa-blue"></div>
                        </div>
                        <span>Driver assistance signal</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-synchro-bts"></div>
                        <span>BTS sync</span>
                    </div>
                </div>
            </section>

            <section className="help-section">
                <h4>“Bus priority” panel</h4>
                <p>
                    TraCflux treats public transport priority as an integral part of
                    micro-regulation, not as an add-on module on the
                    periphery. The tool provides the modelling vocabulary — approach
                    time (DA), maximum bus waiting time (TMAB), time spent in the phase
                    (TPPh), before-green (AVer) — and the associated mechanisms — green
                    extension and early start, phase skipping, rest point — to
                    give the bus a <strong>clear</strong> time advantage. The philosophy
                    is unchanged: the application represents and highlights the strategy
                    you design; it does not impose it or calculate it for you. The
                    intergreens and the consistency of the cycle remain the reference — bus
                    priority fits within them without ever bypassing them.
                </p>
            </section>

            <section className="help-section">
                <h4>Conflict detection</h4>
                <p>The application automatically detects conflicts between opposing groups:</p>
                <ul>
                    <li><strong>Insufficient clearance:</strong> The time between the end of green of one group and the start of green of another is shorter than the time required in the matrix.</li>
                    <li><strong>Overlapping green phases:</strong> Two opposing groups have overlapping green phases.</li>
                    <li><strong>Second window overlaps green:</strong> A second window overlaps the green phase of an opposing group.</li>
                    <li><strong>Overlapping second windows:</strong> Two second windows of opposing groups overlap.</li>
                </ul>
                <p><em>Note: Overlap conflicts are automatically ignored when a Skipping or Phase skipping is defined between the two groups concerned.</em></p>
            </section>

            <section className="help-section">
                <h4>Hover and cross-highlighting</h4>
                <p>The same signal group is represented in several places at once: a row in the diagram, a row in the form, a row in the Traffic data, one or more arrows on the intersection plan. Hovering links them: <strong>placing the mouse on one of these representations highlights all the others.</strong></p>
                <ul>
                    <li><strong>Hovering over an arrow on the plan</strong> tints the group's row in the diagram, brings out all its phase bars, and highlights its row in the form and in the Traffic data.</li>
                    <li><strong>Hovering over a diagram row</strong> lights up the corresponding arrows on the intersection plan.</li>
                    <li><strong>Hovering over a Traffic data row</strong> has the same effect, and flags with a red tint a group whose capacity is exceeded.</li>
                    <li><strong>Hovering over a micro-regulation action</strong>, in its table or in the simulation panel, outlines its overlay in the diagram with a yellow border.</li>
                </ul>
                <p>On the intersection plan, the hovered arrow is surrounded by a gently pulsing halo. Its colour adapts to the image background: <strong>magenta on a light plan</strong>, <strong>white on a dark aerial view</strong>. It is not a display fault if it changes when moving from one intersection to another — a white halo would be invisible on a line drawing, a bright colour less distinct on a photo.</p>
                <p><strong>These links cross detached windows, in both directions.</strong> The intersection plan placed on a second screen reacts to hovering over the diagram left on the first, and vice versa. The same goes for the diagram mirror, the form and the Traffic data: a detached window is not a frozen copy, it stays linked to the rest.</p>
                <p><strong>An arrow only reacts on its outline</strong>, with a few pixels of margin to make it easy to target, whatever its size and orientation. The empty square around it lets the mouse reach neighbouring arrows: moving from one arrow to another moves the highlight immediately, even on a dense plan. The same applies in the detached window and, with the <em>Signals</em> box, on the drawn signal. Where two arrows cross, the one on top responds.</p>
                <p><em>If your system is set to “reduce motion”, the halo stays displayed but does not pulse.</em></p>
            </section>


            <section className="help-section">
                <h4>Intersection image</h4>
                <p><strong>Loading a background plan:</strong> Click the <em>Load / change image</em> button in the Intersection image area. The menu offers three sources: <strong>Browse…</strong> (select a file), <strong>Screen capture…</strong> (capture an image of your whole screen, a window or a tab — handy for grabbing a map or plan displayed in another application) or <strong>Paste (clipboard)…</strong>. To capture only a <em>specific area</em>, use the Windows snipping tool (<strong>Win+Shift+S</strong>), which lets you draw a rectangle, then choose <strong>Paste (clipboard)…</strong>. Screen capture and pasting require a secure context (localhost or HTTPS). In every case the image goes through the same processing (optimisation, cropping). Accepted file formats are the main web formats supported by your browser:</p>
                <ul>
                    <li><strong>JPEG</strong> (.jpg, .jpeg) — recommended for <em>aerial photos</em> (Géoportail, Google Maps, cadastral maps, IGN, drones…) and screenshots of CAD software</li>
                    <li><strong>PNG</strong> (.png) — recommended for <em>line drawings, diagrams and sharp screenshots</em> with a transparent or white background</li>
                    <li><strong>SVG</strong> (.svg) — vector format, ideal for <em>drawings exported from AutoCAD, Illustrator</em> or other vector tools (stays sharp at any zoom)</li>
                    <li><strong>WebP, GIF, BMP, AVIF</strong> — also accepted (common web formats)</li>
                </ul>
                <p><strong>Automatic optimisation:</strong> on import, the image is automatically resized and re-encoded as WebP to keep the project light, without impairing the legibility of the background plan. A message at the bottom right confirms the saving (for example “848 KB → 279 KB”). <strong>SVG</strong> (vector) images are kept as they are. Optimisation happens only once, on import: the image is not recompressed afterwards. It remains embedded in base64 in the saved project; the source image on your disk is never modified.</p>
                <p>Note on unsupported formats: <strong>TIFF / GeoTIFF</strong> (.tif), <strong>HEIC</strong> (iPhone photos) and other specialised formats are not displayed by browsers. Convert them to JPEG or PNG beforehand (most image viewers, or an export from a GIS, can do this).</p>

                <p>Once loaded, the image shows the signal group arrows with a dynamic colour code:</p>
                <ul>
                    <li><strong>Hovering over the diagram:</strong> As you hover over the diagram, the arrows change colour according to the phase at the hovered instant:
                        <ul>
                            <li><span style={{color: '#00cc00'}}>Green</span>: normal green phase</li>
                            <li><span style={{color: '#00aa00'}}>Dark green</span>: second window active</li>
                            <li><span style={{color: '#ff9900'}}>Amber</span>: amber phase</li>
                            <li><span style={{color: '#cc0000'}}>Red</span>: red phase</li>
                        </ul>
                    </li>
                    <li><strong>Simulation mode:</strong> The arrows follow the time of the running simulation</li>
                    <li><strong>Phase skipping:</strong> When skipping is active, the target group's arrow turns amber then red during the cut-off period</li>
                    <li><strong>Removed movement:</strong> a group with no green start or end in the plan's diagram — a left turn dropped when traffic is light, for example — no longer shows its arrow or its number on the plan, including in the detached window. The arrow comes back by itself as soon as it is given green again. In simulation, a skipped group disappears in the same way. The signal follows the same rule: in Signals view, the signal head of a group without green is not drawn.</li>
                    <li><strong>Moving with the keyboard:</strong> Select an arrow by clicking on its line, then use the arrow keys (left, right, up, down) to move it point by point. The focus must be on the intersection image (does not work when the image is detached).</li>
                    <li><strong>Drag and drop:</strong> Click and hold on an arrow's line to move it. The arrow follows the mouse without re-centring on the click point. A click next to the line counts as a click on the image.</li>
                </ul>
                <p><strong>Arrow and Signals checkboxes:</strong> “Arrow” shows the group arrows, with their numbers and names. “Signals” shows instead an ISR signal head for each group whose <em>Signal</em> field is filled in on the form, based on the ISR figures (book 1, part 6). The two views are <strong>mutually exclusive</strong>: ticking one unticks the other; both can also be left unticked. In Signals view, only groups that have a signal are drawn — a group without a signal disappears — and the phasing bubbles do not change. The group number moves to the top right corner of the signal head. The Signals checkbox is greyed out until at least one group has a signal.</p>
                <ul>
                    <li><strong>Colour:</strong> The signal head follows the group's state like the arrow does, when hovering over the diagram as in simulation. A signal only shows the aspects it actually has, however: the pedestrian signal goes from green to red without amber, and the R17 or R18 signal stays white (vertical or slanted bar for green, disc for amber, horizontal bar for red).</li>
                    <li><strong>Flashing amber:</strong> Signals R15, R16, R19 and those whose green is replaced by flashing amber (R11j, R13bj, R13cj, R22j…) only flash during playback; when stopped, they show steady amber. Outside the group's green, signals R15, R16 and R19, which have a single lamp, are off.</li>
                    <li><strong>Settings:</strong> While the checkbox is ticked, the settings are greyed out for all groups: rotation, zoom, length, return, group and deletion only apply to arrows, and double-clicking no longer rotates anything. Group names are hidden and their checkbox is greyed out. Tick Arrow to get the arrows and their settings back, with the same values. The signal stays in place and moves like the arrow. It takes half the arrow's zoom so the plan remains visible; on pedestrian and cycle crossings its size is fixed, at 0.8 on that same setting.</li>
                </ul>

                <p>Hovering over an arrow surrounds it with a halo and highlights the group everywhere else — diagram, form, Traffic data. See <em><VoirSection titre="Hover and cross-highlighting" /></em>.</p>
            </section>

            <section className="help-section">
                <h4>Keyboard shortcuts</h4>

                <p><strong>Project</strong></p>
                <ul>
                    <li><strong>Ctrl+N:</strong> New project (resets the application)</li>
                    <li><strong>Ctrl+O:</strong> Open a project</li>
                    <li><strong>Ctrl+S:</strong> Save the project</li>
                </ul>

                <p><strong>Edit</strong></p>
                <ul>
                    <li><strong>Ctrl+Z:</strong> Undo the last action</li>
                    <li><strong>Ctrl+Y</strong> (or <strong>Ctrl+Shift+Z</strong>) <strong>:</strong> Redo the last undone action</li>
                </ul>

                <p><strong>Diagram</strong></p>
                <ul>
                    <li><strong>Alt+A:</strong> Sets or removes a <em>phase switch</em> on a group. First click the group label, to the left of its row, to give it the focus.</li>
                    <li><strong>Alt+E:</strong> Sets or removes a <em>skip</em>, in the same way. Both shortcuts toggle: pressing again removes the marker.</li>
                </ul>

                <p><strong>Intersection image</strong></p>
                <ul>
                    <li><strong>Arrow keys:</strong> Move the selected arrow on the intersection image point by point (the image must have the focus)</li>
                </ul>

                <p><strong>Comments and Remarks</strong></p>
                <ul>
                    <li><strong>+</strong> and <strong>−</strong>: Colour the selected text green or red (see the <VoirSection titre="Comments" /> and <VoirSection titre="Remarks" /> sections)</li>
                    <li><strong>▲</strong> and <strong>▼</strong>: Enlarge or reduce the selected text in the Remarks</li>
                </ul>

                <p><strong>Help</strong></p>
                <ul>
                    <li><strong>Ctrl+F:</strong> Places the cursor in the help search box, when the help is open</li>
                    <li><strong>Enter</strong> / <strong>Shift+Enter:</strong> Next / previous match</li>
                    <li><strong>Esc:</strong> Clears the search</li>
                </ul>

                <p><strong>View</strong></p>
                <ul>
                    <li><strong>Ctrl + mouse wheel</strong> (or <strong>Ctrl +</strong> / <strong>Ctrl −</strong>) <strong>:</strong> Browser zoom — enlarges the whole interface, text and fields included. Applies independently in each detached window. Not to be confused with <em>Diagram stretch</em>, which stretches the time scale without changing the text size.</li>
                </ul>

                <p>The element with keyboard focus is always marked by a visible outline, whose colour follows the theme chosen in <em><VoirMenu chemin="Mise en page → Options de contraste">Layout → Contrast options</VoirMenu></em>.</p>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapter 5 — Other actions</h3>

            <section className="help-section">
                <h4>Opening and saving projects</h4>
                <ul>
                    <li><strong>Autosave:</strong> Data is saved automatically in the browser (local storage)</li>
                    <li><strong>New project:</strong> The <VoirMenu chemin="Fichier → Nouveau projet">File → New project</VoirMenu> menu resets the application (only active if the project has been modified)</li>
                    <li><strong>Open a project:</strong> The <VoirMenu chemin="Fichier → Ouvrir un projet">File → Open project...</VoirMenu> menu loads a JSON file from disk. Recent folders are offered in a submenu.</li>
                    <li><strong>Restore a recent project:</strong> The <VoirMenu chemin="Fichier → Restaurer un projet récent…">File → Restore a recent project…</VoirMenu> menu reloads a project saved automatically in the browser. The window's <strong>i</strong> button reminds you that these are the latest versions saved on this computer: check that a shared project has not been modified in the meantime by another user.</li>
                    <li><strong>Save:</strong> The <VoirMenu chemin="Fichier → Sauvegarder">File → Save</VoirMenu> menu exports the project in JSON format to disk. Recent folders are offered in a submenu.</li>
                    <li><strong>Firefox, Safari and Brave:</strong> These browsers do not have the Open / Save dialogs of Chrome and Edge (Brave disables them to protect privacy). <em>Open project</em> uses the standard file picker, and <em>Save</em> downloads the JSON file under the project name into the downloads folder — unless the browser is set to ask where to save (Firefox: Settings → General → Files and Applications; Brave: Settings → Downloads). Recent folders are not offered there.</li>
                    <li><strong>Excel import:</strong> The <VoirMenu chemin="Fichier → Importer → Projet Excel...">File → Import → Excel project...</VoirMenu> menu loads data from an Excel file (.xlsx). Recent folders are offered in a submenu.</li>
                </ul>
                <h5 style={{ marginTop: '15px', marginBottom: '10px', color: '#aaa' }}>Save safety</h5>
                <p>The application includes safeguards against data loss:</p>
                <ul>
                    <li><strong>Data validation:</strong> Saving is refused if the groups, signal plans or conflict matrix are empty</li>
                    <li><strong>Corruption detection:</strong> Warning if the data to be saved looks abnormally small</li>
                    <li><strong>Automatic backup:</strong> A backup copy is created before overwriting an existing save</li>
                    <li><strong>Safety confirmation:</strong> Confirmation is requested if the new save is significantly smaller than the previous one</li>
                    <li><strong>Error handling:</strong> Explicit error messages if something goes wrong (insufficient space, invalid data)</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Interoperability</h4>
                <p>The <VoirMenu chemin="Fichier → Importer">File → Import</VoirMenu> and <VoirMenu chemin="Fichier → Exporter">File → Export</VoirMenu> menus carry the intended development path for exchanging traffic signal programming data with other systems, whether proprietary or open.</p>
                <p>The long-term aim is to make it easier to bring signal plans into and out of TraCflux from the main environments on the market, avoiding re-entry and smoothing the work of traffic engineers. This interoperability is a major potential of the tool and a way of opening it up to the existing ecosystem.</p>
                <p><em>This feature is not operational in the current version: it is presented as a product direction.</em> The only exception, at draft stage: importing DiagFeux projects, described in <em><VoirSection titre="DiagFeux import" /></em>.</p>
            </section>

            <section className="help-section">
                <h4>External links</h4>
                <p>The <VoirMenu chemin="Fichier → Liens externes">File → External links</VoirMenu> menu lets you create shortcuts to files or URLs associated with the project:</p>
                <ul>
                    <li><strong>Add a link:</strong> Enter a name and a path (local file or URL)</li>
                    <li><strong>Path format:</strong>
                        <ul>
                            <li>URL: <code>https://example.com</code></li>
                            <li>Local file: <code>C:\Documents\plan.pdf</code></li>
                        </ul>
                    </li>
                    <li><strong>Open a link:</strong> Double-click the link to open it</li>
                    <li><strong>PDF files:</strong> Open directly in the browser (built-in viewer)</li>
                    <li><strong>Saving:</strong> Links are saved with each project (not globally)</li>
                </ul>
                <p><em>Note: For security reasons, the browser cannot launch external applications (Word, Excel). These files will be offered for download.</em></p>
            </section>

            <section className="help-section">
                <h4>Printing the report</h4>
                <p>The <strong><VoirMenu chemin="Fichier → Imprimer le projet...">File → Print project...</VoirMenu></strong> menu opens a dialog for selecting the sections to include in the printed report, and the page orientation.</p>
                <AideFigure nom="dossier.webp" petite legende="The report print window: page orientation and sections to include, signal plan by signal plan." />
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Page orientation: landscape or portrait</h5>
                <p>The selector is at the top of the dialog. <strong>Landscape</strong> is the default: it gives the diagram the width a long cycle needs. <strong>Portrait</strong> offers 190 mm of usable width instead of 277, but 240 mm of height instead of 148 — better suited to pages of tables. The chosen orientation is saved with the project.</p>
                <p>The choice depends on the cycle time, following a simple rule. Each orientation has a <strong>reference cycle</strong>: 120 seconds in landscape, 80 in portrait. Below this threshold, one second always takes the same width, whatever the signal plan — so two plans of different durations remain comparable with a ruler. Above it, the diagram is compressed to fit on the page.</p>
                <p>In other words: an intersection with a long cycle calls for landscape, otherwise the diagram is cramped; an intersection with a short cycle benefits from portrait, which leaves more height for the tables and the matrix.</p>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Selecting sections</h5>
                <p>The dialog presents checkboxes organised on two levels:</p>
                <ul>
                    <li><strong>Global sections</strong> (main level):
                        <ul>
                            <li><em>Intersection image:</em> Photo or drawing of the intersection with the signal group arrows</li>
                            <li><em>GF numbers:</em> Shows the signal group numbers on the image (option available if the image contains arrows). On the printed page, the shape around the number indicates the type of movement: <strong>rectangle</strong> for a vehicle flow, <strong>triangle</strong> for a pedestrian crossing, <strong>circle</strong> for a pedestrian priority (PP movement), which is neither</li>
                            <li><em>Form:</em> Table of groups with their parameters (type, movement, durations)</li>
                            <li><em>Safety matrix:</em> Global matrix of clearance times between signal groups, across all signal plans</li>
                            <li><em>Intergreen matrix:</em> Clearance matrix between conflicting groups for the active signal plan</li>
                        </ul>
                    </li>
                    <li><strong>Sections per signal plan</strong> (one row per PF):
                        <ul>
                            <li>Each signal plan has its own checkbox</li>
                            <li>Validated plans are shown in green and ticked by default; the others are unticked</li>
                            <li>Ticking/unticking a plan automatically enables/disables its sub-options</li>
                        </ul>
                    </li>
                    <li><strong>Sub-options per plan</strong> (indented under each PF):
                        <ul>
                            <li><em>Comments:</em> The comments of the plan's groups, one “GF x:” line per commented group. Only offered if the plan has comments</li>
                            <li><em>Remarks:</em> The plan's remarks, with their line breaks. Only offered if the plan has remarks</li>
                            <li><em>Empty sections:</em> Intersection image, Bubble phasing diagram (all instants at 0), Micro variables, Traffic data and Spare capacity (empty traffic dataset) remain in the list, but greyed out and unticked; they are not printed. Comments and remarks are printed as plain text, in the report font, without colour or size</li>
                            <li><em>Micro-regulation conditions:</em> Table of the plan's micro-regulation actions</li>
                            <li><em>Micro variables:</em> The plan's custom micro-regulation variables</li>
                            <li><em>Bubble phasing diagram:</em> Graphical representation of the plan's phases as bubbles on the intersection image (available if the image and arrows exist)</li>
                            <li><em>Traffic data and capacity:</em> Table of the traffic data associated with the plan</li>
                            <li><em>Spare capacity:</em> Capacity offered, degree of saturation, spare capacity, average delay and queue, movement by movement</li>
                        </ul>
                    </li>
                    <li><strong>Scenarios</strong> (last checkbox in the list):
                        <ul>
                            <li>Lists the <strong>saved scenarios</strong> of each signal plan, grouped by plan, with their number of actions and their simulated cycle; “All ticked” and “All unticked”, which are mere ticking shortcuts, are not included</li>
                            <li>Each scenario is <strong>recalculated on its plan</strong>, from its saved version — not from the boxes ticked on screen</li>
                            <li>The first time this dialog is opened, the chosen scenario of each plan starts ticked; after that, your choices are saved with the project. The <em>Scenarios</em> checkbox ticks or unticks everything</li>
                            <li>It stays inactive as long as no scenario is saved in the Simulation tab</li>
                            <li><em>For each ticked scenario</em>, options common to all:
                                <ul>
                                    <li><em>Simulated diagram:</em> Titled with the scenario, its plan and its simulated cycle, with the difference from the nominal cycle</li>
                                    <li><em>Action list:</em> The actions taken into account by the simulation, each with its tick; excluded actions remain visible, in grey</li>
                                    <li><em>Conflict list:</em> The conflicts of the simulated diagram, ticked skips deducted</li>
                                    <li><em>Traffic data and capacity calculation:</em> The on-screen table, fed with the simulated times, with the plan's traffic dataset</li>
                                    <li><em>Spare capacity:</em> Same formulas, groups at simulated times; groups inhibited by an action no longer show any capacity, as in the traffic table</li>
                                </ul>
                            </li>
                            <li><em>Scenario comparison table:</em> One page per signal plan, one row per ticked scenario, the first recalling the nominal plan — actions, simulated cycle, conflicts, critical movement, degree of saturation and spare capacity, in the spare capacity colours</li>
                        </ul>
                    </li>
                </ul>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Layout of the printed document</h5>
                <p>The report is structured as follows:</p>
                <ul>
                    <li><strong>Title page:</strong> Intersection name</li>
                    <li><strong>Global sections:</strong> Intersection image, form, safety matrix and intergreen matrix (if ticked)</li>
                    <li><strong>For each ticked plan:</strong> Signal plan diagram, followed by its micro-regulation conditions, micro variables, bubble phasing diagram, traffic/capacity data and spare capacity (according to the ticked sub-options)</li>
                    <li><strong>Scenarios</strong> (if any are ticked): After their signal plan — even if its diagram is unticked — first the plan's comparison table, then each scenario: simulated diagram, actions, conflicts, traffic and spare capacity according to the options</li>
                    <li><strong>Footer:</strong> “TraCflux” and the version number, at the bottom left of each page</li>
                </ul>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Recommended print settings</h5>
                <ul>
                    <li><strong>Colour:</strong> Select "Colour" to print the diagram bars in colour</li>
                    <li><strong>Margins:</strong> Select "Minimum" or "None" to maximise space</li>
                    <li><strong>Background graphics:</strong> Enable this option to print the phase bar colours and the grid</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>PNG export</h4>
                <p>The <strong><VoirMenu chemin="Fichier → Exporter en PNG">File → Export as PNG</VoirMenu></strong> menu offers a submenu for capturing seven views of the application separately:</p>
                <ul>
                    <li><strong>Form:</strong> the table of groups (name, type, movement, durations, minimum green) as displayed in the Form tab</li>
                    <li><strong>Diagram:</strong> the timing diagram of the active signal plan (without the comments/remarks side panels, which are hidden in the PNG)</li>
                    <li><strong>Intergreen matrix:</strong> the clearance time matrix, in full (the export does not depend on the area visible on screen if the matrix is wider than the window)</li>
                    <li><strong>Micro-regulation conditions:</strong> the action table of the active signal plan</li>
                    <li><strong>Intersection image:</strong> the image area alone, without the title bar and without the editing controls</li>
                    <li><strong>Capacity used:</strong> the capacity table with a formatted title “Capacity used per signal group — Diagram &lt;PF&gt; / with traffic &lt;active dataset&gt;” (in place of the editing header normally displayed)</li>
                    <li><strong>Bubble phasing diagram:</strong> the circular representation of the active plan's phases</li>
                </ul>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Availability</h5>
                <p>Each submenu entry is <strong>clickable only if the corresponding view is currently displayed on screen</strong>. Otherwise it is greyed out and a tooltip explains what to enable. For example, “Capacity used” is only clickable when the Traffic tab is open; “Bubble phasing diagram” only in Bubble phasing mode; and so on.</p>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>PNG rendering</h5>
                <p>Whatever theme is active in the application (Dark, Sepia, Night blue, etc.), <strong>the PNG is always generated in the light theme (black on white)</strong>. Rationale: avoid solid black areas when printing on paper (ink saving, legibility). Font sizes are adjusted so that the content fits within the original proportional columns.</p>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Download and clipboard</h5>
                <p>On click, the PNG is <strong>simultaneously</strong>:</p>
                <ul>
                    <li>📥 <strong>Downloaded</strong> to your Downloads folder (name: <code>{`{Project}_{PF}_{View}_{date}.png`}</code>)</li>
                    <li>📋 <strong>Copied to the clipboard</strong> — a simple <kbd>Ctrl+V</kbd> in Word, PowerPoint, an email or any graphics tool pastes the image directly without going through the file</li>
                </ul>
                <p>A confirmation toast shows the file name and the clipboard status. If copying to the clipboard fails (Safari, insecure HTTP context, permission denied), the download still works and the toast says so.</p>
            </section>

            <section className="help-section">
                <h4>DiagFeux import</h4>
                <p>The <strong><VoirMenu chemin="Fichier → Importer → Projet DiagFeux (.dfe)">File → Import → DiagFeux project (.dfe)</VoirMenu></strong> menu takes over a study carried out with DiagFeux, the software from CERTU (now Cerema), to avoid re-entering it. This feature is still a <strong>draft</strong>: it has not yet been tested against a real <code>.dfe</code> file. The result is a starting point to be checked, not a faithful conversion.</p>
                <ol>
                    <li><strong>Choose the file.</strong> A confirmation recalls this caveat and, if a project is open, that it will be replaced: save it first.</li>
                    <li><strong>Read the points to check.</strong> At the end of the import, a window lists what needs checking or has not been imported.</li>
                    <li><strong>Check the project.</strong> The file's offsets and clearances are kept as they are: any conflicts are shown in TraCflux and remain to be dealt with.</li>
                </ol>
                <ul>
                    <li><strong>Imported:</strong> the groups, with their type deduced from the signal; the operating plans and their cycle, each in its own tab, up to 15, with the final scenario displayed on opening; offsets and green times; intergreen matrices; intersection properties and dates.</li>
                    <li><strong>Traffic:</strong> volumes whose assignment to a group is certain are aggregated per group, without counting a shared movement twice. The others, especially in spreadsheet mode, are kept in the project comments.</li>
                    <li><strong>Phasing:</strong> each group becomes independent. A row can stay green over two consecutive phases, including across the end of the cycle. Disjoint openings, or presence in every phase, are rejected when they cannot be converted faithfully.</li>
                    <li><strong>Minimum greens:</strong> in TraCflux they are common to all plans. If they differ between scenarios, the maximum is kept and the source values are listed in the plans' remarks.</li>
                    <li><strong>Not imported:</strong> the geometry (arms, lanes, islands, pedestrian crossings, background plan). Load an image in <em>Intersection image</em> and place the group arrows on it.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Excel import</h4>
                <p>
                    The application includes an Excel (<code>.xlsx</code>) import able to
                    load the complete configuration of an intersection in one go
                    (groups, signal plans, clearance matrix, traffic data).
                    However, this importer is <strong>designed for one specific Excel
                    file structure</strong> — the one historically used by the
                    author for his own projects. It cannot be used as it stands
                    on Excel files from other practices or other tools:
                    each organisation has its own conventions for sheets,
                    columns and naming.
                </p>
                <p>
                    A <strong>tailored import remains possible</strong>, provided a
                    <strong> specific development</strong> is carried out based on
                    exact knowledge of the source file structure. This option
                    becomes relevant when <strong>migrating an asset base</strong> to
                    TraCflux, when the number of projects to take over makes
                    manual re-entry unrealistic.
                </p>
                <p>
                    The recommended channel is then the project's GitHub repository: an issue
                    describing the need (number of projects concerned, anonymised sample
                    file, sheet format) makes it possible to discuss or contribute
                    an <em>open source</em> development. TraCflux's native <code>.json</code> format
                    serves as the target structure — the added value of a
                    parser lies solely in reading your source Excel format correctly.
                </p>
                <p>
                    <strong>Security — files from external sources:</strong> only import <code>.xlsx</code>
                    files of known origin (your own sheets or those
                    of identified colleagues). The reading library used (<code>xlsx</code>
                    / SheetJS) has two known vulnerabilities with no fix published on the
                    official npm registry. A malicious file opened through the import could
                    disrupt the browser tab. In TraCflux's local, single-user use,
                    the risk is low (phishing-type vector) and there is no risk to
                    the operating system. The FAQ and the README describe the situation in detail.
                </p>
                <h5 style={{ marginTop: '14px', marginBottom: '8px', color: '#aaa' }}>Structure expected by the supplied importer</h5>
                <p>For information (an example, not a standard):</p>
                <ul>
                    <li><strong>Formulaire sheet:</strong> signal groups (name, type, durations)</li>
                    <li><strong>PF sheet:</strong> Diagram and clearance matrix for each signal plan</li>
                    <li><strong>Trafic sheet:</strong> Traffic data per group — a column <em>X</em> for the lane coefficient (Coef), a column <em>Y</em> for a first dataset (name held in a dedicated header cell), and optionally a column <em>Z</em> for a second dataset.</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Authentication</h4>
                <p>The application requires you to log in to access its features:</p>
                <ul>
                    <li><strong>First user:</strong> The first account created automatically becomes administrator</li>
                    <li><strong>Permission levels:</strong></li>
                    <ul>
                        <li><em>Read only:</em> Viewing only (open, print, green wave)</li>
                        <li><em>Partial editing:</em> Open, save, import Excel, print, duplicate</li>
                        <li><em>Full editing:</em> All features + user management</li>
                    </ul>
                    <li><strong>User management:</strong> "Users" menu (admin only) to create, edit or delete accounts</li>
                    <li><strong>Import/Export:</strong> The user list can be exported and imported as JSON</li>
                </ul>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapter 6 — Design and optimisation aids</h3>

            <section id="help-atelier-assistant" className="help-section">
                <h4>Workshop: building an intersection with the assistant</h4>
                <p>This workshop follows the actual order of a simple study, from a blank project to the printed report. Allow half an hour to read it, or an hour if you try it out. Keep the <strong>example intersection</strong> open alongside for comparison.</p>
                <ol>
                    <li><strong>Create the project and describe the groups.</strong> <VoirMenu chemin="Fichier → Nouveau projet">File → New project</VoirMenu>, then the <em>Form</em> tab: name, type, signal, movement, minimum and amber. For a bus, enter its <strong>route code</strong> in DA (T0, T1…): this is what will open the bus rest point. <em>What to look for:</em> groups that are still empty are ignored by the analysis; an empty matrix, however, is flagged.</li>
                    <li><strong>Enter the traffic.</strong> <em>Traffic</em> tab: volumes of the active dataset and lane coefficients. <em>What to look for:</em> the capacity used is drawn, a saturated movement turns black.</li>
                    <li><strong>Fill in the matrix.</strong> <em>Matrix</em> tab: intergreen times of the conflicting pairs. A missing cell or an asymmetry is flagged. <em>What to look for:</em> no more red backgrounds in the diagram.</li>
                    <li><strong>Open the assistant.</strong> <VoirMenu chemin="Diagramme → Assistant conception...">Diagram → Design assistant...</VoirMenu>, available if type, minimum and amber are filled in for 80% of the groups and the matrix is filled in (see “<VoirSection titre="Design assistant" />”). Choose the number of phases and the critical group of each; read the capacity used and the proposed clearances.</li>
                    <li><strong>Validate the cycle.</strong> <em>Validate</em> in the <em>Cycle time</em> chapter writes the whole split: starts and greens of the critical groups, then associated groups. Invalidating the chapter restores the original diagram.</li>
                    <li><strong>Associated groups, then bus rest points.</strong> Validate the proposed associated groups, then the <em>Bus rest points</em> chapter: one rest point per group with a route code, description “theoretical maximum bus wait 10 seconds”, condition indexed from the DA (T1 → DA1, TMAB1). <em>What to look for:</em> the rest band, and the flow-control red extended during the wait.</li>
                    <li><strong>Review the micro-regulation proposals.</strong> Vertical actuation, cut-offs, rest points: apply them, then adapt each condition to the actual detection. <em>What to look for:</em> the result in the <em>Simulation</em> tab, and the arrows on the intersection image.</li>
                    <li><strong>Check and print.</strong> <VoirMenu chemin="Diagramme → Analyse du diagramme...">Diagram → Diagram analysis...</VoirMenu>: rules not met first, then recommendations and suggestions. Correct, then <VoirMenu chemin="Fichier → Imprimer le projet...">File → Print project...</VoirMenu>.</li>
                </ol>
                <p><strong>What the workshop does not replace.</strong> The input data remain yours; the assistant proposes, it does not certify. Phasing, bus priority, coordination and knowledge of the site remain the designer's responsibility; the diagram analysis is a check, not a regulatory approval.</p>
            </section>

            <section id="help-demarche" className="help-section">
                <h4>Recommended approach for a new intersection</h4>
                <p>The application is structured to follow a step-by-step approach. Here is a sequence that works well:</p>
                <ol>
                    <li><strong>Describe the signal groups</strong> in the form (<em>Form</em> tab): name, type (vehicles, bus, pedestrian, cycle…), signal, movement and minimum green time. For a bus service, also enter its <strong>route code</strong> in the <em>DA</em> column (T0, T1…): it identifies the route and opens the assistant's bus rest point.</li>
                    <li><strong>Fill in the intergreen matrix</strong>: the clearance times required between conflicting groups. An asymmetric matrix or missing cells are flagged (amber background).</li>
                    <li><strong>Build PF1</strong>, the reference signal plan (nominal off-peak operation, for example): adjust offsets and green times in the diagram. The <em>diagram design assistant</em> (see “<VoirSection titre="Design assistant" />”) can propose a first version from the traffic volumes: critical groups, cycle, greens, then associated groups. Then validate its <em>Bus rest points</em> chapter for each group with a route code. The application checks in real time that intergreens are respected (red background in case of conflict).</li>
                    <li><strong>Check the remaining conflicts</strong>: the list below the matrix shows the pairs in violation. Hovering over a red cell shows a tooltip describing the problem (overlapping greens or insufficient time).</li>
                    <li><strong>Derive the other plans</strong> (HPM, HPS, HC, HN, bus priority variants…) from PF1: differences are coloured (red = increased, green = reduced) and explained in a tooltip on hover, which makes immediately visible what changes from one plan to another.</li>
                    <li><strong>Refine</strong>: micro-regulation conditions and scenarios tested in simulation, traffic data, green wave if several intersections are coordinated.</li>
                </ol>
                <p>At any time you can open the <strong>example project</strong> from the welcome screen to compare with a fully completed intersection.</p>
            </section>

            <section className="help-section">
                <h4>Simulation</h4>
                <p>The Simulation tab lets you test the effect of micro-regulation actions on the diagram, <strong>without changing the original project</strong>. You tick the actions to activate, the diagram is redrawn with the simulated cycle, and you see conflicts and shifts. Unticking the boxes instantly returns to the initial state.</p>
                <AideFigure nom="simulation.webp" reduite legende="The Simulation tab: chosen scenario and actions of the plan, to tick to see their effect." />
                <p><strong>Actions combine:</strong> each one applies to the cycle already transformed by the previous ones. A rest point shifts what follows for all groups, a partial vertical actuation only for the groups in its range. An action whose zone overlaps the end of the cycle (from 102 to 8 s on a 120 s cycle, for example) is taken into account on both sides. Skippable green is struck through by a <strong>hatched band</strong> on its lower half, with the remaining green visible above; ticking the skipping makes it disappear. Hovering over an action in the list lights up its arrows on the intersection image.</p>
                <p><strong>A scenario</strong> is a combination of ticked actions, under a title. Each <strong>signal plan</strong> can hold several: they are saved with the project and restored when it is reopened. The <em>Scenario</em> list, at the top of the panel, offers in order the two fixed scenarios <em>All ticked</em> and <em>All unticked</em>, the plan's scenarios (in alphabetical order, with their number of actions), then <em>+ New scenario…</em>, which asks for a title and keeps the boxes ticked at that moment. Fixed scenarios cannot be modified or deleted, and their titles are reserved: boxes changed from one of them are saved under a new scenario. The title of the chosen scenario heads the corresponding section of the printed report.</p>
                <p>Ticking or unticking an action does not change the saved scenario: an orange <strong>●</strong> flags the difference, and the <em>Save…</em> button updates it. In its window, changing the title offers to <em>Rename</em> the scenario or <em>Create a copy</em>. <em>Delete…</em> removes the scenario from the list, after confirmation, leaving the boxes ticked. Opening a scenario while the ● is shown asks what to do with the changes: <em>Cancel</em> stays on the modified scenario without losing anything, <em>Discard</em> opens the requested scenario and forgets the changes, <em>Save</em> keeps them before opening it. Choosing the modified scenario itself again therefore takes you back to its saved version.</p>
                <p><strong>Actions without an individual box:</strong> bandwidth start and end, pedestrian priority, driver assistance signal, BTS sync, CO instant and anticipation arrow do not appear in the panel's list and “All ticked” does not select them. BTS sync is involved in compensation only when the dedicated option is ticked. BTS sync and CO instant arrows remain drawn on the simulated diagram, at their entered instant, except BTS syncs replaced by a compensation wait.</p>
                <ul>
                    <li><strong>Tickable actions:</strong> Each action defined in the micro-regulation conditions can be ticked individually. The diagram updates in real time to show the combined effect of the selected actions.</li>
                    <li><strong>Processing order:</strong> Actions are processed in the following order: Rest point → Early start → Early cut-off → Skipping (group) → Vertical actuation → Phase skipping. Each action applies to the virtual diagram resulting from the previous actions.</li>
                    <li><strong>Compensate contractions at the BTS sync:</strong> this option, offered only if the plan has a BTS sync with a valid instant and unticked by default, simulates keeping the coordination between several intersections, notably in a green wave. A vertical actuation or a phase skipping can shorten the cycle and bring forward the return of the following phases. When the option is ticked, the next BTS sync acts as a rest point: a wait gives back the time actually removed before this sync, so that it keeps its timing appointment. For example, a 90 s cycle contracted by 8 s gets back to 90 s thanks to an 8 s wait. The diagram shows this wait as a band that replaces the arrows and the abbreviation of the compensated sync. Its duration is available on hover; the cycle time remains displayed at the top of the panel, without adding a row or moving the checkboxes.</li>
                    <li><strong>Several contractions or BTS syncs:</strong> the wait adds up the contractions actually made since the previous BTS sync, or since the start of the cycle for the first one. Overlapping zones are counted only once; a contraction already compensated is not compensated again. A vertical actuation limited to a range of groups, which does not reduce the overall cycle time, does not create an overall wait. Contractions located after the last sync are not compensated by it: the cycle time is maintained only if all its reductions are compensated.</li>
                    <li><strong>Scope for coordination:</strong> this option keeps the synchronisation appointment of the simulated plan; it does not compute offsets between intersections or the bandwidths of a green wave. Common cycle times, offsets and travel times still need checking in the coordination study. Explicit rest points keep their own duration, which is added to the cycle. This session setting is independent of the boxes saved in scenarios and starts unticked again when the application is reopened. Unticked, the option lets contractions shorten the cycle as before.</li>
                    <li><strong>Cumulative contractions:</strong> Vertical actuation and Phase skipping contract the diagram. Contractions adjust to previous contractions to avoid double deductions.</li>
                    <li><strong>Rest point:</strong> Ticking a Rest point at instant <em>t</em> freezes the cycle for the time given in its Description, the number attached to “maxi” — “attente maxi 15 secondes”, “maxi 15''” or “15'' max” freeze 15 s —, 30 s at most, 10 s if the Description says nothing: the cycle time is lengthened accordingly, the bars of the flow controls extend the state held at <em>t</em> (a held red runs beyond END) and their arrows stay in that state — steady red, without flashing — during the wait, groups whose green spans <em>t</em> are stretched (they stay green during the freeze), actions and groups located after <em>t</em> are shifted to the right. Several Rest points can be combined. A Rest point is automatically <em>inhibited</em> if it falls inside a selected Vertical actuation or Phase skipping zone. Visually, a grey hatched band labelled “Rest” marks the location of each Rest point on the timeline.</li>
                    <li><strong>Playhead and ticked actions:</strong> Ticking or unticking an action during playback does not interrupt it, and the playhead stays at the same instant of the original cycle. After the affected point, it moves forward when you add a Rest point or restore a zone (Phase skipping, Vertical actuation unticked) and moves back when you remove a rest or a zone; before it, it does not move; inside a removed zone or an unticked rest, it is placed at its start. A Vertical actuation with a range does not change the cycle time: the playhead does not move.</li>
                    <li><strong>Early cut-off and Action GF (or shifts):</strong> When an early cut-off points to the end of the green of a target group (Action GF), the end of that green is reduced. If it points to the start, the start is brought forward — this is called a <em>shift</em>. The effective duration takes into account the overlap with VA/PS zones.</li>
                    <li><strong>DA, Start, End fields locked:</strong> While a simulation is active, the DA, Start and End fields of the diagram sidebar are disabled (greyed out, not clickable). The values shown are computed by the simulation and no longer reflect user input — changing them would make no sense. They are enabled again as soon as no action is ticked in the Simulation panel.</li>
                    <li><strong>Greyed-out actions:</strong> Actions whose [Start, End] range falls entirely within a removed zone (VA or PS) are shown greyed out in the list.</li>
                    <li><strong>Simulated conflicts:</strong> The conflict table updates according to the simulated green times. Groups reduced to zero green are excluded from conflicts. Hovering over a conflict shows a dotted red arrow in the diagram from the simulated positions.</li>
                    <li><strong>Traffic data:</strong> Eff. green, Used cap., Delay and Queue data are always displayed. Values inhibited by the ticked actions appear greyed out.</li>
                    <li><strong>All ticked / All unticked</strong> (at the top of the <em>Scenario</em> list): Fixed scenarios that tick or untick all replayed actions. A plan with no chosen scenario shows the one that matches its boxes.</li>
                    <li><strong>Printing scenarios:</strong> The saved scenarios of all signal plans are printed in the report (<em>Scenarios</em> box), whether or not the Simulation tab is open. Only the saved version is printed: save your changes first. See “<VoirSection titre="Printing the report" />”, below.</li>
                    <li><strong>Choosing a scenario without opening the tab:</strong> the <strong><VoirMenu chemin="Diagramme → Scénarios">Diagram → Scenarios</VoirMenu></strong> menu lists the saved scenarios of all signal plans, plan by plan. Greyed out as long as no plan has saved one, it opens the chosen scenario with one click: the signal plan holding it becomes active and the simulation is displayed. It is the same choice as in the <em>Scenario</em> list of the Simulation tab; a scenario modified since it was saved first offers to return to its saved version.</li>
                </ul>
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>Building and justifying a scenario</h5>
                <p>A scenario (“bus phase 1 skipping”, “bus priority only”, “bus priority + early start”…) is the unit of work for proposing a change and defending it to a client. The approach has six steps:</p>
                <ol>
                    <li><strong>Enter the actions</strong> in the micro-regulation conditions table of the plan concerned. At this stage they are described but inactive: the diagram does not change.</li>
                    <li><strong>Open the Simulation tab and tick a single action.</strong> This is the precaution that saves time: the effect of a skipping on its own can be read at a glance, that of four combined actions gets debated for an hour. The diagram becomes read-only and is redrawn.</li>
                    <li><strong>Read the simulated cycle</strong>, shown at the top of the diagram with its difference from the nominal cycle, for example <code>122 s (−15 s)</code>. This is often the first argument: what time the action gives back, and to whom.</li>
                    <li><strong>Check the conflicts</strong> listed under the actions. A ticked skipping takes care of the clearance of the pair of groups it names: that conflict disappears from the list, which is normal. The others need to be dealt with.</li>
                    <li><strong>Measure the effect on capacity</strong> in the traffic data table, below the panel: groups whose green is removed by an action (phase skipping, early cut-off, vertical actuation) no longer show a capacity. The traffic dataset displayed (morning peak, evening peak…) is chosen in this table. The <em><VoirMenu chemin="Diagramme → Capacité des plans de feu">Diagram → Signal plan capacity</VoirMenu></em> menu puts signal plans and scenarios side by side, with equal traffic if you ask for it.</li>
                    <li><strong>Save the scenario</strong> from the <em>Scenario</em> list, under a meaningful name, then start again for each variant.</li>
                </ol>
                <p><strong>The deliverable:</strong> in <em><VoirMenu chemin="Fichier → Imprimer le projet…">File → Print project…</VoirMenu></em>, the <em>Scenarios</em> box lists the saved scenarios of each plan, to be ticked one by one. For each plan, a comparison table puts the ticked scenarios side by side, with the nominal plan on the first row: actions, simulated cycle, conflicts, critical movement, degree of saturation and spare capacity. Then comes each scenario: its recalculated diagram, titled with its name and simulated cycle, with optionally the list of actions (those left out remaining visible in grey), the conflicts, the traffic data and the spare capacity. Enough to show what was kept, what was left out and what difference it makes. Printing is prepared in a separate tab: the application remains usable while the print dialog is open.</p>
            </section>

            <section className="help-section">
                <h4>Design assistant</h4>
                <p>The <strong>diagram design assistant</strong> is used to <strong>rough out a signal plan quickly</strong> from traffic flows. In a few minutes it lays down a consistent, quantified base — critical path, cycle time, green split, group placement, first micro-regulation conditions — which you then refine rather than starting from a blank page. The <strong><VoirMenu chemin="Diagramme → Nouveau plan de feu…">Diagram → New signal plan…</VoirMenu></strong> menu creates a blank plan (empty greens, starts and ends, no micro-regulation) and invites you to associate a traffic dataset with it, or to enter one in the <em>Traffic</em> tab.</p>
                <AideFigure nom="assistant.webp" legende="The design assistant: critical groups, expected capacity, proposed cycle and micro-regulation chapters." />
                <p>On the tutorial intersection “cross with bus approach lane”, the assistant produces a complete diagram in one click, <strong>without any conflict</strong> with the matrix. Since groups without green are not counted in conflicts, a plan under construction is not covered in alerts. What it mainly brings: <strong>rigour and time</strong>. The tedious calculations and mechanical checks are done, each proposal is justified, and you can devote your energy to the real design choices.</p>
                <p>The <strong><VoirMenu chemin="Diagramme → Assistant conception…">Diagram → Design assistant…</VoirMenu></strong> menu (available as soon as the displayed signal plan has traffic in its dataset) calculates a cycle time using <strong>Webster's method</strong>.</p>
                <ul>
                    <li><strong>Phasing:</strong> choose the number of phases (2 to 6), then, in cycle order, the <strong>critical group</strong> of each phase: its most heavily loaded movement.</li>
                    <li><strong>Proposed critical path:</strong> if the diagram is already filled in (and no phasing is saved for the plan), the table is pre-filled: phases read from the diagram, the group with the highest capacity used in each phase (for a pedestrian phase, the least favourable crossing) and effective clearances between phases. A pedestrian or cyclist green is attached to the phase it overlaps most, even if it is longer than that phase: what counts is the overlap with the phase's greens, never its own green, otherwise a 19 s crossing accompanying a 10 s phase would become a separate phase with a critical group carrying no traffic. This is a general rule, not a certainty: check and correct if needed. The <em>Re-read the diagram</em> button runs the detection again.</li>
                    <li><strong>Clearances:</strong> the clearance from one phase to the next is proposed by the intergreen matrix, from the critical group of one phase to that of the next. It remains editable: the most restrictive clearance may come from another group in the phase. An empty matrix cell is flagged in orange.</li>
                    <li><strong>Result:</strong> y = flow / (1,800 × lane coefficient) for each phase, Y = Σ y, lost time L = Σ clearances; minimum cycle L / (1 − Y), Webster optimum cycle (1.5 L + 5) / (1 − Y), cycle meeting a target degree of saturation (85% by default), and proposed greens per phase, proportional to the y values and never below the minimum green. A warning is shown when Y reaches 0.9: the intersection is saturated.</li>
                    <li><strong>Proposed cycle:</strong> the larger of two cycles, Webster's and the one that keeps each critical group below the <em>target degree of saturation</em> (85% by default), rounded up to the next ten (65.6 s gives 70 s). Webster optimises delay but may leave a phase above the threshold when Y is high; the saturation cycle is then proposed, and the window says so. If the minimum greens eat into the split and still leave a critical group above the threshold, the cycle is lengthened in steps of ten. The proposed greens are calculated on this cycle, and the <em>Expected cap. used</em> column shows the capacity obtained with these greens — the value of the current diagram remains in the tooltip, to measure the progress made.</li>
                    <li><strong>Collapsible chapters:</strong> the window is divided into chapters — phases and critical groups, cycle time, associated groups, vertical actuations, early cut-offs, bus rest points. On opening, only the critical groups table is expanded; the other chapters are collapsed, and each title keeps a summary of its values (phases and critical groups, proposed cycle, VA and EC zones, rests…). Clicking the title expands or collapses the chapter.</li>
                    <li><strong>Detached window:</strong> the assistant opens in its own window, like detached panels: you can put it on another screen to keep all the space for the diagram, and its position is remembered from one opening to the next. If the browser blocks detached windows, it is displayed in the page, without dimming the application.</li>
                    <li><strong>Pre-filled diagram:</strong> a critical group without green (Start and End empty) is placed at the proposed position as soon as the calculation is complete, if the phase fits in the plan's cycle. Groups already set are not changed, unless they overflow the new cycle (start + green): they are then moved to the proposed position.</li>
                    <li><strong>Buttons:</strong> <em>Apply cycle</em> sets the plan's cycle time, writes the calculated split (each critical group receives its proposed start and green), places the associated groups marked “with the cycle”, then writes the proposed vertical actuations (invalidating the chapter restores the original diagram); <em>Save phasing</em>, placed just to the right of the target degree of saturation, keeps the critical groups and clearances with the signal plan — greyed out until each phase has its critical group, then shown as “Phasing saved” until the next change to a phase, a clearance or the target degree. With the <em>Modify or pre-fill the bubble phasing diagram</em> box ticked, both buttons also set the bubble phasing diagram: one bubble per phase, in the middle of its critical group's green.</li>
                    <li><strong>Associated groups:</strong> once the critical groups are placed, the window proposes the phase and the Start–End of the other groups, with the <strong>source</strong> of each deduction, as a badge: <em>Matrix</em> (the group joins the phase whose critical group is not conflicting with it; it opens as early and closes as late as the clearances allow, longest permitted green), otherwise <em>Same road</em> (label shared with a critical group, for example “Av. du Parc nord” and “sud”), otherwise <em>Opposite arrow</em> (direction opposite to that of a critical group on the intersection image). When the group already has its Start–End in the diagram, its values carry the <em>Entered</em> badge: the entered values prevail, and the deduction shown next to them is only an explanation, set back. The <em>Placement</em> column gives the status, in colour: <em>already set</em> (green: diagram values match the proposal), <em>to update</em> (amber: diagram values differ from the proposal, the <em>Update</em> button flashes), <em>with the cycle</em> (blue: Start–End empty, the group will be written by <em>Apply cycle</em>), <em>by hand</em> (orange: uncertain deduction, flagged “to check”, with a <strong>checkbox</strong> — ticking the group places it <strong>immediately</strong> with its proposed Start–End, and the chapter becomes validated; invalidating the chapter restores the previous state). A box only appears if a Start–End range is proposed. A legend under the table recalls these colours and those of the sources.</li>
                    <li><strong>Vertical actuations (proposal):</strong> under the associated groups, the window proposes a vertical actuation zone for each phase. The zone ends at the earliest of the green ends of the phase's groups (contracting beyond would bring a group closer to its next conflicting group, at the expense of intergreen times) and contains no green start or end. It is lengthened as long as, on the contracted cycle, each group with traffic stays below the <em>target degree of saturation</em> and each shortened group keeps its minimum green; the <em>Limited by</em> column says what stops it. The target degree for zones can be set separately: <strong>90%</strong> by default, above the 85% of the cycle calculation, since a phase only contracts once its demand has been served. Two calculations: <em>Iterative</em> (default) — contracting one phase gives capacity back to the others, hence up to 3 passes; the target degree is then only met if all zones contract together (<em>Used cap. zone alone</em> column, in orange beyond it; degree given for information, since in principle the demand has been satisfied); <em>Cautious</em> — each zone is calculated alone, and the degree holds whatever the combination. <em>Apply cycle</em> writes the zones into the micro-regulation conditions, after the cycle and the associated groups: one “Adaptatif vertical” row per zone, abbreviation <em>AV</em> followed by the phase number (AV1, AV2…), description “Contraction théorique”, condition “Contraction si absence de demande sur …” to be adapted to the actual detection. The AV1, AV2… of a previous pass are replaced; the other conditions are not touched. Check the result in the Simulation tab.</li>
                    <li><strong>Early cut-offs with shifts (proposal):</strong> under the vertical actuations, the window identifies the vehicle groups whose capacity used, at the proposed cycle, is below a threshold (81% by default, adjustable). Their available time is the green minus the effective green; about two thirds of it is proposed as an early cut-off, at the end of the green, without going below the minimum green. The conflicting groups that open next (all types) and can open earlier without an intergreen conflict with their other conflicting groups are set as <em>Action GF</em> (4 at most): the cut-off points to their green start, hence a shift. The <em>Not retained</em> column says which group prevents the others from shifting. If no shift is possible, nothing is proposed for that group. <em>Apply cycle</em> writes these cut-offs into the micro-regulation conditions (FA1, FA2…, “Fermeture théorique”, “Fermeture si absence de demande sur …”), replacing those of a previous pass. A cut-off that falls in a vertical actuation zone only takes effect when that zone is not contracted.</li>
                    <li><strong>Bus rest points (proposal):</strong> for each group carrying a <strong>route code</strong> in the DA column, a rest point in the last 5 seconds of its green, at the instant when the most groups are on green (they all benefit from the wait), as late as possible in case of a tie. <em>Apply cycle</em> writes it: abbreviation “Att bus”, description “attente bus théorique maxi 10 secondes” (the value of TMABx, which sets the rest duration in simulation), condition “Attente quittée si TPPh_L<em>n</em> + DAx &gt; N + TMABx”, N being the time spent in the bus phase at the instant of the rest, minus 1. The group's route code is kept and used as the index of the variables: for a code T1, the condition uses DA1 and TMAB1 (and AVert1 where it appears), and the micro variable “TMAB1 = 10” is added if the plan does not have it. Without a digit in the code, x remains to be replaced. Only “attente bus théorique” rests from a previous pass are replaced; a rest written by hand is not touched.</li>
                    <li><strong>Bubble phasing diagram:</strong> once the diagram is entered, the <em>Initialise from critical groups</em> button of the bubble phasing settings panel creates one bubble per phase, in the middle of its critical group's green.</li>
                </ul>
                <AideFigure nom="phasage.webp" legende="The bubble phasing frame: the displayed groups, and the Select all and Deselect all buttons." />
                <h5 style={{ marginTop: '12px', marginBottom: '8px', color: '#aaa' }}>What the assistant leaves to the designer</h5>
                <p>The assistant is an <strong>excellent starting point</strong>, not a turnkey design. It is all the more useful when you know what it does and what it leaves to the user:</p>
                <ul>
                    <li><strong>Input data:</strong> flows, coefficients, minimum greens and intergreen times are yours; the quality of the proposal follows that of the data.</li>
                    <li><strong>Checking deductions:</strong> each placement shows its source; an uncertain deduction (ambiguous name, silent matrix) is flagged “to check” and left to you rather than applied automatically.</li>
                    <li><strong>The scope of Webster's cycle:</strong> a recognised benchmark, it minimises the average vehicle delay, but on its own does not take into account pedestrian waiting, coordination with neighbouring intersections or priority given to public transport.</li>
                    <li><strong>Phasing:</strong> number and order of phases, handling of left turns, place of pedestrians and cyclists.</li>
                    <li><strong>Conditional operation:</strong> the assistant sizes the vertical actuation zones, but the contraction condition (detection, demand, bus priority) remains to be written; second window and skipping are then built on the base laid down.</li>
                    <li><strong>Knowledge of the site:</strong> detailed geometry, visibility, user behaviour, the local authority's objectives.</li>
                </ul>
                <p>Designing a signal timing diagram is a <strong>discipline in its own right</strong>: balancing safety, capacity, waiting time, clarity for users and mobility strategy calls for the approach of a <strong>traffic engineer or expert</strong>. The assistant is designed to serve this expertise: it roughs out the subject methodically, so that the designer can focus on what makes a good signal plan.</p>
            </section>

            <section className="help-section">
                <h4>Diagram analysis</h4>
                <p>The <strong><VoirMenu chemin="Diagramme → Analyse du diagramme...">Diagram → Diagram analysis...</VoirMenu></strong> menu opens a window that <strong>reviews the active signal plan</strong> and gathers what it does not comply with: durations, waits, pedestrian crossings, intergreen matrix, signals, intersection image and capacity. It does not judge for you and changes nothing: it <strong>flags</strong>, you <strong>decide</strong>.</p>
                <AideFigure nom="analyse.webp" legende="The analysis of plan PF_90: rules not respected, recommendations and points of attention, suggestions." />
                <p>The point is to have, before delivering a report, a <strong>systematic review</strong> of the plan: input omissions, inconsistencies between the matrix and the diagram and settings that depart from the rules or good practice stand out without having to look for them. The analysis produces no rating or score: an intersection is not “good” or “bad” in itself, and a flagged point may be a deliberate choice.</p>
                <p>Findings are grouped into three families, shown in this order:</p>
                <ul>
                    <li><strong>Rules not met (red, first).</strong> What must be corrected: green below the regulatory minimum, non-standard amber, wait beyond 120 s, matrix conflict, matrix symmetry not respected, inconsistent matrix cell, R11 and R14 on neighbouring arrows (non-compliant intersection)… These points affect the safety or regulatory validity of the plan.</li>
                    <li><strong>Recommendations and points of attention (orange).</strong> Recommendations of the Certu guide that the plan does not apply (short cycle, refuge beyond 12 m, pedestrian delay) and <em>points of attention</em>, which are not faults but deserve a look: high capacity used, pedestrian wait beyond the tolerance threshold, low intergreen time, empty matrix.</li>
                    <li><strong>Suggestions (blue).</strong> Useful additions with no urgency: green between the minimum and the rational capacity value, very long green, group without an arrow on the image, signal not entered, capacity used becoming significant.</li>
                </ul>
                <p>Conflicts of a group marked <em>switching</em> or <em>skipping</em> are not flagged, as in the conflict list: the operation is handled by micro-regulation.</p>
                <p><strong>Groups without a type or without green are ignored.</strong> A plan under construction, or an intersection with groups not filled in, therefore triggers no alert about them; a counter at the top of the window shows how many groups have been left out. Each finding cites its groups (GFx), the action to take and its source — ISR article, Certu guide page or design rule.</p>
                <p><strong>Adjustable thresholds.</strong> The <strong><VoirMenu chemin="Diagramme → Options → Réglage des seuils...">Diagram → Options → Threshold settings...</VoirMenu></strong> menu lets you change the values the analysis compares with the data: minimum green and comfort green, rational capacity green, desired pedestrian green, long green, waits (including the maximum pedestrian wait, 50 s by default), average pedestrian delay (30 s by default, whereas the Certu guide already considers 20 s abnormally long), minimum cycle, crossing without refuge, capacity thresholds (85 and 100%, average queue at 100 m) and left-turn thresholds (natural storage at 100 pcu/h, protection at 150, opposing traffic per lane, product of LT × opposing traffic). These values are saved for <strong>the whole application</strong>, across all projects; they never change the project itself. A <em>Reset</em> button restores the default values.</p>
                <p>The window opens <strong>detached</strong>, movable to another screen, like the design assistant; if the browser blocks detached windows, or on a phone, it is displayed in the page. It is recalculated on every change to the plan, without having to reopen it.</p>
            </section>

            <section className="help-section">
                <h4>Signal plan capacity and scenarios</h4>
                <p>The <strong><VoirMenu chemin="Diagramme → Capacité des plans de feu…">Diagram → Signal plan capacity…</VoirMenu></strong> menu (available as soon as there are at least two signal plans) opens, in a <strong>movable, non-modal window</strong> (which can stay open while you work, even on a second screen), a comparison table of <strong>effective green</strong> and <strong>capacity used</strong> across several signal plans. Goal: spot at a glance which programme best absorbs the traffic and where each signal plan reaches saturation.</p>
                <ul>
                    <li><strong>Signal plans and scenarios:</strong> the drop-down list offers the signal plans to tick and, indented under each, its scenarios saved in the Simulation tab. A plan is evaluated at its nominal values; a scenario, on the simulated diagram of its actions (simulated cycle, recalculated greens). You can thus line up the day's programmes (peak, off-peak, night), several versions of a diagram, or a plan and its micro-regulation variants. A plan whose traffic dataset is empty is greyed out, and so are its scenarios; with a single dataset applied to all, they all become available again.</li>
                    <li><strong>Traffic dataset:</strong> two modes. <em>“Dataset associated with each PF”</em> — each signal plan uses its own traffic dataset. <em>A single dataset</em> (HPM, HPS, HC…) — the same traffic is applied to all ticked signal plans, which isolates the effect of the plan with equal traffic. Datasets with no data entered appear greyed out and cannot be selected.</li>
                    <li><strong>Reading the table:</strong> one row per vehicle signal group, one column per plan or scenario showing Traffic, Eff. green and Used cap.. The <em>Show effective green</em> box hides or restores the Eff. green column. When all columns share the same traffic, a single Traffic column is shown at the start to avoid repetition. Capacity used is coloured according to the usual thresholds (green &lt; 76%, orange ≤ 85%, red ≤ 100%, black &gt; 100%).</li>
                    <li><strong>Nominal values:</strong> each signal plan is evaluated with its own green and its own cycle, without micro-regulation actions — that is the point of a comparison between programmes. Only second windows count in the green, to match the values of the Traffic table.</li>
                    <li><strong>Printed report:</strong> the <em>Signal plan capacity and scenarios</em> box in <em><VoirMenu chemin="Fichier → Imprimer le projet…">File → Print project…</VoirMenu></em> adds the table at the end of the report, as set in this window (plans, scenarios, traffic dataset, effective green). These settings are saved with the project.</li>
                    <li><strong>Export (PNG):</strong> the button generates an image of the table, downloads it and copies it to the clipboard, ready to paste into a report or an email (colours included).</li>
                </ul>
            </section>

            <section id="help-expertise-ia" className="help-section">
                <h4>AI review</h4>
                <p><VoirMenu chemin="Diagramme → Expertise IA">Diagram → AI review</VoirMenu> opens the <em>AI expert</em> window, which prepares the request handed to a Molted agent. The entry stays active with no project open.</p>
                <ul>
                    <li><strong>Type of study:</strong> the banner announces <em>Design</em> or <em>Optimise the active signal plan</em>. It optimises when the form and the matrix are filled in and 80% of the groups have a start and an end in the diagram. With no project open, it offers to <em>design a new intersection</em>.</li>
                    <li><strong>Input data used by the expert:</strong> one tile per project element (properties, form, matrix, traffic, detectors, intersection plan, micro-regulation conditions, diagram). Filled-in elements are ticked by default; a click unticks a tile: the expert does not use it, but it stays in the attached file, which is always complete. The expert can therefore refer to it, for instance to the intersection plan if it has to draw a diagram of it. <em>Complete</em> opens the input window of a missing element, and the list updates itself.</li>
                    <li><strong><em>Molted ›</em> prompt:</strong> objectives, context, constraints and difficulties, as free text. The <em>Suggestions</em> list adds ready-made sentences: data of an equipped or unequipped intersection from its XY coordinates, import of a CSV file or a DiagFeux project, public transport priority, pedestrians favoured, cycle shortened within 85% capacity used, micro-regulation equations, off-peak and night plans derived from the peak hour, IISR compliance. Ticking a sentence adds it to the prompt, unticking removes it.</li>
                    <li><strong>Confirm and continue:</strong> the request is copied to the clipboard. <em>Create my account</em> opens the Molted.studio page dedicated to TraCflux, whose agent already knows the tool, to create an account there with its trial days; <em>I already have an account</em> opens your space. With a project open, TraCflux also saves the full project as <em>Intersection_expertise-ia.json</em>: paste the request into the conversation with the agent and attach that file.</li>
                    <li><strong>Import the returned study:</strong> save the JSON file returned by the agent, then click this button in the <em>AI expert</em> window. With a project open, you choose the signal plans to take: they are added as new tabs, next to yours, which are left unchanged. With no project open, the file opens as a new project.</li>
                </ul>
                <p>What the agent brings and its limits are set out in the section “<VoirSection titre="With an AI agent" />” and on the <a href="https://molted.studio/dreams/ai-agent-for-traffic-signal-design" target="_blank" rel="noopener noreferrer" className="help-lien">Molted.studio page dedicated to TraCflux</a>, also reachable through <VoirMenu chemin="A propos → Molted.studio">About → Molted.studio</VoirMenu>.</p>
            </section>

            <section id="help-agent-ia" className="help-section">
                <h4>With an AI agent</h4>
                <p>TraCflux is a design tool, and you are the designer. An AI agent, for example a <a href="https://molted.studio/dreams/ai-agent-for-traffic-signal-design" target="_blank" rel="noopener noreferrer" className="help-lien">Molted agent</a>, can use it at your request, in a browser, to prepare and check the work.</p>
                <p><strong>What it brings</strong></p>
                <ul>
                    <li>It enters the signal groups, traffic flows and intergreen times you provide into a project.</li>
                    <li>It runs the design assistant, conflict detection and diagram analysis, then summarises the results for you.</li>
                    <li>It compares the capacity used across several signal plans and scenarios.</li>
                    <li>It prepares the printed report.</li>
                </ul>
                <p><strong>Its limits</strong></p>
                <ul>
                    <li>It can make mistakes: misread a count or a drawing, swap two groups, fill in missing data with an assumption.</li>
                    <li>It does not know the site: visibility, actual behaviour, the operator's constraints.</li>
                    <li>TraCflux checks the plan against the data entered. If an intergreen time is wrong, the absence of conflicts proves nothing.</li>
                    <li>Neither the agent nor TraCflux certifies that a plan complies with regulations.</li>
                    <li>TraCflux keeps your projects on your computer, but files you hand to an agent leave it. Check that you are allowed to share them.</li>
                </ul>
                <p><strong>You stay in control</strong></p>
                <p>Phasing, minimum greens, intergreen times, priorities and micro-regulation conditions remain your decisions. Ask the agent for the source of each value and the list of its assumptions, then review the project in TraCflux. What it produces remains a draft until a qualified person has checked and approved it.</p>
            </section>

            <h3 id="help-onde-verte" style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Chapter 7 — Green wave</h3>

            <section className="help-section">
                <h4>Overview</h4>
                <p>A green wave coordinates the traffic signals along a road corridor so that road users progress smoothly, without stopping at successive signals.</p>
                <p>Directly linked to the signal plans of your intersections, the green wave is built and updated in real time: change an offset, switch signal plan or adjust a speed, and the time-space diagram is redrawn instantly. Each intersection you add automatically retrieves its data from the saved project, keeping your signal timing diagrams and the corridor coordination consistent at all times. Synchronisation, global or individual signal plan switching and the immediate display of bandwidths make this tool a genuine assistant for optimising the flow along your corridors.</p>
            </section>

            <section className="help-section">
                <h4>Getting started</h4>
                <p>The most intuitive method is to start with the <strong>southernmost</strong> intersection on the corridor, then add the following ones towards the north. The distances between intersections are adjusted afterwards.</p>
                <p>If you later want to add an intersection located further south on the green wave, you can enter <strong>negative</strong> distances. This avoids re-entering all the distances between the existing intersections.</p>
            </section>

            <section className="help-section">
                <h4>Creating a green wave</h4>
                <ul>
                    <li><strong>File → Green wave menu:</strong> Opens the creation wizard</li>
                    <li><strong>Adding intersections:</strong> Select saved projects and add them to the list (at least 2 intersections required)</li>
                    <li><strong>Signal plan:</strong> For each intersection, choose the signal plan (PF) to use</li>
                    <li><strong>Signal groups:</strong> Assign one group for the outbound direction (outbound GF) and one for the inbound direction (inbound GF)</li>
                    <li><strong>Distances:</strong> Enter the distance in metres for each direction. The inbound distance is pre-filled automatically (outbound distance + 20 m)</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Interaction with signal plans</h4>
                <p>The green wave is directly linked to the intersection data:</p>
                <ul>
                    <li><strong>Data loading:</strong> Groups, green times, offsets and cycle times are automatically extracted from the signal plan selected for each intersection</li>
                    <li><strong>Individual PF switching:</strong> In the input data table, change an intersection's PF to see the effect on the diagram instantly</li>
                    <li><strong>Global PF switching:</strong> The selector at the top of the page switches all intersections to the same signal plan at once. Settings (speeds, offsets) are saved and restored automatically for each PF</li>
                    <li><strong>Synchronisation:</strong> The "Synchronise" button reloads the data of all intersections from the saved projects, bringing in the changes made to the signal timing diagrams</li>
                    <li><strong>Cycle conflict detection:</strong> If an intersection has a different cycle from the others, its row is highlighted in red in the table</li>
                    <li><strong>Actions taken into account:</strong> Second windows and early starts defined in the micro-regulation conditions are shown on the green wave diagram</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Time-space diagram</h4>
                <p>The diagram shows the green phases of each intersection against time (horizontal axis) and distance (vertical axis):</p>
                <ul>
                    <li><strong>Green bars:</strong> Green phases of the outbound group, placed at the outbound GF distance</li>
                    <li><strong>Orange bars:</strong> Green phases of the inbound group, placed at the inbound GF distance</li>
                    <li><strong>Speed lines (dashed):</strong> Show the progression of vehicles:
                        <ul>
                            <li><span style={{color: '#4CAF50'}}>Green</span>: Outbound direction (bottom to top)</li>
                            <li><span style={{color: '#FF9800'}}>Orange</span>: Inbound direction (top to bottom)</li>
                        </ul>
                    </li>
                    <li><strong>Bandwidths:</strong> Semi-transparent coloured areas showing the time window in which vehicles can pass through all intersections without stopping. The width in seconds is shown in the legend</li>
                    <li><strong>Multi-cycle display:</strong> Choose to display 2 or 3 cycles for a better view of the coordination</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Interactive controls</h4>
                <ul>
                    <li><strong>Speeds:</strong> Adjust the outbound and inbound speeds (10 to 130 km/h) to change the slope of the speed lines and the bandwidth calculation</li>
                    <li><strong>Dragging speed lines:</strong> Click and drag a speed line horizontally to adjust the offset in seconds. The line becomes thicker while dragging</li>
                    <li><strong>Zoom X:</strong> Slider from 3 to 20 pixels/second to adjust the time scale</li>
                    <li><strong>Zoom Y:</strong> Slider from 0.5 to 3 pixels/metre to adjust the distance scale</li>
                    <li><strong>Speed lines:</strong> Checkbox to show or hide the guide lines</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Input data table</h4>
                <ul>
                    <li><strong>Order:</strong> Reorder the intersections with the ↑ and ↓ buttons</li>
                    <li><strong>Intersection:</strong> Project name (read-only, taken from the saved project)</li>
                    <li><strong>PF:</strong> Individual choice of signal plan for each intersection</li>
                    <li><strong>Cycle:</strong> Cycle time (highlighted in red if it differs from the reference cycle, i.e. the most frequent cycle)</li>
                    <li><strong>Outbound GF:</strong> Signal group and distance (in metres) for the outbound direction</li>
                    <li><strong>Inbound GF:</strong> Signal group and distance (in metres) for the inbound direction</li>
                    <li><strong>Add:</strong> The "+" button adds new intersections to the list</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Toolbar</h4>
                <ul>
                    <li><strong>Out. speed / In. speed:</strong> Outbound and inbound speeds in km/h (10 to 130). They set the slope of the guide lines and the bandwidth calculation.</li>
                    <li><strong>Zoom X:</strong> Horizontal scale of the diagram (in px/s)</li>
                    <li><strong>Zoom Y:</strong> Vertical scale of the diagram (in px/m)</li>
                    <li><strong>Cycles:</strong> Number of cycles displayed (2 or 3)</li>
                    <li><strong>Guide lines:</strong> Shows or hides the diagonal speed lines on the diagram</li>
                    <li><strong>Synchronise:</strong> Refreshes the data (offset, green time, cycle) from the saved projects for the selected signal plan of each intersection</li>
                    <li><strong>Save:</strong> Exports the green wave to a JSON file on disk</li>
                    <li><strong>Print:</strong> Generates a printable version of the diagram in A4 landscape with legend, speeds and bandwidths</li>
                </ul>
            </section>

            <section className="help-section">
                <h4>Saving and loading</h4>
                <ul>
                    <li><strong>Creation:</strong> The Green wave → Create a green wave menu creates a new green wave and opens it in a new tab</li>
                    <li><strong>Opening:</strong> The Green wave → Open a green wave menu loads an existing green wave from local storage</li>
                    <li><strong>Settings per PF:</strong> Speeds, offsets and display options are saved separately for each signal plan, making it easy to compare different scenarios</li>
                </ul>
            </section>

            <h3 style={{ color: '#4ecdc4', borderBottom: '1px solid #4ecdc4', paddingBottom: '8px', marginTop: '32px', marginBottom: '16px' }}>Glossary</h3>

            <section className="help-section">
                <h4>Glossary</h4>
                <dl style={{ margin: 0 }}>
                    <dt><strong>Vertical actuation (adaptatif vertical)</strong></dt>
                    <dd>Neutralisation of part of the cycle in order to shorten it. Shown in the diagram as a blue rectangle.</dd>

                    <dt><strong>Phase switching (aiguillage de phase)</strong></dt>
                    <dd>Control function that dynamically chooses the next phase among several possible options, according to the actual arrival of road users or the traffic situation. Set or removed manually on a group with <em>Alt+A</em>.</dd>

                    <dt><strong>Time before green (AVer)</strong></dt>
                    <dd>Variable giving the time remaining before a group's green appears. Used in micro-regulation conditions to trigger an action just before a signal turns green. Recognised with or without the final T (AVer also covers the spelling AVert).</dd>

                    <dt><strong>Bandwidth (start / end)</strong></dt>
                    <dd>Markers showing the limits of a vehicle's progression from one signal to the next along a corridor. They are entered in the conditions table but are purely a matter of representation: drawing shortcuts, not actions affecting the signal plan. Shown in the diagram as dotted green arrows.</dd>

                    <dt><strong>Lane coefficient</strong></dt>
                    <dd>Weighting applied to the theoretical saturation flow of a lane to reflect local features (gradient, left turn, width, etc.). Used in capacity and degree of saturation calculations.</dd>

                    <dt><strong>Movement (courant)</strong></dt>
                    <dd>Text description of the traffic movement associated with the signal group (e.g. “North entry”, “East left turn”).</dd>

                    <dt><strong>Cycle</strong></dt>
                    <dd>Total duration (in seconds) of one complete sequence of the intersection's phases. Main parameter of the diagram.</dd>

                    <dt><strong>DA (approach time)</strong></dt>
                    <dd>Travel time between a call point (detector or geographical position) and the stop line. Used in particular for bus priority and anticipation arrows.</dd>

                    <dt><strong>Signal timing diagram</strong></dt>
                    <dd>Time-based representation of a signal cycle, in which each group has a row and each period (green, amber, red) is shown as a coloured bar.</dd>

                    <dt><strong>Phase skipping</strong></dt>
                    <dd>Removal of a phase from the cycle when it is not demanded.</dd>

                    <dt><strong>Early cut-off</strong></dt>
                    <dd>Action that shortens a signal group's green time by bringing its end forward. Shown by a brace at the end of the green. When it is linked to an action on another signal group (<em>Action GF</em> field), it is also called <em>shifting</em>.</dd>

                    <dt><strong>Anticipation arrow</strong></dt>
                    <dd>Visual indication shown as a flashing amber bar, representing a visual device for drivers (approach signal) upstream of the signal group.</dd>

                    <dt><strong>Signal group control</strong></dt>
                    <dd>Control mode in which each signal group (GF) is driven independently, with its own green times and conditions. Offers fine granularity but requires rigorous coordination.</dd>

                    <dt><strong>Phase control</strong></dt>
                    <dd>Control mode in which compatible groups are gathered into phases that are driven synchronously. Simplifies configuration at the cost of less flexibility than signal group control.</dd>

                    <dt><strong>Shifting (glissement)</strong></dt>
                    <dd>Effect of an early cut-off linked to an action on another signal group (via the <em>Action GF</em> field): the start or end of the target group's green is moved in step with the source group. Propagates control between linked groups without copying the instruction.</dd>

                    <dt><strong>Signal group (GF)</strong></dt>
                    <dd>Set of traffic signals for the same movement, controlled simultaneously. Also called a <em>signal line</em> in some professional contexts. Each GF is defined by a type (VL, TC, Pedestrian, Cyclist), a movement, a minimum green time and period durations.</dd>

                    <dt><strong>HPM, HPS, HC, HN</strong></dt>
                    <dd>Standard periods used to characterise traffic:
                        <ul style={{ marginTop: '4px' }}>
                            <li><strong>HPM</strong> — Morning peak hour</li>
                            <li><strong>HPS</strong> — Evening peak hour</li>
                            <li><strong>HC</strong> — Off-peak hour (or average hour)</li>
                            <li><strong>HN</strong> — Night hour</li>
                        </ul>
                    </dd>

                    <dt><strong>CO point (instant CO)</strong></dt>
                    <dd>Fixed point in the cycle where the controller waits for coordination. Shown in the diagram by vertical orange arrows.</dd>

                    <dt><strong>Intergreen (time)</strong></dt>
                    <dd>Minimum clearance time (in seconds) to be observed between the end of one group's green and the start of a conflicting group's green. Stored in the intergreen matrix.</dd>

                    <dt><strong>Intergreen matrix</strong></dt>
                    <dd>NxN table (N = number of groups) giving the clearance times required between each pair of conflicting groups. Enables automatic conflict detection in the diagram.</dd>

                    <dt><strong>Micro-regulation</strong></dt>
                    <dd>Set of mechanisms (actuation, skipping, early cut-off/early start, priority…) used to adjust the cycle according to actual demand (detections, buses, pedestrians).</dd>

                    <dt><strong>Green wave</strong></dt>
                    <dd>Time coordination of several successive intersections along the same corridor, so that a vehicle travelling at the design speed meets green signals continuously.</dd>

                    <dt><strong>Early start</strong></dt>
                    <dd>Counterpart of the early cut-off: it brings forward the start of a signal group's green relative to its nominal timing.</dd>

                    <dt><strong>Phase</strong></dt>
                    <dd>Part of the cycle during which a set of compatible groups is green at the same time.</dd>

                    <dt><strong>Bubble phasing diagram</strong></dt>
                    <dd>Compact graphical representation of the phases of a cycle as coloured bubbles, used as an overview of the signal plan.</dd>

                    <dt><strong>Signal plan (PF)</strong></dt>
                    <dd>Complete timing configuration of a signal cycle (durations, offsets, actions). A project can contain several signal plans (PF1, PF2, ...) to compare scenarios or handle different time periods.</dd>

                    <dt><strong>Rest point</strong></dt>
                    <dd>Fixed point in the cycle where the controller waits for an event. Shown in the diagram by vertical red arrows.</dd>

                    <dt><strong>Bus priority</strong></dt>
                    <dd>Set of mechanisms (green extension, phase skipping, rest point, etc.) giving a time advantage to public transport vehicles detected on the approach to the intersection.</dd>

                    <dt><strong>Pedestrian priority</strong></dt>
                    <dd>A13b-type sign warning of a conflict between a pedestrian period given priority and a turning movement.</dd>

                    <dt><strong>Second window</strong></dt>
                    <dd>Additional signal period for a group, allowing a second green in the cycle — used for some movements that need two slots (two-way pedestrian crossing, for example).</dd>

                    <dt><strong>BTS sync</strong></dt>
                    <dd>Synchronisation action of the “system time base” (BTS) type — aligns the local cycle with an external synchronisation signal (e.g. coordination of cascaded intersections). Shown in the diagram by vertical blue arrows.</dd>

                    <dt><strong>TMAB (maximum bus waiting time)</strong></dt>
                    <dd>Maximum waiting time allowed for a bus at the intersection. Used as a threshold in bus priority micro-regulation conditions.</dd>

                    <dt><strong>TPPh (time spent in phase)</strong></dt>
                    <dd>Micro-regulation variable giving the time elapsed since the start of the current phase. Used in conditions (e.g. extend the green while TPPh {'<'} X).</dd>

                    <dt><strong>Minimum green (Vm)</strong></dt>
                    <dd>Mandatory minimum green time of a group, ensuring safety and comfort for road users (full pedestrian crossing, vehicle clearance, etc.). Threshold below which an alert is raised.</dd>
                </dl>
            </section>
        </>
);

export default HelpContent;
