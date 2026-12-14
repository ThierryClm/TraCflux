import { cloneElement, Fragment } from 'react';
import type { CSSProperties, RefObject } from 'react';
import TimelineDiagram from '../TimelineDiagram';
import TrafficTable from '../TrafficTable';
import DiagnosticPanel from '../DiagnosticPanel';
import DiagramLegend from '../DiagramLegend';
import PhasageBulle from '../PhasageBulle';
import { APP_NAME, APP_VERSION } from '../../version';
import { scenariosAImprimer, planImprime } from '../../simulation';
import ScenariosDuPlanImprimes from './ImpressionScenarios';
import TableauComparaisonCapacite from '../TableauComparaisonCapacite';
import { cellulesComparaison, colonnesComparaison, groupesComparables } from '../../utils/comparaisonCapacite';
import '../CapacityComparison.css';
import { commentairesDuPlan, imprimerCommentaires, imprimerRemarques, remarquesRenseignees } from '../../utils/commentairesPlan';
import { imageRenseignee, phasageRenseigne, traficRenseigne } from '../../utils/disponibiliteDossier';
import { texteAvecSauts } from '../../utils/couleursTexte';
import { fitBubblesToPage, REF_IMAGE_BOX_HEIGHT, REF_IMAGE_BOX_WIDTH } from '../../utils/phasageLayout';
import { LOGO_APP } from '../../utils/logoApp';
import renderArrowSVG from '../../utils/renderArrowSVG';
import VignetteSignal from '../VignetteSignal';
import { ARROW_SIZE, BOX_H, BOX_W, fitDetachedImageBox } from '../../utils/floatingImageBox';
import { matriceDeReference } from '../../utils/matrixComparison';
import type { ActionMicro, Groupe, JeuTrafic, Matrice, PlanDeFeu, FlecheCarrefour } from '../../types/projet';
import type { ProjectProperties } from '../PropertiesPanel';
import { localeIntl, t } from '../../i18n';

type PrintType = 'matrix' | 'form' | 'diagram' | 'dossier';
type DossierSections = Record<string, boolean>;

type IntersectionArrow = FlecheCarrefour;

interface ImageDimensions {
    width: number;
    height: number;
}

interface TrafficData {
    trafficVol?: number | string;
}

interface PrintPreviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    project: {
        projectName: string | null;
        intersectionName: string;
        projectProperties: ProjectProperties;
        groups: Groupe[];
        conflictMatrix: Matrice;
        cycleLength: number;
    };
    plans: {
        pfTabs: PlanDeFeu[];
        activePFId: number;
        pfTrafficDatasetMap: Record<number, string>;
    };
    traffic: {
        activeTrafficDataset: string;
        trafficDatasets: Record<string, Record<number, TrafficData>>;
        trafficDatasetNames: string[];
    };
    /** Réglages du comparateur de capacité, imprimé tel que dans sa fenêtre. */
    comparateur: {
        pfIds: number[] | null;
        scenarios: string[];
        choixJeu: string;
        afficherVUtile: boolean;
    };
    image: {
        intersectionImage: string | null;
        intersectionArrows: IntersectionArrow[];
        imageBrightness: number;
        imageContrast: number;
        imageNaturalDims: ImageDimensions | null;
    };
    print: {
        printType: PrintType | null;
        dossierSections: DossierSections;
        dossierPortrait: boolean;
        dossierPrintWidth: number;
        descriptionPrintStyle: CSSProperties | null;
        largeurConditionsImpression: number;
        colonnesConditionsImpression: number[];
        microPrintStyle: CSSProperties | null;
        printPreviewPageRef: RefObject<HTMLDivElement | null>;
        /** Imprime l'aperçu affiché dans un onglet indépendant. */
        imprimerApercu: (type: string) => void;
    };
    actions: {
        actionData: ActionMicro[];
        microCustomFields: string[];
    };
    preferences: {
        tooltipPrefs: { diagram?: boolean; traffic?: boolean };
    };
}

interface PrintedIntersectionArrow extends IntersectionArrow {
    printX: number;
    printY: number;
}

const PHASE_LABELS: Record<string, string> = {
    ESQ: t('Esquisse'),
    AVP: t('Avant-projet'),
    PRO: t('Projet'),
    DCE: t('Consultation'),
    ACT: t('Assistance'),
    EXE: t('Exécution'),
    DOE: t('Dossier ouvrage'),
};

function PrintPreviewModal({
    isOpen,
    onClose,
    project,
    plans,
    traffic,
    image,
    print,
    actions,
    preferences,
    comparateur,
}: PrintPreviewModalProps) {
    const printPreviewModal = isOpen;
    const setPrintPreviewModal = (visible: boolean) => { if (!visible) onClose(); };
    const { projectName, intersectionName, projectProperties, groups, conflictMatrix, cycleLength } = project;
    const { pfTabs, activePFId, pfTrafficDatasetMap } = plans;
    const { activeTrafficDataset, trafficDatasets, trafficDatasetNames } = traffic;
    const donneesTrafic = { trafficDatasets: trafficDatasets as Record<string, JeuTrafic>, pfTrafficDatasetMap, activeTrafficDataset, trafficDatasetNames };
    const { intersectionImage, intersectionArrows, imageBrightness, imageContrast, imageNaturalDims } = image;
    const printedImageFrame = fitDetachedImageBox(imageNaturalDims);
    // Les symboles mesurent 96 px dans la boîte de référence 750 × 530 à
    // l'écran. Exprimée en pourcentage du cadre visible de l'image, cette même
    // taille suit ensuite toute réduction appliquée par l'impression. Une
    // largeur fixe en pixels divergeait entre portrait/paysage et selon le
    // moteur d'impression de Chrome ou Edge.
    const printedArrowWidthPercent = (ARROW_SIZE / printedImageFrame.w) * 100;
    // Les traversées piétonnes et cyclables utilisent historiquement un
    // facteur d'échelle deux fois plus grand que les mouvements véhicules
    // dans les projets existants. L'éditeur compense ce choix dans son cadre
    // de travail ; sur le plan imprimé, appliquer ce facteur tel quel doublait
    // leur emprise. La contre-échelle porte sur le cadre extérieur afin de
    // conserver le dessin, la longueur et la rotation du SVG.
    const printedArrowTypeScale = (courant: string | undefined) => (
        courant === 'Piéton' || courant === 'Cycle' ? 0.5 : 1
    );
    const printedImageArrows: PrintedIntersectionArrow[] = intersectionArrows
        .map(arrow => ({
            ...arrow,
            printX: ((((arrow.x / 100) * BOX_W) - printedImageFrame.x) / printedImageFrame.w) * 100,
            printY: ((((arrow.y / 100) * BOX_H) - printedImageFrame.y) / printedImageFrame.h) * 100,
        }))
        .filter(arrow => (
            arrow.printX >= 0 && arrow.printX <= 100 &&
            arrow.printY >= 0 && arrow.printY <= 100
        ));
    const {
        printType,
        dossierSections,
        dossierPortrait,
        dossierPrintWidth,
        descriptionPrintStyle,
        largeurConditionsImpression,
        colonnesConditionsImpression,
        microPrintStyle,
        printPreviewPageRef,
        imprimerApercu,
    } = print;
    const { actionData, microCustomFields } = actions;
    const { tooltipPrefs } = preferences;

    return (
        <>
            {/* Print Preview Modal */}
            {printPreviewModal && (
                <div className="modal-overlay print-preview-overlay" onClick={() => setPrintPreviewModal(false)}>
                    <div className="modal-content print-preview-modal-large" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>
                                {printType === 'matrix' && t('Aperçu - Matrice de dégagement')}
                                {printType === 'form' && t('Aperçu - Formulaire')}
                                {printType === 'diagram' && t('Aperçu - Diagramme')}
                                {printType === 'dossier' && t('Aperçu - Dossier complet')}
                            </h3>
                            <button className="modal-close" onClick={() => setPrintPreviewModal(false)} aria-label={t('Fermer la fenêtre')}>×</button>
                        </div>
                        <div className="print-preview-container">
                            <div className="print-preview-page" ref={printPreviewPageRef}>
                                {/* Header commun (sauf pour diagramme qui a son propre en-tête) */}
                                {printType !== 'diagram' && printType !== 'dossier' && (
                                    <div className="print-preview-header">
                                        <h2>{intersectionName || t('Sans titre')}</h2>
                                        <p>{t('{n} groupes - Cycle: {cycle}s', { n: groups.length, cycle: cycleLength })}</p>
                                    </div>
                                )}

                                {/* Contenu selon le type */}
                                {printType === 'matrix' && (
                                    <div className="print-preview-matrix">
                                        <table className="preview-matrix-table">
                                            <thead>
                                                <tr>
                                                    <th></th>
                                                    {groups.map(g => (
                                                        <th key={g.id}>{g.id}</th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {groups.map((fromGroup, fromIdx) => (
                                                    <tr key={fromGroup.id}>
                                                        <td className="row-header">{fromGroup.id}</td>
                                                        {groups.map((toGroup, toIdx) => (
                                                            <td
                                                                key={toGroup.id}
                                                                className={fromIdx === toIdx ? 'diagonal' : ''}
                                                            >
                                                                {fromIdx !== toIdx ? (conflictMatrix[fromIdx]?.[toIdx] || '') : ''}
                                                            </td>
                                                        ))}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                {printType === 'form' && (
                                    <div className="print-preview-form">
                                        <table className="preview-form-table">
                                            <thead>
                                                <tr>
                                                    <th>{t('GF')}</th>
                                                    <th>{t('Nom')}</th>
                                                    <th>{t('Type')}</th>
                                                    <th>{t('Déc')}</th>
                                                    <th>{t('V')}</th>
                                                    <th>{t('J')}</th>
                                                    <th>{t('R')}</th>
                                                    <th>{t('Vm')}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {groups.map(g => (
                                                    <tr key={g.id}>
                                                        <td>{g.id}</td>
                                                        <td>{g.name || ''}</td>
                                                        <td>{g.type || 'VL'}</td>
                                                        <td>{g.offset}</td>
                                                        <td>{g.durations?.green || 0}</td>
                                                        <td>{g.durations?.orange || 0}</td>
                                                        <td>{g.durations?.red || 0}</td>
                                                        <td>{g.minGreen || 0}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                {/* Colonne « Action_Micro » : à l'écran, un champ de largeur fixe en
                                    police à chasse fixe, qui replie le texte. À l'impression la cellule
                                    recevait la chaîne entière sur une ligne — la colonne mangeait la page
                                    et les autres se tassaient. On y remet le même repli, exprimé en
                                    caractères (unité ch, exacte en chasse fixe) : largeur de la colonne
                                    écran divisée par la chasse (≈ 0,6 × 16,8 px, la taille du champ). */}
                                {printType === 'diagram' && (() => {
                                    // A4 paysage avec marges 5mm: ~287mm x 200mm
                                    // A4 paysage marges 10mm: ~277mm = ~1047px à 96dpi
                                    // Marge de sécurité pour variations navigateur
                                    const printPageWidth = 960; // A4 paysage avec marges navigateur
                                    // Sidebar: ~325px fixe en CSS (commentaires/remarques masquées)
                                    const printSidebarWidth = 325;
                                    const printTimelineWidth = printPageWidth - printSidebarWidth; // ~635px

                                    // Référence : 100s = pleine largeur timeline
                                    // Cycles <= 100s : même PPS (1 seconde = même largeur)
                                    // Cycles > 100s : PPS réduit pour tenir dans la page
                                    const referenceCycle = 100;
                                    const referencePPS = (printTimelineWidth / referenceCycle) * 0.95;
                                    const optimalPPS = cycleLength <= referenceCycle
                                        ? referencePPS
                                        : printTimelineWidth / cycleLength;

                                    // Scale de sécurité si le diagramme dépasse la page
                                    const estimatedWidth = printSidebarWidth + (cycleLength * optimalPPS);
                                    const printScale = estimatedWidth > printPageWidth
                                        ? printPageWidth / estimatedWidth : 1;

                                    return (
                                    <div className="print-preview-diagram print-preview-landscape" style={
                                        printScale < 1 ? {
                                            transform: `scale(${printScale.toFixed(3)})`,
                                            transformOrigin: 'top left',
                                            width: `${Math.ceil(100 / printScale)}%`
                                        } : {}
                                    }>
                                        {/* En-tête du diagramme */}
                                        <div className="print-diagram-header">
                                            <h3>{t('Diagramme {carrefour} - {plan}', { carrefour: intersectionName || t('Sans titre'), plan: pfTabs.find(pf => pf.id === activePFId)?.name || 'PF1' })}</h3>
                                        </div>

                                        {/* Diagramme réel - A4 paysage optimisé */}
                                        <div className="print-diagram-content">
                                            <TimelineDiagram
                                                groups={groups}
                                                globalTime={0}
                                                onGroupClick={() => {}}
                                                pixelsPerSecond={optimalPPS}
                                                flechesBasAuPied
                                                conflicts={[]}
                                                conflictMatrix={conflictMatrix}
                                                updateGroupParams={() => {}}
                                                cycleLength={cycleLength}
                                                actionData={actionData}
                                                updateActionRow={() => {}}
                                                startDrag={() => {}}
                                                endDrag={() => {}}
                                                showDependencies={false}
                                                dependencyGap={20}
                                                hoveredActionId={null}
                                                setHoveredActionId={() => {}}
                                                planName={pfTabs.find(pf => pf.id === activePFId)?.name || 'PF1'}
                                            tooltipsEnabled={tooltipPrefs.diagram}
                                            />
                                        </div>

                                        {/* Conditions de micro-régulation */}
                                        {actionData.filter(row => row.gf || row.action || row.description || row.deb !== '' || row.fin !== '').length > 0 && (
                                            <div className="print-actions-section">
                                                <h4>{t('Conditions de micro-régulation')}</h4>
                                                <table className="print-actions-table" style={{ width: `${largeurConditionsImpression}px`, tableLayout: 'fixed' }}>
                                                    {/* Largeurs de l'écran, colonne par colonne : cf. colonnesConditionsImpression. */}
                                                    <colgroup>{colonnesConditionsImpression.map((l, i) => <col key={i} style={{ width: `${l}px` }} />)}</colgroup>
                                                    <thead>
                                                        <tr>
                                                            <th>{t('GF')}</th>
                                                            <th>{t('Action')}</th>
                                                            <th>{t('Description')}</th>
                                                            <th>{t('Déb')}</th>
                                                            <th>{t('Fin')}</th>
                                                            <th>{t('Abrv')}</th>
                                                            <th>Action_Micro</th>
                                                            <th colSpan={2}>{t('Plage')}</th>
                                                            <th colSpan={4}>{t('Action GF')}</th>
                                                        </tr>
                                                        <tr className="print-actions-subheader">
                                                            <th></th>
                                                            <th></th>
                                                            <th></th>
                                                            <th></th>
                                                            <th></th>
                                                            <th></th>
                                                            <th></th>
                                                            <th>1</th>
                                                            <th>2</th>
                                                            <th>1</th>
                                                            <th>2</th>
                                                            <th>3</th>
                                                            <th>4</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {actionData
                                                            .filter(row => row.gf || row.action || row.description || row.deb !== '' || row.fin !== '')
                                                            .map(row => (
                                                                <tr key={row.id}>
                                                                    <td>{row.gf}</td>
                                                                    <td>{row.action}</td>
                                                                    <td className="print-desc-cell"><div className="print-desc-wrap" style={descriptionPrintStyle || undefined}>{row.description}</div></td>
                                                                    <td>{row.deb}</td>
                                                                    <td>{row.fin}</td>
                                                                    <td>{row.abrv}</td>
                                                                    <td className="print-micro-cell"><div className="print-micro-wrap" style={microPrintStyle || undefined}>{row.micro}</div></td>
                                                                    <td>{row.plage1}</td>
                                                                    <td>{row.plage2}</td>
                                                                    <td>{row.actGf1}</td>
                                                                    <td>{row.actGf1Gf2}</td>
                                                                    <td>{row.actGf1Gf3}</td>
                                                                    <td>{row.actGf1Gf4}</td>
                                                                </tr>
                                                            ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}

                                        {/* Pied de page: chemin du fichier JSON à gauche, date à droite */}
                                        <div className="print-diagram-footer">
                                            <span className="print-footer-path">
                                                {`${APP_NAME} ${APP_VERSION}`}
                                            </span>
                                        </div>
                                    </div>
                                    );
                                })()}

                                {printType === 'dossier' && (() => {
                                    // A4 paysage marges 10mm: largeur utile = 277mm = 1047px à 96dpi.
                                    // On utilise 1035px pour laisser une petite marge de securite (~12 px) :
                                    // 1040px coupait juste le trait droit du cadre du diagramme sur les cycles
                                    // longs (137s observe), 1035px le rend visible sans rogner la largeur utile.
                                    // dossierPrintWidth est mesuré (cf. état plus haut) : il vaut la
                                    // largeur réelle du conteneur d'impression, et non un chiffre figé.
                                    // On lui retire une marge : viser la largeur au pixel près faisait
                                    // tomber la dernière graduation hors de la page sur un cycle long,
                                    // le trait de fin de cycle et la bordure comptant eux aussi.
                                    // Marge de sécurité interne, en pixels. Elle valait 26 — près de
                                    // 7 mm — du temps où la largeur de page était RELEVÉE, donc
                                    // incertaine. Elle est maintenant décidée : 8 px suffisent à
                                    // garder la dernière graduation et la bordure dans la page.
                                    const MARGE_IMPRESSION = 8;
                                    const dossierUsableWidth = dossierPrintWidth - MARGE_IMPRESSION;
                                    // Sidebar TimelineDiagram reelle = 325px (sans commentaires/remarques masques)
                                    // Largeur du bandeau des groupes SUR LA FEUILLE — resserré par
                                    // rapport à l'écran (cf. App.css) : les champs y sont en lecture
                                    // seule et n'ont pas besoin d'une zone de clic. Les deux valeurs
                                    // doivent rester d'accord, sinon la frise est calculée pour une
                                    // place qu'elle n'a pas.
                                    const dossierSidebarReal = 315;
                                    // Réduction propre à la MATRICE, pour qu'elle n'élargisse pas la page.
                                    //
                                    // Sa largeur suit le nombre de groupes : colonne des noms, puis une
                                    // colonne par groupe. Au-delà d'une trentaine, elle dépasse la feuille
                                    // et le navigateur réduit alors tout le document. On la réduit donc
                                    // elle seule, ce qui garde les noms sur une ligne et la matrice sur une
                                    // page — le repli des noms, essayé d'abord, doublait la hauteur des
                                    // lignes et la faisait déborder sur plusieurs feuilles.
                                    // La largeur naturelle est estimée : colonne des noms ≈ 130 px, puis
                                    // 27 px par groupe. Une petite matrice n'est pas touchée.
                                    const largeurMatriceEstimee = 130 + groups.length * 27;
                                    const zoomMatrice = Math.min(1, dossierUsableWidth / largeurMatriceEstimee);
                                    // Même remède pour le tableau des conditions, mais sur une
                                    // largeur MESURÉE et non estimée : ses colonnes sont réglables
                                    // par l'utilisateur. On le réduit au lieu de redistribuer ses
                                    // colonnes — la répartition changeait les retours à la ligne et
                                    // ne donnait plus la présentation du projet.
                                    // Le facteur joue dans les DEUX SENS. Borné à 1, le tableau
                                    // se dimensionnait sur son contenu et laissait une bande vide à
                                    // droite ; sa largeur différant de celle de l'écran, ses retours
                                    // à la ligne tombaient ailleurs. Posé à la largeur de l'écran
                                    // puis mis à l'échelle de la page, il garde exactement la
                                    // composition du projet — `zoom` agrandissant aussi le texte,
                                    // les coupures retombent aux mêmes mots.
                                    // Plafond à 1,5 : au-delà, un tableau étroit à l'écran
                                    // deviendrait démesuré sur la feuille.
                                    const zoomConditions = Math.min(1.5, dossierUsableWidth / largeurConditionsImpression);
                                    // Cycle de référence de l'échelle homogène, propre au format.
                                    //
                                    // La règle ne change pas : en deçà du cycle de référence, une
                                    // seconde vaut toujours la même largeur — deux dossiers restent
                                    // comparables ; au-delà, on comprime pour remplir la page.
                                    // Seul le seuil s'adapte à la largeur disponible : 277 mm en
                                    // paysage contre 190 en portrait, où l'on vise donc des cycles
                                    // plus courts.
                                    const refCycle = dossierPortrait ? 80 : 120;

                                    // Fonctions de calcul trafic (dupliquées de TrafficTable)

                                    const dossierSmallLogos = (projectProperties.logoMoa || projectProperties.logoMoe) ? (
                                        <span className="dossier-header-logos">
                                            {projectProperties.logoMoa && <img src={projectProperties.logoMoa} alt="" />}
                                            {projectProperties.logoMoe && <img src={projectProperties.logoMoe} alt="" />}
                                        </span>
                                    ) : null;

                                    return (
                                    <div className="print-preview-dossier">
                                        {/* Logos : UNE fois par feuille, en haut à droite.
                                            Ils étaient répétés dans le titre de chaque section, donc
                                            plusieurs fois sur une page qui en porte plusieurs. Un élément
                                            en position fixe est réémis par le navigateur sur chaque page
                                            imprimée — la marge de page, elle, n'accepte pas d'image. */}
                                        {dossierSmallLogos && <div className="dossier-logos-page">{dossierSmallLogos}</div>}
                                        {/* 1. Titre du projet avec logos et informations */}
                                        <div className="print-dossier-section print-dossier-title">
                                            <div className="dossier-title-logos">
                                                <div className="dossier-title-logo-left">
                                                    {/* Le logo de l'outil ouvre la rangée ; celui du maître
                                                        d'ouvrage, quand il existe, se place à sa droite. */}
                                                    <img src={LOGO_APP} alt="TraCflux" className="dossier-logo-app" />
                                                    {projectProperties.logoMoa && <img src={projectProperties.logoMoa} alt="" className="dossier-logo-large" />}
                                                </div>
                                                <div className="dossier-title-center">
                                                    <h2>{t('Carrefour {nom}', { nom: intersectionName || t('Sans titre') })}</h2>
                                                    <p className="dossier-title-commune">
                                                        {projectProperties.commune ? t('Commune de {commune}', { commune: projectProperties.commune }) : (projectName || '')}
                                                    </p>
                                                </div>
                                                <div className="dossier-title-logo-right">
                                                    {projectProperties.logoMoe && <img src={projectProperties.logoMoe} alt="" className="dossier-logo-large" />}
                                                </div>
                                            </div>
                                        </div>

                                        {/* 2. Plan du carrefour + Propriétés du projet */}
                                        {dossierSections.image && imageRenseignee(intersectionImage) && (
                                        <div className="print-dossier-section print-dossier-image-props">
                                            <div className="dossier-image-props-headers">
                                                <h3 className="dossier-image-props-h3-left">{t('Plan du carrefour')}</h3>
                                                <h3 className="dossier-image-props-h3-right">{t('Propriétés du projet')}</h3>
                                            </div>
                                            <div className="dossier-image-props-row">
                                            <div className="dossier-image-col">
                                            {intersectionImage ? (
                                                <div className="dossier-image-container">
                                                    <img
                                                        src={intersectionImage}
                                                        alt={t('Carrefour')}
                                                        className="dossier-carrefour-img"
                                                        style={{ filter: `brightness(${imageBrightness}%) contrast(${imageContrast}%)` }}
                                                    />
                                                    {printedImageArrows.map(arrow => {
                                                        const group = groups.find(g => String(g.id) === String(arrow.groupId));
                                                        const courant = group?.courant || '';

                                                        return (
                                                            <div
                                                                key={`plan-arrow-${arrow.id}`}
                                                                className="dossier-plan-arrow"
                                                                style={{
                                                                    left: `${arrow.printX}%`,
                                                                    top: `${arrow.printY}%`,
                                                                    width: `${printedArrowWidthPercent * printedArrowTypeScale(courant)}%`,
                                                                    aspectRatio: '1 / 1',
                                                                }}
                                                            >
                                                                <div
                                                                    className="dossier-plan-arrow-symbol"
                                                                    style={{
                                                                        transform: `rotate(${arrow.rotation || 0}deg) scale(${arrow.scale || 1})`,
                                                                    }}
                                                                >
                                                                    {cloneElement(
                                                                        renderArrowSVG(
                                                                            courant,
                                                                            '#222222',
                                                                            arrow.length || 1,
                                                                            arrow.turnLength || 1,
                                                                            false,
                                                                        ),
                                                                        { style: { width: '100%', height: '100%' } },
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                    {dossierSections.gfNumbers && (() => {
                                                        // Grouper les flèches par groupId (exclure celles hors image)
                                                        const groupMap: Record<string, Array<{ x: number; y: number }>> = {};
                                                        printedImageArrows.forEach(arrow => {
                                                            if (!arrow.groupId) return;
                                                            if (arrow.x < 0 || arrow.x > 100 || arrow.y < 0 || arrow.y > 100) return;
                                                            const courant = groups.find(g => String(g.id) === String(arrow.groupId))?.courant || '';
                                                            let px = arrow.printX;
                                                            let py = arrow.printY;
                                                            // Pour TàD/TàG, décaler vers le corps (ignorer le retour)
                                                            if (courant === 'TàD' || courant === 'TàG') {
                                                                const sc = arrow.scale || 1;
                                                                const svgSz = ARROW_SIZE * sc;
                                                                const dxSvg = courant === 'TàD' ? -8 : 8;
                                                                const dySvg = 2;
                                                                const dxPx = (dxSvg / 32) * svgSz;
                                                                const dyPx = (dySvg / 32) * svgSz;
                                                                const rotRad = (arrow.rotation || 0) * Math.PI / 180;
                                                                px += (dxPx * Math.cos(rotRad) - dyPx * Math.sin(rotRad)) / printedImageFrame.w * 100;
                                                                py += (dxPx * Math.sin(rotRad) + dyPx * Math.cos(rotRad)) / printedImageFrame.h * 100;
                                                            }
                                                            const groupId = String(arrow.groupId);
                                                            if (!groupMap[groupId]) groupMap[groupId] = [];
                                                            groupMap[groupId].push({ x: px, y: py });
                                                        });
                                                        return Object.entries(groupMap).map(([gId, pts]) => {
                                                            const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
                                                            const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
                                                            const grp = groups.find(g => String(g.id) === gId);
                                                            const isPieton = grp?.courant === 'Piéton';
                                                            // La priorité piéton n'est ni un flux véhicule ni une
                                                            // traversée : elle a sa propre forme, le cercle.
                                                            const isPP = grp?.courant === 'PP';
                                                            return isPieton ? (
                                                                <div
                                                                    key={`gf-${gId}`}
                                                                    className="dossier-gf-label pieton"
                                                                    style={{ left: `${cx}%`, top: `${cy}%` }}
                                                                >
                                                                    <svg viewBox="0 0 26 24" width="26" height="24">
                                                                        <polygon points="13,1 1,23 25,23" fill="rgba(255,255,255,0.85)" stroke="#000" strokeWidth="1"/>
                                                                        <text x="13" y="20" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#000">{gId}</text>
                                                                    </svg>
                                                                </div>
                                                            ) : (
                                                                <div
                                                                    key={`gf-${gId}`}
                                                                    className={`dossier-gf-label${isPP ? ' pp' : ''}`}
                                                                    style={{ left: `${cx}%`, top: `${cy}%` }}
                                                                >
                                                                    {gId}
                                                                </div>
                                                            );
                                                        });
                                                    })()}
                                                </div>
                                            ) : (
                                                <p className="dossier-no-image">{t('(Pas d\'image)')}</p>
                                            )}
                                            </div>
                                            <div className="dossier-props-col">
                                                <table className="dossier-props-table">
                                                    <tbody>
                                                        {projectProperties.idCommune && <tr><td>{t('Id. commune')}</td><td>{projectProperties.idCommune}</td></tr>}
                                                        {projectProperties.idCarrefour && <tr><td>{t('Id. carrefour')}</td><td>{projectProperties.idCarrefour}</td></tr>}
                                                        {projectProperties.numeroDossier && <tr><td>{t('N° dossier')}</td><td>{projectProperties.numeroDossier}</td></tr>}
                                                        {projectProperties.phaseEtude && <tr><td>{t('Phase d\'étude')}</td><td>{
                                                            PHASE_LABELS[projectProperties.phaseEtude] || projectProperties.phaseEtude
                                                        }</td></tr>}
                                                        {projectProperties.moa && <tr><td>{t('Maître d\'ouvrage')}</td><td>{projectProperties.moa}</td></tr>}
                                                        {projectProperties.moe && <tr><td>{t('Concepteur')}</td><td>{projectProperties.moe}</td></tr>}
                                                        {projectProperties.bureauEtudes && <tr><td>{t('Entreprise')}</td><td>{projectProperties.bureauEtudes}</td></tr>}
                                                        {projectProperties.auteur && <tr><td>{t('Auteur')}</td><td>{projectProperties.auteur}</td></tr>}
                                                        {projectProperties.dateCreation && <tr><td>{t('Date de création')}</td><td>{new Date(projectProperties.dateCreation).toLocaleDateString(localeIntl())}</td></tr>}
                                                        {projectProperties.dateModification && <tr><td>{t('Dernière modif.')}</td><td>{new Date(projectProperties.dateModification).toLocaleString(localeIntl())}</td></tr>}
                                                        {projectProperties.commentaires && <tr><td>{t('Commentaires')}</td><td className="dossier-props-comment">{projectProperties.commentaires}</td></tr>}
                                                    </tbody>
                                                </table>
                                            </div>
                                            </div>
                                        </div>
                                        )}

                                        {/* 3. Formulaire */}
                                        {dossierSections.formulaire && (
                                        <div className="print-dossier-section print-dossier-form">
                                            <h3>{t('Formulaire')}</h3>
                                            <table className="preview-form-table">
                                                <thead>
                                                    <tr>
                                                        <th>{t('GF')}</th>
                                                        <th>{t('Nom')}</th>
                                                        <th>{t('Type')}</th>
                                                        <th>{t('Signal')}</th>
                                                        <th>{t('Courant')}</th>
                                                        <th>{t('Mini')}</th>
                                                        <th>{t('Jaune')}</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {groups.map(g => (
                                                        <tr key={g.id}>
                                                            <td>{g.id}</td>
                                                            <td>{g.name || ''}</td>
                                                            <td>{g.type || 'VL'}</td>
                                                            <td className="print-form-signal">
                                                                {g.signal && <><VignetteSignal code={g.signal} courant={g.courant} />{g.signal}</>}
                                                            </td>
                                                            <td>{g.courant || ''}</td>
                                                            <td>{g.minGreen || 0}</td>
                                                            <td>{g.durations?.orange || 0}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        )}

                                        {/* 4a. Matrice de sécurité */}
                                        {dossierSections.securiteMatrix && (
                                        <div className="print-dossier-section print-dossier-matrix" style={zoomMatrice < 1 ? { zoom: zoomMatrice.toFixed(3) } : undefined}>
                                            <h3>{t('Matrice de sécurité')}</h3>
                                            <table className="preview-matrix-table">
                                                <thead>
                                                    <tr>
                                                        <th></th>
                                                        <th className="col-name-header">{t('Nom')}</th>
                                                        {groups.map(g => (
                                                            <th key={g.id}>{g.id}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(() => {
                                                        const pf1Matrix = matriceDeReference(pfTabs, activePFId)?.matrice ?? null;
                                                        const isComparing = pf1Matrix !== null;
                                                        return groups.map((fromGroup, fromIdx) => (
                                                        <tr key={fromGroup.id}>
                                                            <td className="row-header">{fromGroup.id}</td>
                                                            <td className="row-name">{fromGroup.name || ''}</td>
                                                            {groups.map((toGroup, toIdx) => {
                                                                const rawVal = fromIdx !== toIdx ? (conflictMatrix[fromIdx]?.[toIdx] || '') : '';
                                                                let val: number | '' = '';
                                                                if (rawVal !== '' && rawVal != null) {
                                                                    const numVal = parseInt(String(rawVal));
                                                                    if (!isNaN(numVal)) {
                                                                        const fromType = fromGroup.type;
                                                                        const isVehicle = (fromType === 'V' || fromType === 'VL' || fromType === 'B' || fromType === 'TC');
                                                                        val = isVehicle ? Math.max(0, numVal - (fromGroup.durations?.orange || 0)) : numVal;
                                                                    }
                                                                }
                                                                let color = null;
                                                                if (isComparing && fromIdx !== toIdx && val !== '') {
                                                                    const pf1RawVal = pf1Matrix[fromIdx]?.[toIdx];
                                                                    if (pf1RawVal !== '' && pf1RawVal != null) {
                                                                        const pf1Num = parseInt(String(pf1RawVal));
                                                                        if (!isNaN(pf1Num)) {
                                                                            const fromType = fromGroup.type;
                                                                            const isVehicle = (fromType === 'V' || fromType === 'VL' || fromType === 'B' || fromType === 'TC');
                                                                            const ref = isVehicle ? Math.max(0, pf1Num - (fromGroup.durations?.orange || 0)) : pf1Num;
                                                                            if (val > ref) color = '#f44336';
                                                                            else if (val < ref) color = '#4caf50';
                                                                        }
                                                                    }
                                                                }
                                                                return (
                                                                <td
                                                                    key={toGroup.id}
                                                                    className={fromIdx === toIdx ? 'diagonal' : ''}
                                                                    style={color ? { color, fontWeight: 'bold' } : undefined}
                                                                >
                                                                    {val}
                                                                </td>
                                                                );
                                                            })}
                                                        </tr>
                                                        ));
                                                    })()}
                                                </tbody>
                                            </table>
                                        </div>
                                        )}

                                        {/* 4b. Matrice des temps interverts */}
                                        {dossierSections.matrice && (
                                        <div className="print-dossier-section print-dossier-matrix" style={zoomMatrice < 1 ? { zoom: zoomMatrice.toFixed(3) } : undefined}>
                                            <h3>{t('Matrice des temps interverts')}</h3>
                                            <table className="preview-matrix-table">
                                                <thead>
                                                    <tr>
                                                        <th></th>
                                                        <th className="col-name-header">{t('Nom')}</th>
                                                        {groups.map(g => (
                                                            <th key={g.id}>{g.id}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(() => {
                                                        const pf1Matrix = matriceDeReference(pfTabs, activePFId)?.matrice ?? null;
                                                        const isComparing = pf1Matrix !== null;
                                                        return groups.map((fromGroup, fromIdx) => (
                                                        <tr key={fromGroup.id}>
                                                            <td className="row-header">{fromGroup.id}</td>
                                                            <td className="row-name">{fromGroup.name || ''}</td>
                                                            {groups.map((toGroup, toIdx) => {
                                                                const val = fromIdx !== toIdx ? (conflictMatrix[fromIdx]?.[toIdx] || '') : '';
                                                                let color = null;
                                                                if (isComparing && fromIdx !== toIdx && val !== '') {
                                                                    const pf1Val = pf1Matrix[fromIdx]?.[toIdx];
                                                                    const curr = parseInt(String(val)) || 0;
                                                                    const ref = (pf1Val === '' || pf1Val == null) ? 0 : parseInt(String(pf1Val));
                                                                    if (curr > ref) color = '#f44336';
                                                                    else if (curr < ref) color = '#4caf50';
                                                                }
                                                                return (
                                                                <td
                                                                    key={toGroup.id}
                                                                    className={fromIdx === toIdx ? 'diagonal' : ''}
                                                                    style={color ? { color, fontWeight: 'bold' } : undefined}
                                                                >
                                                                    {val}
                                                                </td>
                                                                );
                                                            })}
                                                        </tr>
                                                        ));
                                                    })()}
                                                </tbody>
                                            </table>
                                        </div>
                                        )}

                                        {/* 4c. Légende du diagramme */}
                                        {dossierSections.legende && (
                                        <div className="print-dossier-section print-dossier-legend">
                                            <h3>{t('Légende du diagramme')}</h3>
                                            <DiagramLegend />
                                        </div>
                                        )}

                                        {/* 5-8. Pour chaque PF : s'il est coché, diagramme + conditions
                                            micro + trafic/capacité + variables micro ; puis ses scénarios
                                            cochés, qui le suivent même si son diagramme ne s'imprime pas. */}
                                        {pfTabs.map(pf => {
                                            const pfChecked = !!dossierSections[`diagram_${pf.id}`];
                                            const pfScenarios = scenariosAImprimer(dossierSections, pf, activePFId);
                                            if (!pfChecked && pfScenarios.length === 0) return null;
                                            // Groupes, cycle et actions propres au PF (l'état de l'écran pour le PF actif)
                                            const pfPlan = planImprime(pf, { activePFId, groups, cycleLength, actionData });
                                            const { cycleLength: pfCycleLength, groups: pfGroups, actionData: pfActionData } = pfPlan;
                                            const pfDataset = pfTrafficDatasetMap[pf.id]
                                                || (trafficDatasetNames.includes(pf.name) ? pf.name : activeTrafficDataset);
                                            const pfMicroFields = pf.id === activePFId ? microCustomFields : (pf.microCustomFields || []);
                                            // PPS de base pour ce PF (basé sur son propre cycleLength)
                                            // Calcul du scale optimisé pour remplir la page
                                            const diagramPageHeight = 648;
                                            // Sans le titre interne (display:none): RULER_HEIGHT(50) + 1px border + groups*31 + 30px grid-bottom + SVG labels/flèches en bas + marge
                                            const diagramRenderedHeight = 50 + 1 + pfGroups.length * 31 + 90;

                                            // Zoom 15% pour agrandir les lignes, limité par la hauteur de page
                                            // Plus d'agrandissement des lignes.
                                            //
                                            // Le diagramme était calculé pour la largeur utile puis agrandi
                                            // de 15 %, sa largeur d'élément étant divisée d'autant pour
                                            // compenser. Sur la feuille il sortait à la largeur AVANT
                                            // agrandissement : la mise à l'échelle ne s'y appliquait pas, et
                                            // il manquait donc un septième de la page. Une compensation dont
                                            // on ne maîtrise pas l'effet vaut moins que quelques pixels de
                                            // hauteur de ligne.
                                            const rowZoom = 1;
                                            const maxScale = diagramPageHeight / diagramRenderedHeight;
                                            const combinedScale = Math.min(rowZoom, maxScale);
                                            // UNE SECONDE VAUT LA MÊME LARGEUR SUR TOUTES LES PAGES.
                                            //
                                            // C'est la raison d'être du cycle de référence : deux plans de feu se
                                            // comparent à l'œil d'une page à l'autre. Rendre la largeur TOTALE
                                            // proportionnelle au cycle — colonne des noms comprise — détruit cette
                                            // propriété, la colonne étant de largeur fixe : la seconde y vaut
                                            // 5,3 px à 46 s et 9,7 px à 120 s. C'est ce qui donnait cinq plans à
                                            // cinq échelles différentes.
                                            //
                                            // La proportion porte donc sur la TIMELINE seule : à 120 s elle
                                            // remplit la largeur restante, en deçà elle en occupe la fraction
                                            // correspondante, et la colonne s'ajoute à côté.
                                            const largeurColonneVisuelle = dossierSidebarReal * combinedScale;
                                            const timelineDispo = dossierUsableWidth - largeurColonneVisuelle;
                                            // px par seconde à l'écran de la feuille, avant mise à l'échelle
                                            const ppsVisuel = pfCycleLength <= refCycle
                                                ? timelineDispo / refCycle
                                                : timelineDispo / pfCycleLength; // cycle long : réduit pour tenir
                                            const pfPPS = ppsVisuel / combinedScale;
                                            return (
                                        <Fragment key={pf.id}>
                                        {pfChecked && (<>
                                        {/* Diagramme */}
                                        <div className="print-dossier-section print-dossier-diagram">
                                            <h3>{t('Diagramme du plan de feu : {plan} — Cycle : {cycle}s', { plan: pf.name, cycle: pfCycleLength })}</h3>
                                            <div style={{
                                                height: `${Math.ceil(diagramRenderedHeight * combinedScale)}px`,
                                                overflow: 'hidden',
                                                background: '#fff'
                                            }}>
                                                <div className="print-diagram-content dossier-diagram-content" style={{
                                                    width: `${Math.ceil(dossierSidebarReal + pfCycleLength * pfPPS)}px`,
                                                    transform: combinedScale !== 1 ? `scale(${combinedScale.toFixed(3)})` : 'none',
                                                    transformOrigin: 'top left'
                                                }}>
                                                    <TimelineDiagram
                                                        groups={pfGroups}
                                                        globalTime={0}
                                                        onGroupClick={() => {}}
                                                        pixelsPerSecond={pfPPS}
                                                        flechesBasAuPied
                                                        conflicts={[]}
                                                        conflictMatrix={conflictMatrix}
                                                        updateGroupParams={() => {}}
                                                        cycleLength={pfCycleLength}
                                                        actionData={pfActionData}
                                                        updateActionRow={() => {}}
                                                        startDrag={() => {}}
                                                        endDrag={() => {}}
                                                        showDependencies={false}
                                                        dependencyGap={20}
                                                        hoveredActionId={null}
                                                        setHoveredActionId={() => {}}
                                                        planName={pf.name}
                                                        /* La colonne des commentaires et le bloc des remarques
                                                           n'étaient pas désactivés : invisibles à l'impression,
                                                           ils occupaient tout de même 270 px de large. La mise en
                                                           page dépassait alors la feuille et le navigateur
                                                           réduisait tout le document — ce que seul le diagramme,
                                                           dimensionné en pixels, laissait voir. Le dossier imprime
                                                           les remarques dans son propre bloc, juste en dessous. */
                                                        showComments={false}
                                                        showRemarks={false}
                                                    tooltipsEnabled={tooltipPrefs.diagram}
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Commentaires des groupes du PF (case « Commentaires ») :
                                            une ligne « GF x : » par groupe commenté. */}
                                        {imprimerCommentaires(dossierSections, pf.id) && (() => {
                                            const commentaires = commentairesDuPlan(pf, { activePFId, groups });
                                            return commentaires.length > 0 ? (
                                                <div className="print-dossier-remarques print-dossier-commentaires">
                                                    <strong>{t('Commentaires :')}</strong>
                                                    {commentaires.map(c => (
                                                        <div key={c.groupId} className="print-commentaire-ligne">{t('GF {id} : {texte}', { id: c.groupId, texte: c.texte })}</div>
                                                    ))}
                                                </div>
                                            ) : null;
                                        })()}

                                        {/* Remarques du PF (case « Remarques », si non vides) */}
                                        {imprimerRemarques(dossierSections, pf.id) && remarquesRenseignees(pf) && (
                                            <div className="print-dossier-remarques">
                                                {/* Texte simple, dans la police du dossier : ni couleur ni
                                                    taille, mais les sauts de ligne saisis. */}
                                                <strong>{t('Remarques :')}</strong> <span className="print-remarques-texte">{texteAvecSauts(pf.remarques)}</span>
                                            </div>
                                        )}

                                        {/* Conditions micro pour ce PF */}
                                        {dossierSections[`conditionsMicro_${pf.id}`] && pfActionData.filter(row => row.gf || row.action || row.description || row.deb !== '' || row.fin !== '').length > 0 && (
                                            <div className="print-dossier-section print-dossier-actions">
                                                <h3>{t('Conditions de micro-régulation - {plan}', { plan: pf.name })}</h3>
                                                {/* La mise à l'échelle n'englobe QUE le tableau. Posée sur
                                                    la section, elle réduisait aussi le bandeau de titre —
                                                    14 mm ramenés à 7 ou 8 selon la largeur des colonnes —
                                                    et le contenu démarrait plus ou moins haut d'un plan de
                                                    feu à l'autre. */}
                                                <div style={zoomConditions !== 1 ? { zoom: zoomConditions.toFixed(3) } : undefined}>
                                                <table className="print-actions-table" style={{ width: `${largeurConditionsImpression}px`, tableLayout: 'fixed' }}>
                                                    {/* Largeurs de l'écran, colonne par colonne : cf. colonnesConditionsImpression. */}
                                                    <colgroup>{colonnesConditionsImpression.map((l, i) => <col key={i} style={{ width: `${l}px` }} />)}</colgroup>
                                                    <thead>
                                                        <tr>
                                                            <th>{t('GF')}</th>
                                                            <th>{t('Action')}</th>
                                                            <th>{t('Description')}</th>
                                                            <th>{t('Déb')}</th>
                                                            <th>{t('Fin')}</th>
                                                            <th>{t('Abrv')}</th>
                                                            <th>Action_Micro</th>
                                                            <th colSpan={2}>{t('Plage')}</th>
                                                            <th colSpan={4}>{t('Action GF')}</th>
                                                        </tr>
                                                        <tr className="print-actions-subheader">
                                                            <th></th><th></th><th></th><th></th><th></th><th></th><th></th>
                                                            <th>1</th><th>2</th><th>1</th><th>2</th><th>3</th><th>4</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {pfActionData
                                                            .filter(row => row.gf || row.action || row.description || row.deb !== '' || row.fin !== '')
                                                            .map(row => (
                                                                <tr key={row.id}>
                                                                    <td>{row.gf}</td>
                                                                    <td>{row.action}</td>
                                                                    <td className="print-desc-cell"><div className="print-desc-wrap" style={descriptionPrintStyle || undefined}>{row.description}</div></td>
                                                                    <td>{row.deb}</td>
                                                                    <td>{row.fin}</td>
                                                                    <td>{row.abrv}</td>
                                                                    <td className="print-micro-cell"><div className="print-micro-wrap" style={microPrintStyle || undefined}>{row.micro}</div></td>
                                                                    <td>{row.plage1}</td>
                                                                    <td>{row.plage2}</td>
                                                                    <td>{row.actGf1}</td>
                                                                    <td>{row.actGf1Gf2}</td>
                                                                    <td>{row.actGf1Gf3}</td>
                                                                    <td>{row.actGf1Gf4}</td>
                                                                </tr>
                                                            ))}
                                                    </tbody>
                                                </table>
                                                </div>
                                            </div>
                                        )}

                                        {/* Variables micro pour ce PF */}
                                        {dossierSections[`variablesMicro_${pf.id}`] && pfMicroFields.some(f => f && f.trim()) && (
                                            <div className="print-dossier-section print-dossier-variables">
                                                <h3>{t('Variables micro - {plan}', { plan: pf.name })}</h3>
                                                <div className="dossier-variables-list">
                                                    {pfMicroFields.map((field, index) => (
                                                        field && field.trim() ? (
                                                            <p key={index}>{field}</p>
                                                        ) : null
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Phasage bulle pour ce PF (si image + flèches existent) */}
                                        {dossierSections[`phasageBulle_${pf.id}`] && phasageRenseigne(pf, intersectionImage, intersectionArrows) && (() => {
                                            const bulleCount = pf.phasageBulleCount || 4;
                                            const bulleCycleLength = pf.id === activePFId ? cycleLength : (pf.cycleLength || cycleLength);
                                            // Le dessin est composé DIRECTEMENT à la taille de la page.
                                            //
                                            // Il l'était auparavant dans un canevas de 1600 px, ramené ensuite
                                            // à la feuille par une mise à l'échelle, un décalage de recentrage
                                            // et une contre-échelle pour les étiquettes. Chaque couche
                                            // rattrapait la précédente, et leur composition n'était plus
                                            // prévisible : mesures justes à chaque étape, page fausse au bout.
                                            //
                                            // Il ne reste qu'une inconnue — la taille de bulle — résolue pour
                                            // que le dessin remplisse la page, bulles tangentes entre elles et
                                            // arcs les contournant. Plus rien n'est mis à l'échelle après coup.
                                            // Géométrie de la feuille : DÉCIDÉE, jamais mesurée.
                                            //
                                            // Une A4 paysage mesure 297 × 210 mm ; les marges de @page en
                                            // retirent 10 mm de chaque côté et 7 mm en bas, soit 277 × 193 mm
                                            // imprimables. On y réserve un bandeau haut pour le titre et les
                                            // logos, une marge basse, et le dessin occupe le reste. Ces trois
                                            // valeurs sont fixées ici ET dans App.css, qui donne au conteneur
                                            // exactement cette taille : le dessin est donc calculé pour la
                                            // boîte où il sera posé, sans écart possible.
                                            //
                                            // Auparavant la page était reconstituée : largeur relevée pendant
                                            // une impression et mise en cache, rapport théorique, hauteur de
                                            // titre forfaitaire, coefficients de marge et de prudence. Six
                                            // sources qui ne s'accordaient jamais, et un relevé qui ne servait
                                            // qu'à l'impression SUIVANTE — d'où un dessin toujours calé sur la
                                            // page précédente, et la dernière bulle rognée par le conteneur.
                                            // En millimètres il n'y a plus rien à relever : px et mm sont deux
                                            // unités absolues du même système, le navigateur fait la
                                            // conversion, et une impression à 80 % réduit tout ensemble.
                                            // Paysage : 297 - 2 × 10 mm de marge ; 148 mm est un maximum
                                            // vérifié par impression réelle (à 150, 4 phases débordent).
                                            // Portrait : 210 - 20 de marge, et la composition y est
                                            // contrainte par la largeur, non par la hauteur.
                                            const PAGE_MM_W = dossierPortrait ? 190 : 277;
                                            const PAGE_MM_H = dossierPortrait ? 240 : 148;
                                            // La composition se calcule DIRECTEMENT en millimètres et
                                            // s'exprime en millimètres : plus aucune conversion vers les
                                            // pixels, dont le rapport au millimètre n'est pas celui qu'on
                                            // croit dans le rendu d'impression.
                                            const PAGE_W = PAGE_MM_W;
                                            const PAGE_H = PAGE_MM_H;
                                            const dessin = fitBubblesToPage({
                                                count: bulleCount,
                                                ratio: pf.phasageBubbleRatio ?? 100,
                                                ellipseScale: pf.phasageEllipseScale ?? 100,
                                                pageWidth: PAGE_W,
                                                pageHeight: PAGE_H,
                                                jeu: 1.02 // un cheveu de jour entre bulles voisines
                                            });
                                            // Image ratio: hide ellipse if very elongated
                                            const imgRatio = imageNaturalDims!.width / imageNaturalDims!.height;
                                            const hideOvals = imgRatio > 1.5 || imgRatio < (1 / 1.5);
                                            // Visible image bounds within bubble (object-fit: contain).
                                            // Rapport du cadre où le plan est posé. C'est celui de l'image du
                                            // carrefour, dont la bulle reprend la forme : l'écrire à part le
                                            // laissait mentir dès que ce cadre changeait.
                                            const bubbleAspect = REF_IMAGE_BOX_WIDTH / REF_IMAGE_BOX_HEIGHT;
                                            let arrowXMin = 0, arrowXMax = 100, arrowYMin = 0, arrowYMax = 100;
                                            if (imgRatio > bubbleAspect) {
                                                const visH = (bubbleAspect / imgRatio) * 100;
                                                arrowYMin = (100 - visH) / 2;
                                                arrowYMax = 100 - arrowYMin;
                                            } else {
                                                const visW = (imgRatio / bubbleAspect) * 100;
                                                arrowXMin = (100 - visW) / 2;
                                                arrowXMax = 100 - arrowXMin;
                                            }
                                            return (
                                            <div className="print-dossier-section print-dossier-phasage dossier-phasage-centered">
                                                <h3>{t('Phasage bulle - {plan}', { plan: pf.name })}</h3>
                                                <div className={`dossier-phasage-content ${hideOvals ? 'phasage-hide-ovals' : ''}`}>
                                                    <PhasageBulle
                                                        groups={pfGroups}
                                                        cycleLength={bulleCycleLength}
                                                        intersectionImage={intersectionImage}
                                                        intersectionArrows={intersectionArrows.filter(a => a.x >= arrowXMin && a.x <= arrowXMax && a.y >= arrowYMin && a.y <= arrowYMax)}
                                                        actionData={pfActionData}
                                                        selectedActions={[]}
                                                        intersectionName={intersectionName}
                                                        planName={pf.name}
                                                        initialTimes={pf.phasageBulleTimes || [0, 0, 0, 0, 0, 0]}
                                                        initialCount={bulleCount}
                                                        imageBrightness={imageBrightness}
                                                        imageContrast={imageContrast}
                                                        initialBubbleScale={dessin.bubbleScale}
                                                        initialEllipseScale={dessin.ellipseScale}
                                                        initialBubbleRatio={pf.phasageBubbleRatio ?? 100}
                                                        ellipseScaleX={dessin.ellipseScaleX}
                                                        arrowOffsetX={dessin.arrowOffsetX}
                                                        arrowOffsetY={dessin.arrowOffsetY}
                                                        unite="mm"
                                                    />
                                                </div>
                                            </div>
                                            );
                                        })()}

                                        {/* Données de trafic et calcul de capacité pour ce PF */}
                                        {dossierSections[`traficCapacite_${pf.id}`] && traficRenseigne(pf, donneesTrafic) && (
                                            <div className="print-dossier-section print-dossier-traffic">
                                                <h3>{t('Données de trafic et calcul de capacité - {plan}', { plan: pf.name })}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{t('Données de trafic : {jeu}', { jeu: pfDataset })}</h3>
                                                {/* Le même composant qu'à l'écran, en lecture seule.
                                                    Ce tableau était recopié à la main, et la copie avait
                                                    divergé : elle ajoutait les groupes non-VL porteurs de
                                                    données trafic — que l'écran n'affiche pas — et calculait
                                                    avec le cycle et les actions du plan ACTIF, non de celui
                                                    qu'elle imprimait, d'où des capacités différentes d'une
                                                    page à l'autre pour les mêmes groupes. */}
                                                <TrafficTable
                                                    groups={pfGroups}
                                                    cycleLength={pfCycleLength}
                                                    activeTrafficDataset={pfDataset}
                                                    setActiveTrafficDataset={() => {}}
                                                    updateTrafficData={() => {}}
                                                    getTrafficData={(id: number) => (trafficDatasets[pfDataset] || {})[id] || {}}
                                                    updateGroupParams={() => {}}
                                                    trafficDatasetNames={trafficDatasetNames}
                                                    copyTrafficDataset={() => {}}
                                                    addCustomTrafficDataset={() => {}}
                                                    actionData={pfActionData}
                                                    simulationSelectedActions={[]}
                                                    readOnly
                                                    tooltipsEnabled={false}
                                                />
                                            </div>
                                        )}

                                        {/* Réserve de capacité (même calcul que le panneau à l'écran) */}
                                        {dossierSections[`reserveCapacite_${pf.id}`] && traficRenseigne(pf, donneesTrafic) && (
                                            <div className="print-dossier-section print-dossier-reserve">
                                                <h3>{t('Réserve de capacité - {plan}', { plan: pf.name })}</h3>
                                                {/* Même jeu de données que le tableau ci-dessus.
                                                    Il lisait le jeu ACTIF à l'écran, et sans la reprise du
                                                    nom du plan : sur un projet dont le jeu porte le nom du
                                                    plan, le tableau trouvait les volumes et la réserve
                                                    réclamait de les saisir, juste en dessous. */}
                                                <DiagnosticPanel
                                                    groups={pfGroups}
                                                    cycleLength={pfCycleLength}
                                                    getTrafficData={(id: number) => (trafficDatasets[pfDataset] || {})[id] || {}}
                                                    actionData={pfActionData}
                                                    activeTrafficDataset={pfDataset}
                                                    hideTitle={true}
                                                    tip={(t: string) => tooltipPrefs.traffic === false ? undefined : t}
                                                />
                                            </div>
                                        )}
                                        </>)}
                                        <ScenariosDuPlanImprimes
                                            nomPlan={pf.name}
                                            plan={pfPlan}
                                            scenarios={pfScenarios}
                                            sections={dossierSections}
                                            conflictMatrix={conflictMatrix}
                                            dataset={pfDataset}
                                            trafficDatasets={trafficDatasets}
                                            trafficDatasetNames={trafficDatasetNames}
                                            page={{ dossierSidebarReal, dossierUsableWidth, refCycle, microPrintStyle, tooltipsDiagram: tooltipPrefs.diagram }}
                                        />
                                        </Fragment>
                                            );
                                        })}

                                        {/* Comparateur de capacité, en fin de dossier, tel que réglé dans sa fenêtre. */}
                                        {dossierSections.comparateurCapacite && (() => {
                                            const donnees = { trafficDatasets: trafficDatasets as Record<string, JeuTrafic>, pfTrafficDatasetMap, activeTrafficDataset, trafficDatasetNames };
                                            const colonnes = colonnesComparaison(pfTabs, comparateur, donnees,
                                                { activePFId, groups, cycleLength, actionData }, conflictMatrix);
                                            const groupes = groupesComparables(groups);
                                            if (colonnes.length === 0 || groupes.length === 0) return null;
                                            // Largeur naturelle estimée : colonne des groupes, puis 50 px par
                                            // sous-colonne. Réduite au besoin pour tenir dans la feuille : le
                                            // moindre débordement ferait réduire au navigateur tout le dossier.
                                            const jeuUnique = colonnes.every(c => c.jeu === colonnes[0].jeu);
                                            const sousColonnes = colonnes.length * ((comparateur.afficherVUtile ? 2 : 1) + (jeuUnique ? 0 : 1)) + (jeuUnique ? 1 : 0);
                                            const zoomComparateur = Math.min(1, dossierUsableWidth / (200 + sousColonnes * 50));
                                            return (
                                                <div className="print-dossier-section print-dossier-comparateur">
                                                    <h3>{t('Capacité des plans de feu et des scénarios')}</h3>
                                                    <div style={zoomComparateur < 1 ? { zoom: zoomComparateur.toFixed(3) } : undefined}>
                                                        <TableauComparaisonCapacite colonnes={colonnes}
                                                            cellules={cellulesComparaison(colonnes, groupes, donnees)}
                                                            groupes={groupes} afficherVUtile={comparateur.afficherVUtile} />
                                                    </div>
                                                    <p className="cc-note-portee">
                                                        {t('Plans de feu : valeurs nominales, hors micro-régulation. Scénarios : diagramme simulé de leurs actions.')}
                                                        {' '}{t('Capacité utilisée :')} <span className="capacity-green">&lt; 76 %</span> · <span className="capacity-orange">≤ 85 %</span> · <span className="capacity-red">≤ 100 %</span> · <span className="capacity-black">&gt; 100 %</span>
                                                    </p>
                                                </div>
                                            );
                                        })()}

                                        {/* Le pied de page est géré par @page margin boxes (injecté dynamiquement) */}
                                    </div>
                                    );
                                })()}
                            </div>
                        </div>
                        <div className="modal-footer">
                            <button className="btn-cancel" onClick={() => setPrintPreviewModal(false)}>
                                {t('Annuler')}
                            </button>
                            <button
                                className="btn-confirm"
                                onClick={() => {
                                    // L'aperçu reste ouvert : l'impression se fait
                                    // dans un onglet indépendant.
                                    if (printType) imprimerApercu(printType);
                                }}
                            >
                                {t('Imprimer')}
                            </button>
                        </div>
                    </div>
                </div>
            )}


        </>
    );
}

export default PrintPreviewModal;
