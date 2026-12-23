import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import type { ChangeEvent, Dispatch, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, MutableRefObject, SetStateAction } from 'react';
import { safeShowOpenFilePicker } from '../utils/filePicker';
import { compressImageDataUrl, dataUrlBytes, formatBytes, ALERT_ABOVE_BYTES } from '../utils/imageCompressor';
import { toast } from '../utils/toast';
import { setMainOverlayOpen } from '../hooks/usePopupWindow';
import avecPriseSurvol from '../utils/priseFleche';
import { aControleDeFlot, getGroupColorAtTime as computeGroupColorAtTime, isPPLit } from '../utils/groupColorAtTime';
import { getNewIntersectionArrowDefaults } from '../utils/intersectionArrowDefaults';
import { auMoinsUnSignal, decalageNumeroSignal, echelleSignal, signalDessinable } from '../utils/aspectSignal';
import { demarrerHorloge } from '../utils/horlogeLecture';
import SignalModule from './SignalModule';
import LocalInput from './LocalInput';
import type { ActionMicro, CategorieDetecteur, Detecteur, FlecheCarrefour, Groupe, Matrice } from '../types/projet';
import {
    CATEGORIES_DETECTEUR,
    changerCategorie,
    dimensionDepuisSaisie,
    dimensionSaisissable,
    estBoucle,
    LIBELLE_CATEGORIE,
    normaliserPixelsParMetre,
    retraitDepuisSaisie,
    retraitSaisissable
} from '../utils/detecteurs';
import { etiquetteDansBoucle, renderDetecteurSVG, tailleDetecteur } from '../utils/detecteursSymboles';
import { estOccupee, intervallesDetecteur, type Intervalle } from '../utils/animationDetecteurs';
import type { SimulationResult } from '../simulation';
import type { IntersectionDisplayOption, IntersectionDisplayOptions } from '../hooks/useIntersectionDisplayOptions';
import useDetectorClock from '../hooks/useDetectorClock';
import './IntersectionImage.css';
import { lirePrefsVerrou, ZoneVerrouSaisie, MentionVerrou } from '../utils/verrouSaisie';
import { t } from '../i18n';

export interface IntersectionImageProps {
    groups: Groupe[];
    /** Image du carrefour, en data URL. */
    imageData?: string | null;
    imageFondClair?: boolean;
    onImageChange: (dataUrl: string) => void;
    arrows: FlecheCarrefour[];
    onArrowsChange: (arrows: FlecheCarrefour[]) => void;
    /** Détecteurs de terrain et leur calque sur l'image. */
    detecteurs?: Detecteur[];
    onDetecteursChange?: (detecteurs: Detecteur[]) => void;
    /** Module Détecteur activé dans Mise en page ▸ Configuration. */
    detecteurModule?: boolean;
    /** Échelle du projet : pixels de l'image par mètre. */
    pixelsParMetre?: number;
    onPixelsParMetreChange?: (value: number) => void;
    /** Trafic du jeu de données actif, pour l'animation des boucles. */
    getTrafficData?: (groupId: number) => { trafficVol?: number | string } | undefined;
    cycleLength: number;
    simulationResult?: SimulationResult | null;
    // Animation : état tenu par le parent
    isPlaying?: boolean;
    playbackSpeed?: number;
    setIsPlaying?: Dispatch<SetStateAction<boolean>>;
    currentTime?: number | null;
    setCurrentTime?: Dispatch<SetStateAction<number>>;
    // Survol partagé avec le diagramme
    hoveredArrowGroupId?: number | null;
    /** Groupes allumés ensemble : ceux de l'action survolée en simulation. */
    hoveredArrowGroupIds?: number[];
    setHoveredArrowGroupId?: (id: number | null) => void;
    /** Instant survolé sur le diagramme ; prime sur le curseur d'animation à l'arrêt. */
    hoveredDiagramTime?: number | null;
    actionData?: ActionMicro[];
    selectedActions?: number[];
    conflictMatrix?: Matrice;
    // Répertoires (File System Access API)
    lastImageDirectoryRef?: MutableRefObject<FileSystemDirectoryHandleLike | null>;
    saveDirectoryHandle?: (key: string, handle: FileSystemDirectoryHandleLike) => Promise<void>;
    recentImageDirs?: { name: string }[];
    addRecentDirectory?: (type: 'image', dirName: string) => void;
    onShowFloatingImage?: () => void;
    intersectionName?: string;
    imageBrightness?: number;
    setImageBrightness?: (value: number) => void;
    imageContrast?: number;
    setImageContrast?: (value: number) => void;
    displayOptions?: IntersectionDisplayOptions;
    onDisplayOptionChange?: (option: IntersectionDisplayOption, value: boolean) => void;
    /** Case « Image du carrefour » de Mise en page → Infobulles. */
    tooltipsEnabled?: boolean;
}

const IntersectionImage = ({
    groups,
    imageData,
    imageFondClair = true,
    onImageChange: onImageChangeProp,
    arrows,
    onArrowsChange: onArrowsChangeProp,
    detecteurs = [],
    onDetecteursChange: onDetecteursChangeProp,
    detecteurModule = false,
    pixelsParMetre = 12,
    onPixelsParMetreChange,
    getTrafficData,
    cycleLength,
    simulationResult,
    // Animation state (lifted to parent)
    isPlaying,
    playbackSpeed = 1,
    currentTime,
    setCurrentTime,
    // Hover state for diagram highlighting
    hoveredArrowGroupId,
    hoveredArrowGroupIds,
    setHoveredArrowGroupId,
    // Instant survolé sur le diagramme (prime sur le curseur d'animation)
    hoveredDiagramTime = null,
    // Action data for special actions simulation
    actionData = [],
    selectedActions = [],
    // Conflict matrix for escamotage cut zones
    conflictMatrix = [],
    // File System Access API for remembering directory
    lastImageDirectoryRef,
    saveDirectoryHandle,
    // Recent directories
    recentImageDirs = [],
    addRecentDirectory,
    // Floating image callback (handled by parent)
    onShowFloatingImage,
    // Project name
    intersectionName,
    // Image brightness/contrast (persisted with project)
    imageBrightness = 100,
    setImageBrightness: setImageBrightnessProp,
    imageContrast = 100,
    setImageContrast: setImageContrastProp,
    // Cases numéros / noms / flèches / signal (persistées avec le projet)
    displayOptions = { showCurrents: true, showGroupNumbers: true, showGroupNames: true, showArrows: false, showSignals: false, showDetecteurs: true, showDetecteurNames: true },
    onDisplayOptionChange: onDisplayOptionChangeProp,
    tooltipsEnabled = true
}: IntersectionImageProps) => {
    const onImageChange = useCallback((data: string) => { if (!lirePrefsVerrou().image) onImageChangeProp(data); }, [onImageChangeProp]);
    const onArrowsChange = useCallback((next: FlecheCarrefour[]) => { if (!lirePrefsVerrou().image) onArrowsChangeProp(next); }, [onArrowsChangeProp]);
    const onDetecteursChange = useCallback((next: Detecteur[]) => { if (!lirePrefsVerrou().image) onDetecteursChangeProp?.(next); }, [onDetecteursChangeProp]);
    const onDisplayOptionChange = (option: IntersectionDisplayOption, value: boolean) => { if (!lirePrefsVerrou().image) onDisplayOptionChangeProp?.(option, value); };
    const setImageBrightness = setImageBrightnessProp && ((value: number) => { if (!lirePrefsVerrou().image) setImageBrightnessProp(value); });
    const setImageContrast = setImageContrastProp && ((value: number) => { if (!lirePrefsVerrou().image) setImageContrastProp(value); });
    const tip = (text: string) => tooltipsEnabled ? text : undefined;
    const fileInputRef = useRef<HTMLInputElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [selectedArrow, setSelectedArrow] = useState<number | null>(null);
    const [selectedDetecteur, setSelectedDetecteur] = useState<number | null>(null);
    const [ajoutDetecteurs, setAjoutDetecteurs] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [showImageMenu, setShowImageMenu] = useState(false);

    // Même règle que la barre de menus : une liste déroulante ouverte suspend
    // la remontée des fenêtres détachées, qui la masqueraient.
    useEffect(() => {
        setMainOverlayOpen('imageMenu', showImageMenu);
        return () => setMainOverlayOpen('imageMenu', false);
    }, [showImageMenu]);
    const imageMenuRef = useRef<HTMLDivElement>(null);

    // Cases d'affichage : enregistrées avec le projet (useIntersectionDisplayOptions).
    const {
        showCurrents: courantsDemandes = true,
        showGroupNumbers,
        showGroupNames,
        showArrows,
        showDetecteurs,
        showDetecteurNames = true
    } = displayOptions;
    // Sans signal renseigné, la case est grisée et ne pèse sur rien d'autre ; son
    // choix reste mémorisé pour le jour où un signal sera saisi.
    const signalDisponible = auMoinsUnSignal(groups);
    // Flèches et signaux sont deux vues exclusives : la seconde remplace la
    // première, elle n'a donc plus besoin que les courants soient cochés.
    const showSignals = displayOptions.showSignals && signalDisponible;
    const showCurrents = courantsDemandes && !showSignals;
    // Module désactivé : les objets détecteurs restent visibles, sans leur texte.
    const afficherDetecteurs = detecteurModule ? showDetecteurs : true;
    const afficherNomsDetecteurs = detecteurModule && showDetecteurNames;
    const setShowGroupNumbers = (value: boolean) => onDisplayOptionChange?.('showGroupNumbers', value);
    const setShowGroupNames = (value: boolean) => onDisplayOptionChange?.('showGroupNames', value);
    const setShowCurrents = (value: boolean) => {
        onDisplayOptionChange?.('showCurrents', value);
        if (value) onDisplayOptionChange?.('showSignals', false);
        else onDisplayOptionChange?.('showArrows', false);
    };
    // Les deux modes de placement sont exclusifs ; aucun des deux n'est obligatoire.
    const setShowArrows = (value: boolean) => {
        onDisplayOptionChange?.('showArrows', value);
        if (value) setAjoutDetecteurs(false);
    };
    const activerAjoutDetecteurs = (value: boolean) => {
        setAjoutDetecteurs(value);
        if (value) {
            onDisplayOptionChange?.('showArrows', false);
            onDisplayOptionChange?.('showDetecteurs', true);
        }
    };
    const setShowSignals = (value: boolean) => {
        onDisplayOptionChange?.('showSignals', value);
        if (value) {
            onDisplayOptionChange?.('showCurrents', false);
            onDisplayOptionChange?.('showArrows', false);
        }
    };
    const setShowDetecteurs = (value: boolean) => {
        onDisplayOptionChange?.('showDetecteurs', value);
        if (!value) setAjoutDetecteurs(false);
    };
    const setShowDetecteurNames = (value: boolean) => onDisplayOptionChange?.('showDetecteurNames', value);

    // Une flèche ne peut être ajoutée que s'il reste un groupe porteur d'un
    // courant, servi par le plan (vert non nul) et sans flèche ; un détecteur,
    // que s'il en reste un à poser.
    const peutAjouterFleche = showCurrents && groups.some(g =>
        (g.courant || '').trim() && (g.durations?.green || 0) > 0 && !arrows.some(a => a.groupId === g.id)
    );
    const peutAjouterDetecteur = detecteurModule && showDetecteurs && detecteurs.some(d => !d.position);
    // Le mode détecteur ne vaut que si le mode flèche est fermé : les deux
    // cases ne peuvent jamais être cochées ensemble.
    const ajoutDetecteursActif = detecteurModule && ajoutDetecteurs && !showArrows && peutAjouterDetecteur;

    // Ce que le prochain clic posera, rappelé à côté du curseur en croix :
    // « GF12 » pour une flèche, le nom du détecteur pour un détecteur.
    const prochainGroupeFleche = showArrows
        ? groups.find(g => (g.courant || '').trim() && (g.durations?.green || 0) > 0 && !arrows.some(a => a.groupId === g.id))
        : undefined;
    const prochainDetecteur = ajoutDetecteursActif ? detecteurs.find(d => !d.position) : undefined;
    const repereAjout = ajoutDetecteursActif
        ? (prochainDetecteur ? (prochainDetecteur.nom || t('Détecteur {id}', { id: prochainDetecteur.id })) : null)
        : (showArrows && prochainGroupeFleche ? `GF${prochainGroupeFleche.id}` : null);
    const repereAjoutRef = useRef<HTMLDivElement>(null);

    // Plus rien à ajouter : le mode d'ajout de flèche se décoche de lui-même.
    useEffect(() => {
        if (showArrows && !peutAjouterFleche) onDisplayOptionChange?.('showArrows', false);
    }, [showArrows, peutAjouterFleche]); // eslint-disable-line react-hooks/exhaustive-deps

    // L'image est affichée dans une boîte fixe de 750 × 530 : l'échelle du
    // projet s'entend directement en pixels affichés, sans conversion.
    const pixelsParMetreAffiche = pixelsParMetre;

    // Animation des boucles : les plages sont calculées une fois par état de
    // simulation, puis seulement interrogées à l'instant affiché.
    const cycleAnimation = simulationResult?.simulatedCycleLength || cycleLength;
    const contexteAnimation = useMemo(() => ({
        cycleLength: cycleAnimation,
        groups,
        arrows,
        getTrafficData: getTrafficData ?? (() => undefined),
        simulationResult,
        actionData,
        selectedActions,
        conflictMatrix,
        pixelsParMetre
    }), [cycleAnimation, groups, arrows, getTrafficData, simulationResult, actionData, selectedActions, conflictMatrix, pixelsParMetre]);
    const intervallesParDetecteur = useMemo(() => {
        const map = new Map<number, Intervalle[]>();
        for (const detecteur of detecteurs) {
            if (detecteur.position) map.set(detecteur.id, intervallesDetecteur(detecteur, contexteAnimation));
        }
        return map;
    }, [detecteurs, contexteAnimation]);
    const [applyToAllSameType, setApplyToAllSameType] = useState(false);

    // Close image menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (imageMenuRef.current && !imageMenuRef.current.contains(e.target as Node | null)) {
                setShowImageMenu(false);
            }
        };
        if (showImageMenu) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showImageMenu]);

    // Animation refs

    // Compresse l'image importée (redimensionnement + WebP) avant de l'appliquer,
    // puis alerte si elle reste volumineuse. L'image source n'est pas modifiée.
    const applyImportedImage = useCallback(async (rawDataUrl: string) => {
        const originalBytes = dataUrlBytes(rawDataUrl);
        const { dataUrl, compressed } = await compressImageDataUrl(rawDataUrl);
        onImageChange(dataUrl);

        const finalBytes = dataUrlBytes(dataUrl);
        if (compressed && originalBytes > 0) {
            const reduction = Math.round((1 - finalBytes / originalBytes) * 100);
            toast.success(t('Image chargée et optimisée : {avant} → {apres} (−{reduction} %)', { avant: formatBytes(originalBytes), apres: formatBytes(finalBytes), reduction }));
        } else {
            toast.success(t('Image chargée ({taille})', { taille: formatBytes(finalBytes) }));
        }

        if (finalBytes > ALERT_ABOVE_BYTES) {
            toast.info(t('Image encore volumineuse (> 1 Mo) après optimisation. Pour alléger le projet, utilisez une image de définition plus modeste.'));
        }
    }, [onImageChange]);

    // Lit un fichier ou un blob en data URL, puis l'applique comme image.
    const lireEtAppliquer = (blob: Blob) => {
        const reader = new FileReader();
        reader.onload = () => {
            applyImportedImage(reader.result as string);
        };
        reader.readAsDataURL(blob);
    };

    // Handle image upload via File System Access API
    const handleImageUpload = async (e?: ChangeEvent<HTMLInputElement>) => {
        // If called from input element (fallback)
        if (e && e.target && e.target.files) {
            const file = e.target.files[0];
            if (file && file.type.startsWith('image/')) {
                lireEtAppliquer(file);
            }
            return;
        }

        // Use File System Access API if available
        if (window.showOpenFilePicker) {
            try {
                const options: FilePickerOptionsLike = {
                    types: [{
                        description: t('Images (photos aériennes, plans, schémas)'),
                        accept: {
                            'image/*': ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.avif']
                        }
                    }],
                    multiple: false
                };

                // Use last image directory if available
                if (lastImageDirectoryRef?.current) {
                    options.startIn = lastImageDirectoryRef.current;
                }

                const [fileHandle] = await safeShowOpenFilePicker(options);
                const file = await fileHandle.getFile();

                // Save directory handle
                try {
                    const dirHandle = await fileHandle.getParent?.();
                    if (dirHandle && lastImageDirectoryRef && saveDirectoryHandle) {
                        lastImageDirectoryRef.current = dirHandle;
                        await saveDirectoryHandle('lastImageDirectory', dirHandle);
                        // Ajouter aux répertoires récents
                        if (addRecentDirectory) {
                            addRecentDirectory('image', dirHandle.name);
                        }
                    }
                } catch {
                    // getParent not always available
                }

                if (file.type.startsWith('image/')) {
                    lireEtAppliquer(file);
                }
            } catch (err) {
                if (err.name !== 'AbortError') {
                    console.error('Erreur sélection image:', err);
                }
            }
        } else {
            // Fallback to input element
            fileInputRef.current?.click();
        }
    };

    // Capture d'écran (écran / fenêtre / onglet au choix de l'utilisateur) via
    // l'API Screen Capture. On saisit une image fixe de la surface choisie et
    // on la fait passer par le même chemin que le chargement fichier
    // (compression + optimisation + recadrage ultérieur).
    const handleScreenCapture = async () => {
        setShowImageMenu(false);
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            toast.error(t("La capture d'écran n'est pas supportée par ce navigateur (nécessite un contexte sécurisé : localhost ou HTTPS)."));
            return;
        }
        let stream: MediaStream | undefined;
        try {
            stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
            const video = document.createElement('video');
            video.srcObject = stream;
            video.muted = true;
            await video.play();
            // Laisse une frame se peindre pour disposer des dimensions réelles.
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

            const w = video.videoWidth;
            const h = video.videoHeight;
            if (!w || !h) {
                toast.error(t("Capture impossible : dimensions de l'image nulles."));
                return;
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d')?.drawImage(video, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/png');

            applyImportedImage(dataUrl);
        } catch (err) {
            // AbortError / NotAllowedError = l'utilisateur a annulé le sélecteur.
            if (err.name !== 'AbortError' && err.name !== 'NotAllowedError') {
                console.error('Capture écran échouée:', err);
                toast.error(t("Échec de la capture d'écran : {message}", { message: err.message }));
            }
        } finally {
            if (stream) stream.getTracks().forEach(t => t.stop());
        }
    };

    // Colle une image depuis le presse-papiers. Cas d'usage principal :
    // l'utilisateur trace une zone avec l'outil de capture Windows
    // (Win+Maj+S), puis colle ici. L'image suit le même traitement que les
    // autres sources (optimisation + recadrage ultérieur).
    const handlePasteImage = async () => {
        setShowImageMenu(false);
        if (!navigator.clipboard || !navigator.clipboard.read) {
            toast.error(t("Le collage depuis le presse-papiers n'est pas supporté par ce navigateur (nécessite un contexte sécurisé : localhost ou HTTPS)."));
            return;
        }
        try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
                const imageType = item.types.find(t => t.startsWith('image/'));
                if (imageType) {
                    const blob = await item.getType(imageType);
                    lireEtAppliquer(blob);
                    return;
                }
            }
            toast.info(t("Aucune image dans le presse-papiers. Faites d'abord une capture (Windows : Win+Maj+S), puis recommencez."));
        } catch (err) {
            if (err.name === 'NotAllowedError') {
                toast.error(t('Accès au presse-papiers refusé. Autorisez-le dans le navigateur, puis réessayez.'));
            } else {
                console.error('Collage image échoué:', err);
                toast.error(t('Échec du collage : {message}', { message: err.message }));
            }
        }
    };

    // Le repère suit le curseur sans re-rendre la scène à chaque mouvement.
    const handleImageMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
        const repere = repereAjoutRef.current;
        const rect = containerRef.current?.getBoundingClientRect();
        if (!repere || !rect || !repereAjout) return;
        repere.style.left = `${((e.clientX - rect.left) / rect.width) * 100}%`;
        repere.style.top = `${((e.clientY - rect.top) / rect.height) * 100}%`;
        repere.style.opacity = '1';
    };
    const handleImageMouseLeave = () => {
        if (repereAjoutRef.current) repereAjoutRef.current.style.opacity = '0';
    };

    // Handle click on image to place arrow
    const handleImageClick = (e: ReactMouseEvent<HTMLDivElement>) => {
        const container = containerRef.current;
        if (!imageData || isDragging || !container) return;

        const rect = container.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;

        // Mode « Ajouter un détecteur » : ce clic pose le prochain détecteur
        // de la liste qui n'a pas encore de position, comme les flèches.
        if (ajoutDetecteursActif && onDetecteursChange) {
            const aPlacer = detecteurs.find(d => !d.position);
            if (!aPlacer) {
                toast.info(t("Tous les détecteurs sont placés. Ajoutez-en un dans l'onglet Détecteurs."));
                return;
            }
            onDetecteursChange(detecteurs.map(d =>
                d.id === aPlacer.id ? { ...d, position: { x, y } } : d
            ));
            setSelectedDetecteur(aPlacer.id);
            setSelectedArrow(null);
            return;
        }

        if (!showCurrents || !showArrows) return;

        // Find a group without an arrow yet. Un groupe sans vert dans le plan
        // n'a pas de flèche visible : il n'est pas candidat.
        const groupsWithoutArrows = groups.filter(g =>
            !arrows.some(a => a.groupId === g.id) && (g.durations?.green || 0) > 0
        );

        // Une flèche n'a de sens que portée par un mouvement : c'est le courant
        // (TD, TàD, Piéton…) qui décide du symbole tracé. Tant que la colonne
        // « Courant » de la configuration est vide pour le groupe visé, le clic
        // reste sans effet — sinon on posait une flèche « tout droit » par
        // défaut, muette sur le mouvement qu'elle est censée représenter.
        if (groups.length > 0 && groups.every(g => !(g.courant || '').trim())) {
            toast.error(t('Aucun courant renseigné : complétez la colonne « Courant » de la configuration avant de placer des flèches.'));
            return;
        }

        // Le groupe visé est le premier sans flèche QUI A un courant. Se contenter
        // du premier sans flèche bloquait tout le reste : un groupe au courant vide
        // restait indéfiniment le candidat, et plus aucune flèche ne pouvait être
        // posée pour les groupes suivants, même correctement renseignés.
        const nextGroup = groupsWithoutArrows.find(g => (g.courant || '').trim());
        const nomGroupe = (g: Groupe) => `GF${g.id}${g.name ? ` — ${g.name}` : ''}`;

        if (!nextGroup) {
            if (groupsWithoutArrows.length > 0) {
                toast.info(t('{groupes} : courant non renseigné, flèche non ajoutée.', { groupes: groupsWithoutArrows.map(nomGroupe).join(', ') }));
            }
            return;
        }

        // Les groupes sautés au passage sont signalés : sans ça, la flèche
        // atterrirait sur un autre groupe que celui attendu, sans explication.
        const ignores = groupsWithoutArrows.slice(0, groupsWithoutArrows.indexOf(nextGroup));
        if (ignores.length > 0) {
            toast.info(t('{groupes} : courant non renseigné, flèche posée pour {groupe}.', { groupes: ignores.map(nomGroupe).join(', '), groupe: nomGroupe(nextGroup) }));
        }

        const courant = nextGroup.courant || '';
        const newArrow: FlecheCarrefour = {
            id: Date.now(),
            groupId: nextGroup.id,
            x,
            y,
            rotation: 0, // Rotation in degrees (0 = up)
            ...getNewIntersectionArrowDefaults(courant)
        };
        onArrowsChange([...arrows, newArrow]);
        setSelectedArrow(newArrow.id);
        setSelectedDetecteur(null);
    };

    // Handle arrow drag
    const handleArrowMouseDown = (e: ReactMouseEvent<HTMLDivElement>, arrowId: number) => {
        e.stopPropagation();
        setSelectedArrow(arrowId);
        // La flèche prend la main sur le détecteur : c'est son éditeur que
        // l'on veut voir à droite dès qu'on clique sur une flèche.
        setSelectedDetecteur(null);
        setIsDragging(true);
        setTimeout(() => containerRef.current?.focus(), 0);

        const container = containerRef.current;
        const arrowData = arrows.find(a => a.id === arrowId);
        if (!container || !arrowData) return;
        const rect = container.getBoundingClientRect();
        const offsetX = ((e.clientX - rect.left) / rect.width) * 100 - arrowData.x;
        const offsetY = ((e.clientY - rect.top) / rect.height) * 100 - arrowData.y;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            const rect = container.getBoundingClientRect();
            const x = Math.max(0, Math.min(100, ((moveEvent.clientX - rect.left) / rect.width) * 100 - offsetX));
            const y = Math.max(0, Math.min(100, ((moveEvent.clientY - rect.top) / rect.height) * 100 - offsetY));

            onArrowsChange(arrows.map(a =>
                a.id === arrowId ? { ...a, x, y } : a
            ));
        };

        const handleMouseUp = () => {
            setIsDragging(false);
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    };

    // Déplacer un détecteur posé sur l'image.
    const handleDetecteurMouseDown = (e: ReactMouseEvent<HTMLDivElement>, id: number) => {
        e.stopPropagation();
        setSelectedDetecteur(id);
        setSelectedArrow(null);
        if (lirePrefsVerrou().image) return;

        const container = containerRef.current;
        const detecteur = detecteurs.find(d => d.id === id);
        if (!container || !detecteur?.position) return;
        setIsDragging(true);

        const rect = container.getBoundingClientRect();
        const offsetX = ((e.clientX - rect.left) / rect.width) * 100 - detecteur.position.x;
        const offsetY = ((e.clientY - rect.top) / rect.height) * 100 - detecteur.position.y;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            const rectCourant = container.getBoundingClientRect();
            const x = Math.max(0, Math.min(100, ((moveEvent.clientX - rectCourant.left) / rectCourant.width) * 100 - offsetX));
            const y = Math.max(0, Math.min(100, ((moveEvent.clientY - rectCourant.top) / rectCourant.height) * 100 - offsetY));
            onDetecteursChange(detecteurs.map(d =>
                d.id === id ? { ...d, position: { x, y } } : d
            ));
        };

        const handleMouseUp = () => {
            setIsDragging(false);
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    };

    const tournerDetecteur = (id: number) => {
        onDetecteursChange(detecteurs.map(d =>
            d.id === id ? { ...d, orientation: ((d.orientation || 0) + 45) % 360 } : d
        ));
    };

    const setDetecteurOrientation = (id: number, valeur: number | string) => {
        const orientation = ((parseInt(String(valeur), 10) || 0) % 360 + 360) % 360;
        onDetecteursChange(detecteurs.map(d =>
            d.id === id ? { ...d, orientation } : d
        ));
    };

    const retirerDetecteurDeImage = (id: number) => {
        onDetecteursChange(detecteurs.map(d =>
            d.id === id ? { ...d, position: null } : d
        ));
        setSelectedDetecteur(null);
    };

    // Rotate arrow by 45 degrees
    const rotateArrow = (arrowId: number) => {
        onArrowsChange(arrows.map(a => {
            if (a.id === arrowId) {
                const newRotation = ((a.rotation || 0) + 45) % 360;
                return { ...a, rotation: newRotation };
            }
            return a;
        }));
    };

    // Helper to get arrows of the same type as the given arrow
    const getArrowsOfSameType = (arrowId: number) => {
        const arrow = arrows.find(a => a.id === arrowId);
        if (!arrow) return [];
        const arrowCourant = getGroupInfo(arrow.groupId).courant;
        return arrows.filter(a => getGroupInfo(a.groupId).courant === arrowCourant);
    };

    // Set arrow rotation directly
    const setArrowRotation = (arrowId: number, rotation: number | string) => {
        const rotationValue = parseInt(String(rotation), 10) || 0;
        if (applyToAllSameType) {
            const sameTypeArrows = getArrowsOfSameType(arrowId);
            const sameTypeIds = new Set(sameTypeArrows.map(a => a.id));
            onArrowsChange(arrows.map(a =>
                sameTypeIds.has(a.id) ? { ...a, rotation: rotationValue } : a
            ));
        } else {
            onArrowsChange(arrows.map(a =>
                a.id === arrowId ? { ...a, rotation: rotationValue } : a
            ));
        }
    };

    // Set arrow scale (zoom)
    const setArrowScale = (arrowId: number, scale: number | string) => {
        const scaleValue = parseFloat(String(scale)) || 1;
        if (applyToAllSameType) {
            const sameTypeArrows = getArrowsOfSameType(arrowId);
            const sameTypeIds = new Set(sameTypeArrows.map(a => a.id));
            onArrowsChange(arrows.map(a =>
                sameTypeIds.has(a.id) ? { ...a, scale: scaleValue } : a
            ));
        } else {
            onArrowsChange(arrows.map(a =>
                a.id === arrowId ? { ...a, scale: scaleValue } : a
            ));
        }
    };

    // Change arrow's associated group
    const changeArrowGroup = (arrowId: number, newGroupId: number) => {
        onArrowsChange(arrows.map(a =>
            a.id === arrowId ? { ...a, groupId: newGroupId } : a
        ));
    };

    // Delete arrow
    const deleteArrow = (arrowId: number) => {
        onArrowsChange(arrows.filter(a => a.id !== arrowId));
        if (selectedArrow === arrowId) {
            setSelectedArrow(null);
        }
    };

    // Arrow keyboard navigation - refs pour données à jour dans le handler
    const arrowsRef = useRef(arrows);
    const selectedArrowRef = useRef(selectedArrow);
    const onArrowsChangeRef = useRef(onArrowsChange);
    arrowsRef.current = arrows;
    selectedArrowRef.current = selectedArrow;
    onArrowsChangeRef.current = onArrowsChange;

    const handleContainerKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
        if (!selectedArrowRef.current) return;
        const step = 0.2;
        let dx = 0, dy = 0;
        switch (e.key) {
            case 'ArrowLeft':  dx = -step; break;
            case 'ArrowRight': dx = step;  break;
            case 'ArrowUp':    dy = -step; break;
            case 'ArrowDown':  dy = step;  break;
            default: return;
        }
        e.preventDefault();
        e.stopPropagation();
        onArrowsChangeRef.current(arrowsRef.current.map(a =>
            a.id === selectedArrowRef.current
                ? { ...a, x: Math.max(0, Math.min(100, a.x + dx)), y: Math.max(0, Math.min(100, a.y + dy)) }
                : a
        ));
    }, []);

    // Un groupe sans début ni fin de vert dans le diagramme ne sert aucun
    // mouvement : sa flèche est masquée, ce qui montre les mouvements supprimés
    // d'un plan (un tourne-à-gauche écarté quand le trafic est faible, par
    // exemple). En simulation, un groupe escamoté compte comme supprimé, comme
    // dans le diagramme simulé.
    const groupeAvecVert = (groupId: number) => {
        // Un groupe piloté par un « Contrôle de flot » n'a pas de vert propre :
        // l'action dessine son fonctionnement, sa flèche reste donc visible.
        const controle = aControleDeFlot(groupId, actionData);
        const simule = simulationResult?.simulatedGroups.find(g => g.id === groupId);
        if (simule) return !simule.isEscamoted && ((simule.simulatedGreen ?? 0) > 0 || controle);
        const group = groups.find(g => g.id === groupId);
        return !!group && ((group.durations?.green || 0) > 0 || controle);
    };

    // Get group info for display
    const getGroupInfo = (groupId: number) => {
        const group = groups.find(g => g.id === groupId);
        return group ? { name: group.name, courant: group.courant || '' } : { name: '?', courant: '' };
    };

    // Signal montré à la place de la flèche : case cochée et champ Signal renseigné.
    const getSignalAffiche = (groupId: number) => {
        const signal = groups.find(g => g.id === groupId)?.signal;
        return showSignals && signalDessinable(signal) ? signal : undefined;
    };

    // Set arrow length (for Piéton/Cycle arrows)
    const setArrowLength = (arrowId: number, length: number | string) => {
        const lengthValue = parseFloat(String(length)) || 1;
        if (applyToAllSameType) {
            const sameTypeArrows = getArrowsOfSameType(arrowId);
            const sameTypeIds = new Set(sameTypeArrows.map(a => a.id));
            onArrowsChange(arrows.map(a =>
                sameTypeIds.has(a.id) ? { ...a, length: lengthValue } : a
            ));
        } else {
            onArrowsChange(arrows.map(a =>
                a.id === arrowId ? { ...a, length: lengthValue } : a
            ));
        }
    };

    // Set arrow turn length (for TàD/TàG arrows - controls the length of the horizontal part)
    const setArrowTurnLength = (arrowId: number, turnLength: number | string) => {
        const turnLengthValue = parseFloat(String(turnLength)) || 1;
        if (applyToAllSameType) {
            const sameTypeArrows = getArrowsOfSameType(arrowId);
            const sameTypeIds = new Set(sameTypeArrows.map(a => a.id));
            onArrowsChange(arrows.map(a =>
                sameTypeIds.has(a.id) ? { ...a, turnLength: turnLengthValue } : a
            ));
        } else {
            onArrowsChange(arrows.map(a =>
                a.id === arrowId ? { ...a, turnLength: turnLengthValue } : a
            ));
        }
    };

    // Render arrow SVG based on courant type
    const renderArrowSVG = (courant: string, color: string, arrowLength = 1, turnLength = 1, ppAllume = false) => {
        const strokeWidth = 3;
        const thinStrokeWidth = 2; // Thinner stroke for Piéton/Cycle
        const size = 32;

        switch (courant) {
            case 'TD': // Tout droit
                return (
                    <svg width={size} height={size} viewBox="0 0 32 32">
                        <line x1="16" y1="28" x2="16" y2="6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
                        <polyline points="8,14 16,6 24,14" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                );
            case 'TàD': // Tourne à droite
                // Reduce horizontal part: full = 26, min = 14 (just after the curve)
                const tadEndX = 14 + (12 * turnLength); // 14 to 26
                const tadArrowX = tadEndX;
                return (
                    <svg width={size} height={size} viewBox="0 0 32 32">
                        <path d={`M8,24 L8,12 Q8,8 12,8 L${tadEndX},8`} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                        <polyline points={`${tadArrowX - 6},2 ${tadArrowX},8 ${tadArrowX - 6},14`} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                );
            case 'TàG': // Tourne à gauche
                // Reduce horizontal part: full = 6, max = 18 (just after the curve)
                const tagEndX = 18 - (12 * turnLength); // 18 to 6
                const tagArrowX = tagEndX;
                return (
                    <svg width={size} height={size} viewBox="0 0 32 32">
                        <path d={`M24,24 L24,12 Q24,8 20,8 L${tagEndX},8`} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                        <polyline points={`${tagArrowX + 6},2 ${tagArrowX},8 ${tagArrowX + 6},14`} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                );
            case 'TD_TàD':
            case 'TDTàD': // Legacy support
            case 'TD-TàD': { // Tout droit + Tourne à droite
                // Longueur : rallonge la hampe vers le bas, inchangée à 1.
                // Retour : portée de la branche tournante.
                const bottom = 28 + (arrowLength - 1) * 24;
                const vb = 32 + (arrowLength - 1) * 24;
                // Branche tournante perpendiculaire à la hampe, partant de sa racine.
                // Elle croisait la hampe quand elle en partait à mi-hauteur en
                // oblique ; au pied et à 90°, les deux tracés ne se rencontrent
                // plus. « Retour » (0 à 1) règle sa portée.
                const ANGLE = Math.PI / 2;
                const ct = Math.cos(ANGLE);
                const st = Math.sin(ANGLE);
                const portee = 14 * turnLength;
                const tipX = 12 + portee * st;
                // Attache à MI-HAMPE, donc proportionnelle : à un écart fixe du pied,
            // elle se retrouvait tassée en queue dès que la longueur passait à 2.
            const racineY = (8 + bottom) / 2;
                const tipY = racineY - portee * ct;
                // Barbes de la pointe, tournées du même angle que la branche.
                const barbe = (dx: number, dy: number) => `${(tipX + dx * ct - dy * st).toFixed(2)},${(tipY + dx * st + dy * ct).toFixed(2)}`;
                return (
                    <svg width={size} height={size + (arrowLength - 1) * 24} viewBox={`0 0 32 ${vb}`}>
                        {/* Flèche tout droit */}
                        <line x1="12" y1={bottom} x2="12" y2="8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
                        <polyline points="6,14 12,8 18,14" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                        {/* Flèche tourne à droite */}
                        <path d={`M12,${racineY} L${tipX.toFixed(2)},${tipY.toFixed(2)}`} fill="none" stroke={color} strokeWidth={strokeWidth - 1} strokeLinecap="round" strokeLinejoin="round" />
                        <polyline points={`${barbe(-4, 4)} ${barbe(0, 0)} ${barbe(4, 4)}`} fill="none" stroke={color} strokeWidth={strokeWidth - 1} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                );
            }
            case 'TD_TàG':
            case 'TDTàG': // Legacy support
            case 'TD-TàG': { // Tout droit + Tourne à gauche
                const bottom = 28 + (arrowLength - 1) * 24;
                const vb = 32 + (arrowLength - 1) * 24;
                // Branche tournante perpendiculaire à la hampe, partant de sa racine.
                // Elle croisait la hampe quand elle en partait à mi-hauteur en
                // oblique ; au pied et à 90°, les deux tracés ne se rencontrent
                // plus. « Retour » (0 à 1) règle sa portée.
                const ANGLE = Math.PI / 2;
                const ct = Math.cos(ANGLE);
                const st = -Math.sin(ANGLE);
                const portee = 14 * turnLength;
                const tipX = 20 + portee * st;
                // Attache à MI-HAMPE, donc proportionnelle : à un écart fixe du pied,
            // elle se retrouvait tassée en queue dès que la longueur passait à 2.
            const racineY = (8 + bottom) / 2;
                const tipY = racineY - portee * ct;
                // Barbes de la pointe, tournées du même angle que la branche.
                const barbe = (dx: number, dy: number) => `${(tipX + dx * ct - dy * st).toFixed(2)},${(tipY + dx * st + dy * ct).toFixed(2)}`;
                return (
                    <svg width={size} height={size + (arrowLength - 1) * 24} viewBox={`0 0 32 ${vb}`}>
                        {/* Flèche tout droit */}
                        <line x1="20" y1={bottom} x2="20" y2="8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
                        <polyline points="14,14 20,8 26,14" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                        {/* Flèche tourne à gauche */}
                        <path d={`M20,${racineY} L${tipX.toFixed(2)},${tipY.toFixed(2)}`} fill="none" stroke={color} strokeWidth={strokeWidth - 1} strokeLinecap="round" strokeLinejoin="round" />
                        <polyline points={`${barbe(-4, 4)} ${barbe(0, 0)} ${barbe(4, 4)}`} fill="none" stroke={color} strokeWidth={strokeWidth - 1} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                );
            }
            case 'TD_G_D': { // Tout droit + Tourne à gauche et à droite
                // Reculer les branches latérales pour séparer leurs pointes de celle
                // du tout droit. Le recul reste proportionnel à la longueur de hampe.
                const bottom = 28 + (arrowLength - 1) * 24;
                const vb = 32 + (arrowLength - 1) * 24;
                const portee = 14 * turnLength;
                const racineY = 8 + (bottom - 8) * 0.65;
                // Une branche par côté : sens = +1 à droite, -1 à gauche. La branche
                // étant horizontale, les barbes se déduisent sans rotation.
                const branche = (sens: number) => {
                    const tipX = 16 + portee * sens;
                    const barbe = (dx: number, dy: number) => `${(tipX - dy * sens).toFixed(2)},${(racineY + dx * sens).toFixed(2)}`;
                    return { tipX: tipX.toFixed(2), pointe: `${barbe(-4, 4)} ${barbe(0, 0)} ${barbe(4, 4)}` };
                };
                return (
                    <svg width={size} height={size + (arrowLength - 1) * 24} viewBox={`0 0 32 ${vb}`}>
                        {/* Flèche tout droit, hampe centrée */}
                        <line x1="16" y1={bottom} x2="16" y2="8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
                        <polyline points="10,14 16,8 22,14" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                        {/* Branches tournantes, à gauche et à droite */}
                        {[branche(-1), branche(1)].map((b, i) => (
                            <g key={i}>
                                <path d={`M16,${racineY} L${b.tipX},${racineY}`} fill="none" stroke={color} strokeWidth={strokeWidth - 1} strokeLinecap="round" strokeLinejoin="round" />
                                <polyline points={b.pointe} fill="none" stroke={color} strokeWidth={strokeWidth - 1} strokeLinecap="round" strokeLinejoin="round" />
                            </g>
                        ))}
                    </svg>
                );
            }
            case 'PP': { // Triangle de priorité piéton
                // Ce n'est pas un mouvement, donc pas une flèche. Contour rouge
                // constant, fond noir ; il ne passe au jaune que pendant la
                // phase jaune du groupe.
                // Le fond ne signale qu'un état : la phase jaune du groupe.
                // Priorité piéton : ce n'est pas un mouvement, donc pas une flèche.
                // Contour rouge constant et fin, fond noir.
                //
                // Le diagramme représente la période de priorité piéton en alternance
                // d'une seconde allumée et d'une seconde éteinte. Le triangle suit la
                // même cadence : jaune les secondes paires de la phase jaune, noir les
                // autres. Sans quoi le symbole serait fixe là où le diagramme clignote.
                // L'allumage est décidé par l'appelant (isPPLit) : il connaît la période
                // du groupe, que le dessin ignore.
                return (
                    <svg width={size} height={size} viewBox="0 0 32 32">
                        <polygon points="16,12 12,20 20,20" fill={ppAllume ? '#ffff00' : '#000000'} stroke="#e00000" strokeWidth={strokeWidth / 6} strokeLinejoin="round" />
                    </svg>
                );
            }
            case 'Cycle': { // Flèche 1 sens (cyclistes)
                // Un courant cycliste a un SENS : flèche simple, et non la
                // double flèche des traversées piétonnes. Trait fin pour la
                // distinguer d'un courant de véhicules.
                const cycleHeight = size + (arrowLength - 1) * 24;
                const cycleViewBox = 32 + (arrowLength - 1) * 24;
                const cycleTop = 6;
                const cycleBottom = 26 + (arrowLength - 1) * 24;
                return (
                    <svg width={size} height={cycleHeight} viewBox={`0 0 32 ${cycleViewBox}`}>
                        <line x1="16" y1={cycleBottom} x2="16" y2={cycleTop} stroke={color} strokeWidth={thinStrokeWidth} strokeLinecap="round" />
                        <polyline points={`11,${cycleTop + 5} 16,${cycleTop} 21,${cycleTop + 5}`} fill="none" stroke={color} strokeWidth={thinStrokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                );
            }
            case 'Piéton': // Flèche 2 sens (piétons)
                // Calculate extended height based on arrowLength (1 = normal, 2 = double, etc.)
                const extendedHeight = size + (arrowLength - 1) * 24; // Add 24px per unit above 1
                const viewBoxHeight = 32 + (arrowLength - 1) * 24;
                const topY = 6;
                const bottomY = 26 + (arrowLength - 1) * 24;
                const centerY = (topY + bottomY) / 2;
                return (
                    <svg width={size} height={extendedHeight} viewBox={`0 0 32 ${viewBoxHeight}`}>
                        {/* Flèche vers le haut */}
                        <line x1="16" y1={centerY} x2="16" y2={topY} stroke={color} strokeWidth={thinStrokeWidth} strokeLinecap="round" />
                        <polyline points={`11,${topY + 5} 16,${topY} 21,${topY + 5}`} fill="none" stroke={color} strokeWidth={thinStrokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                        {/* Flèche vers le bas */}
                        <line x1="16" y1={centerY} x2="16" y2={bottomY} stroke={color} strokeWidth={thinStrokeWidth} strokeLinecap="round" />
                        <polyline points={`11,${bottomY - 5} 16,${bottomY} 21,${bottomY - 5}`} fill="none" stroke={color} strokeWidth={thinStrokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                );
            default: // Flèche simple par défaut
                return (
                    <svg width={size} height={size} viewBox="0 0 32 32">
                        <line x1="16" y1="28" x2="16" y2="6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
                        <polyline points="8,14 16,6 24,14" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                );
        }
    };

    // Couleur d'un groupe à un instant donné. La logique vit dans
    // utils/groupColorAtTime.js : elle est partagée avec la fenêtre détachée de
    // l'image, qui en portait une copie réduite — donc divergente.
    const getGroupColorAtTime = useCallback(
        (groupId: number, time: number) => computeGroupColorAtTime(groupId, time, {
            groups, simulationResult, cycleLength, actionData, selectedActions, conflictMatrix
        }),
        [groups, simulationResult, cycleLength, actionData, selectedActions, conflictMatrix]
    );

    // Instant affiché, règle commune avec la fenêtre détachée :
    //   1. animation lancée  → le curseur de lecture, et lui seul. Le survol ne
    //      doit pas détourner l'affichage pendant le déroulement.
    //   2. animation à l'arrêt → le point survolé sur le diagramme, à défaut la
    //      position du curseur.
    const displayedTime = isPlaying
        ? (currentTime ?? 0)
        : (hoveredDiagramTime ?? currentTime ?? 0);

    // Les boucles ont leur propre horloge au dixième de seconde : elles ne
    // sautent pas d'une seconde à l'autre avec le diagramme. À l'arrêt, elles
    // montrent l'instant du diagramme (ou celui survolé).
    const detectorTime = useDetectorClock({
        isPlaying: !!isPlaying,
        currentTime: currentTime ?? 0,
        cycleLength: cycleAnimation,
        playbackSpeed
    });
    const instantBoucles = isPlaying ? detectorTime : displayedTime;

    // Durée du cycle lue par la boucle de défilement au moment où elle avance,
    // et non captée à son lancement : cocher ou décocher une action change la
    // simulation SANS relancer la boucle. La relancer remettait son compteur
    // à zéro et le curseur marquait un arrêt à chaque case.
    const cycleEffectifRef = useRef(cycleLength);
    useEffect(() => {
        cycleEffectifRef.current = simulationResult?.simulatedCycleLength || cycleLength;
    }, [simulationResult, cycleLength]);

    // Une seconde de cycle par intervalle, l'intervalle étant divisé par la
    // vitesse choisie. On accélère donc le défilement SANS sauter de seconde : le
    // triangle de priorité piéton clignote à la seconde et l'affichage compte en
    // secondes entières — avancer par bonds rendrait les deux faux.
    useEffect(() => {
        if (!isPlaying) return;
        return demarrerHorloge(1000 / (playbackSpeed || 1), () => {
            setCurrentTime?.(prev => {
                const next = prev + 1;
                return next >= cycleEffectifRef.current ? 0 : next;
            });
        });
    }, [isPlaying, playbackSpeed, setCurrentTime]);

    return (<ZoneVerrouSaisie section="image">
        <div className="intersection-image-container">
            <div className="intersection-header">
                <h3>{t('Image du carrefour')}{intersectionName ? ` — ${intersectionName}` : ''} <MentionVerrou section="image" /></h3>
                <div className="intersection-controls">
                    {imageData && onShowFloatingImage && (
                        <button
                            className="upload-btn floating-btn"
                            data-verrou-autorise
                            onClick={onShowFloatingImage}
                            title={tip(t('Ouvrir dans une fenêtre séparée'))}
                        >
                            {t('Détacher image')}
                        </button>
                    )}
                    <div className="upload-btn-container" ref={imageMenuRef}>
                        <button
                            className="upload-btn"
                            onClick={() => setShowImageMenu(!showImageMenu)}
                        >
                            {imageData ? t('Changer image') : t('Charger image')}
                            <span className="dropdown-arrow">▼</span>
                        </button>
                        {showImageMenu && (
                            <div className="upload-dropdown">
                                <button onClick={() => { setShowImageMenu(false); handleImageUpload(); }}>
                                    {t('Parcourir...')}
                                </button>
                                <button onClick={handleScreenCapture}>
                                    {t('Capture écran...')}
                                </button>
                                <button onClick={handlePasteImage} title={tip(t('Coller une image du presse-papiers (ex. après une capture de zone Windows : Win+Maj+S)'))}>
                                    {t('Coller (presse-papiers)...')}
                                </button>
                                {recentImageDirs.length > 0 && (
                                    <>
                                        <div className="dropdown-separator" />
                                        <div className="dropdown-header">{t('Répertoires récents')}</div>
                                        {recentImageDirs.map((dir, idx) => (
                                            <button
                                                key={idx}
                                                onClick={() => {
                                                    setShowImageMenu(false);
                                                    handleImageUpload();
                                                }}
                                                title={tip(dir.name)}
                                            >
                                                {dir.name}
                                            </button>
                                        ))}
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    style={{ display: 'none' }}
                />
            </div>

            <div className="intersection-content">
                <div
                    ref={containerRef}
                    className={`intersection-image-area ${imageFondClair ? 'fond-clair' : 'fond-sombre'}`}
                    tabIndex={-1}
                    style={{ outline: 'none' }}
                    onClick={handleImageClick}
                    onKeyDown={handleContainerKeyDown}
                    onMouseMove={handleImageMouseMove}
                    onMouseLeave={handleImageMouseLeave}
                >
                {imageData ? (
                    <>
                        <img
                            src={imageData}
                            alt={t('Carrefour')}
                            className="intersection-img"
                            style={{ filter: `brightness(${imageBrightness}%) contrast(${imageContrast}%)` }}
                        />
                        {repereAjout && (
                            <div ref={repereAjoutRef} className="arrow-label ajout-repere" aria-hidden="true">
                                {repereAjout}
                            </div>
                        )}
                        {(showCurrents || showSignals) && arrows.map(arrow => {
                            const groupInfo = getGroupInfo(arrow.groupId);
                            // Un groupe sans vert dans le diagramme n'a pas de mouvement
                            // à montrer : sa flèche disparaît, et son signal avec elle.
                            if (!groupeAvecVert(arrow.groupId)) return null;
                            const rotation = arrow.rotation || 0;
                            const scale = arrow.scale || 1;
                            const arrowLength = arrow.length || 1;
                            const turnLength = arrow.turnLength || 1;
                            const arrowColor = getGroupColorAtTime(arrow.groupId, displayedTime);
                            const isHovered = hoveredArrowGroupId === arrow.groupId || !!hoveredArrowGroupIds?.includes(arrow.groupId);
                            const isPedestrianOrCycle = groupInfo.courant === 'Piéton' || groupInfo.courant === 'Cycle';
                            const signal = getSignalAffiche(arrow.groupId);
                            // Vue Signaux seule : un groupe sans signal n'affiche rien.
                            if (!showCurrents && !signal) return null;
                            const ppAllume = isPPLit(arrow.groupId, displayedTime, { groups, simulationResult, cycleLength });
                            return (
                                <div
                                    key={arrow.id}
                                    className={`arrow-marker ${selectedArrow === arrow.id ? 'selected' : ''} ${isPlaying ? 'animating' : ''} ${isHovered ? 'hovered' : ''} ${isPedestrianOrCycle ? 'side-label' : ''}`}
                                    style={{
                                        left: `${arrow.x}%`,
                                        top: `${arrow.y}%`
                                    }}
                                    onMouseDown={(e) => handleArrowMouseDown(e, arrow.id)}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedArrow(arrow.id);
                                        setSelectedDetecteur(null);
                                        setTimeout(() => containerRef.current?.focus(), 0);
                                    }}
                                    onMouseEnter={() => setHoveredArrowGroupId && setHoveredArrowGroupId(arrow.groupId)}
                                    onMouseLeave={() => setHoveredArrowGroupId && setHoveredArrowGroupId(null)}
                                    onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        if (!showSignals) rotateArrow(arrow.id);
                                    }}
                                    title={tip(showSignals
                                        ? `GF${arrow.groupId} - ${signal || groupInfo.courant || t('Sans courant')}`
                                        : t('GF{id} - {courant} - Double-clic pour tourner', { id: arrow.groupId, courant: signal || groupInfo.courant || t('Sans courant') }))}
                                >
                                    <div
                                        className="arrow-symbol"
                                        style={{
                                            transform: signal ? `scale(${echelleSignal(scale, groupInfo.courant)})` : `rotate(${rotation}deg) scale(${scale})`
                                        }}
                                    >
                                        {signal ? (
                                            <SignalModule code={signal} couleur={arrowColor} temps={displayedTime} enLecture={!!isPlaying} a13bAllume={ppAllume} courant={groupInfo.courant} />
                                        ) : avecPriseSurvol(renderArrowSVG(groupInfo.courant, arrowColor, arrowLength, turnLength, ppAllume), scale)}
                                    </div>
                                    {showCurrents && showGroupNames && !showSignals && groupInfo.name && (
                                        <span className="arrow-label">
                                            {groupInfo.name}
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                        {afficherDetecteurs && detecteurs.map(detecteur => {
                            if (!detecteur.position) return null;
                            const taille = tailleDetecteur(detecteur, pixelsParMetreAffiche);
                            const selectionne = selectedDetecteur === detecteur.id;
                            const dansBoucle = etiquetteDansBoucle(detecteur, taille);
                            const occupe = estOccupee(
                                instantBoucles,
                                intervallesParDetecteur.get(detecteur.id) ?? [],
                                cycleAnimation
                            );
                            return (
                                <div
                                    key={`detecteur-${detecteur.id}`}
                                    className={`detecteur-marker ${selectionne ? 'selected' : ''} ${detecteurModule ? '' : 'hors-module'}`}
                                    style={{ left: `${detecteur.position.x}%`, top: `${detecteur.position.y}%` }}
                                    onMouseDown={(e) => handleDetecteurMouseDown(e, detecteur.id)}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedDetecteur(detecteur.id);
                                        setSelectedArrow(null);
                                    }}
                                    onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        tournerDetecteur(detecteur.id);
                                    }}
                                    title={tip(t('{nom} — {type} - Double-clic pour tourner', { nom: detecteur.nom || t('Détecteur'), type: LIBELLE_CATEGORIE[detecteur.categorie] }))}
                                >
                                    <div
                                        className="detecteur-symbol"
                                        style={{
                                            width: taille.largeur,
                                            height: taille.hauteur,
                                            transform: `translate(-50%, -50%) rotate(${detecteur.orientation || 0}deg)`
                                        }}
                                    >
                                        {renderDetecteurSVG(detecteur, pixelsParMetreAffiche, occupe)}
                                    </div>
                                    {afficherNomsDetecteurs && (
                                        <span
                                            className={`detecteur-label ${dansBoucle ? 'dans-boucle' : ''} ${estBoucle(detecteur.categorie) && !dansBoucle ? 'au-dessus' : ''}`}
                                            style={dansBoucle
                                                ? { top: 0, transform: 'translate(-50%, -50%)' }
                                                : estBoucle(detecteur.categorie)
                                                    ? { top: -(taille.hauteur / 2) - 6 }
                                                    : { top: taille.hauteur / 2 + 4 }}
                                        >
                                            {detecteur.nom}
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                        {showCurrents && showGroupNumbers && (() => {
                            const containerW = containerRef.current?.clientWidth || 700;
                            const containerH = containerRef.current?.clientHeight || 500;
                            const groupMap: Record<number, { x: number; y: number }[]> = {};
                            arrows.forEach(arrow => {
                                // Pas de numéro sans flèche : le groupe n'est pas servi.
                                if (!arrow.groupId || !groupeAvecVert(arrow.groupId)) return;
                                const courant = getGroupInfo(arrow.groupId).courant;
                                let px = arrow.x;
                                let py = arrow.y;
                                if (getSignalAffiche(arrow.groupId)) {
                                    const { dx, dy } = decalageNumeroSignal(arrow.scale || 1, courant);
                                    px += dx / containerW * 100;
                                    py += dy / containerH * 100;
                                // Pour TàD/TàG, décaler vers le corps de la flèche (ignorer le retour)
                                } else if (courant === 'TàD' || courant === 'TàG') {
                                    const scale = arrow.scale || 1;
                                    const svgSize = 96 * scale;
                                    // Corps à x=8 (TàD) ou x=24 (TàG) dans un viewBox 32x32
                                    const dxSvg = courant === 'TàD' ? -8 : 8;
                                    const dySvg = 2; // corps légèrement sous le centre SVG
                                    const dxPx = (dxSvg / 32) * svgSize;
                                    const dyPx = (dySvg / 32) * svgSize;
                                    const rotRad = (arrow.rotation || 0) * Math.PI / 180;
                                    px += (dxPx * Math.cos(rotRad) - dyPx * Math.sin(rotRad)) / containerW * 100;
                                    py += (dxPx * Math.sin(rotRad) + dyPx * Math.cos(rotRad)) / containerH * 100;
                                }
                                if (!groupMap[arrow.groupId]) groupMap[arrow.groupId] = [];
                                groupMap[arrow.groupId].push({ x: px, y: py });
                            });
                            return Object.entries(groupMap).map(([gId, pts]) => {
                                const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
                                const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
                                const isPieton = getGroupInfo(Number(gId)).courant === 'Piéton';
                                return isPieton ? (
                                    <div
                                        key={`gnum-${gId}`}
                                        className="group-number-centroid pieton"
                                        style={{ left: `${cx}%`, top: `${cy}%` }}
                                    >
                                        <svg viewBox="0 0 20 18" width="20" height="18">
                                            <polygon points="10,1 1,17 19,17" fill="rgba(255,255,255,0.7)" stroke="#000" strokeWidth="1"/>
                                            <text x="10" y="15" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#000">{gId}</text>
                                        </svg>
                                    </div>
                                ) : (
                                    <div
                                        key={`gnum-${gId}`}
                                        className="group-number-centroid"
                                        style={{ left: `${cx}%`, top: `${cy}%` }}
                                    >
                                        {gId}
                                    </div>
                                );
                            });
                        })()}
                    </>
                ) : (
                    <div className="no-image-placeholder">
                        <p>{t('Cliquez pour charger une image du carrefour')}</p>
                        <p className="hint">{t('Format: JPEG, PNG')}</p>
                    </div>
                )}
                </div>

                {/* Right side: Arrow editor */}
                <div className="intersection-sidebar">
                    {detecteurModule && selectedDetecteur ? (() => {
                        const detecteur = detecteurs.find(d => d.id === selectedDetecteur);
                        if (!detecteur) return null;
                        const orientation = detecteur.orientation || 0;
                        return (
                            <fieldset className="detecteur-editor">
                                <h4>{t('Modifier le détecteur')}</h4>
                                <div className="editor-row">
                                    <label>{t('Nom:')}</label>
                                    <select
                                        className="detecteur-editor-select"
                                        aria-label={t('Choisir le détecteur')}
                                        value={detecteur.id}
                                        onChange={(e) => setSelectedDetecteur(Number(e.target.value))}
                                    >
                                        {detecteurs.map(d => (
                                            <option key={d.id} value={d.id}>
                                                {d.nom || t('Détecteur {id}', { id: d.id })}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="editor-row">
                                    <label>{t('Type:')}</label>
                                    <select
                                        className="detecteur-editor-select"
                                        aria-label={t('Type du détecteur dans l’éditeur')}
                                        value={detecteur.categorie}
                                        onChange={(e) => {
                                            const categorie = e.target.value as CategorieDetecteur;
                                            onDetecteursChange(detecteurs.map(d =>
                                                d.id === detecteur.id ? changerCategorie(d, categorie) : d
                                            ));
                                        }}
                                    >
                                        {CATEGORIES_DETECTEUR.map(c => (
                                            <option key={c.valeur} value={c.valeur}>{c.libelle}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="editor-row">
                                    <label>{t('Rotation:')}</label>
                                    <div className="rotation-controls">
                                        <button
                                            className="slider-btn minus"
                                            onClick={() => setDetecteurOrientation(detecteur.id, (orientation - 1 + 360) % 360)}
                                            title={tip('-1°')}
                                        >−</button>
                                        <input
                                            type="range"
                                            min="0"
                                            max="359"
                                            value={orientation}
                                            onChange={(e) => setDetecteurOrientation(detecteur.id, e.target.value)}
                                            className="rotation-slider"
                                        />
                                        <button
                                            className="slider-btn plus"
                                            onClick={() => setDetecteurOrientation(detecteur.id, (orientation + 1) % 360)}
                                            title={tip('+1°')}
                                        >+</button>
                                        <input
                                            type="number"
                                            min="0"
                                            max="359"
                                            value={orientation}
                                            onChange={(e) => setDetecteurOrientation(detecteur.id, e.target.value)}
                                            className="rotation-input"
                                        />
                                        <span className="rotation-unit">°</span>
                                    </div>
                                </div>
                                {dimensionSaisissable(detecteur.categorie) && (
                                    <div className="editor-row">
                                        <label>{t('Longueur:')}</label>
                                        <LocalInput
                                            className="detecteur-editor-dimension"
                                            aria-label={t('Longueur du détecteur')}
                                            value={detecteur.dimension ?? ''}
                                            onCommit={(valeur) => onDetecteursChange(detecteurs.map(d =>
                                                d.id === detecteur.id
                                                    ? { ...d, dimension: dimensionDepuisSaisie(valeur, detecteur.categorie) }
                                                    : d
                                            ))}
                                        />
                                        <span className="detecteur-editor-unit">{t('m (largeur 1 m)')}</span>
                                    </div>
                                )}
                                {/* Une boucle de pied de feu est sur la ligne d'arrêt : le retrait n'a pas lieu d'être saisi. */}
                                {retraitSaisissable(detecteur.categorie) && detecteur.categorie !== 'bouclePiedFeu' && (
                                    <div className="editor-row">
                                        <label>{t('Retrait de la boucle:')}</label>
                                        <LocalInput
                                            className="detecteur-editor-dimension"
                                            aria-label={t('Retrait de la boucle')}
                                            value={detecteur.retrait ?? ''}
                                            placeholder={t('mesuré sur l’image')}
                                            title={tip(t('Distance entre la boucle et la ligne d’arrêt, en mètres. Laissé vide, le retrait est mesuré sur l’image.'))}
                                            onCommit={(valeur) => onDetecteursChange(detecteurs.map(d =>
                                                d.id === detecteur.id
                                                    ? { ...d, retrait: retraitDepuisSaisie(valeur, detecteur.categorie) }
                                                    : d
                                            ))}
                                        />
                                        <span className="detecteur-editor-unit">m</span>
                                    </div>
                                )}
                                <p className="detecteur-editor-note">
                                    {dimensionSaisissable(detecteur.categorie)
                                        ? detecteur.categorie === 'bouclePiedFeu'
                                            ? t('La largeur d’une boucle est fixe : 1 m.')
                                            : t('La largeur d’une boucle est fixe : 1 m. Le retrait se compte depuis la ligne d’arrêt.')
                                        : detecteur.categorie === 'radar'
                                            ? t('Radar — symbole de taille fixe.')
                                            : t('Bouton poussoir — symbole de taille fixe.')}
                                </p>
                                <button className="delete-arrow-btn" onClick={() => retirerDetecteurDeImage(detecteur.id)}>
                                    {t("Retirer de l'image")}
                                </button>
                            </fieldset>
                        );
                    })() : selectedArrow ? (
                        <fieldset className="arrow-editor" disabled={showSignals}>
                            <h4>{t('Modifier la flèche')}</h4>
                            {/* Ces réglages décrivent la flèche : la vue Signal ne les montre pas. */}
                            {showSignals && <p className="arrow-editor-note">{t('Réglages inactifs tant que la case Signaux est cochée.')}</p>}
                            {/* Apply to all same type option */}
                            <label className="checkbox-option apply-all-option">
                                <input
                                    type="checkbox"
                                    checked={applyToAllSameType}
                                    onChange={(e) => setApplyToAllSameType(e.target.checked)}
                                />
                                <span>{t('Appliquer à toutes ({courant})', { courant: (() => {
                                    const selectedArrowData = arrows.find(a => a.id === selectedArrow);
                                    const courant = selectedArrowData ? getGroupInfo(selectedArrowData.groupId).courant : '';
                                    return courant || '?';
                                })() })}</span>
                            </label>
                            <div className="editor-row">
                                <label>{t('Groupe:')}</label>
                                <select
                                    value={arrows.find(a => a.id === selectedArrow)?.groupId || ''}
                                    onChange={(e) => changeArrowGroup(selectedArrow, parseInt(e.target.value, 10))}
                                >
                                    {groups.map(g => (
                                        <option key={g.id} value={g.id}>
                                            GF{g.id} - {g.name} {g.courant ? `(${g.courant})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="editor-row">
                                <label>{t('Rotation:')}</label>
                                <div className="rotation-controls">
                                    <button
                                        className="slider-btn minus"
                                        onClick={() => {
                                            const current = arrows.find(a => a.id === selectedArrow)?.rotation || 0;
                                            setArrowRotation(selectedArrow, (current - 1 + 360) % 360);
                                        }}
                                        title={tip('-1°')}
                                    >−</button>
                                    <input
                                        type="range"
                                        min="0"
                                        max="359"
                                        value={arrows.find(a => a.id === selectedArrow)?.rotation || 0}
                                        onChange={(e) => setArrowRotation(selectedArrow, e.target.value)}
                                        className="rotation-slider"
                                    />
                                    <button
                                        className="slider-btn plus"
                                        onClick={() => {
                                            const current = arrows.find(a => a.id === selectedArrow)?.rotation || 0;
                                            setArrowRotation(selectedArrow, (current + 1) % 360);
                                        }}
                                        title={tip('+1°')}
                                    >+</button>
                                    <input
                                        type="number"
                                        min="0"
                                        max="359"
                                        value={arrows.find(a => a.id === selectedArrow)?.rotation || 0}
                                        onChange={(e) => setArrowRotation(selectedArrow, e.target.value)}
                                        className="rotation-input"
                                    />
                                    <span className="rotation-unit">°</span>
                                </div>
                            </div>
                            <div className="editor-row">
                                <label>{t('Zoom:')}</label>
                                <div className="scale-controls">
                                    <button
                                        className="slider-btn minus"
                                        onClick={() => {
                                            const current = arrows.find(a => a.id === selectedArrow)?.scale || 1;
                                            setArrowScale(selectedArrow, Math.max(0.5, current - 0.1).toFixed(1));
                                        }}
                                        title={tip('-0.1')}
                                    >−</button>
                                    <input
                                        type="range"
                                        min="0.5"
                                        max="3"
                                        step="0.1"
                                        value={arrows.find(a => a.id === selectedArrow)?.scale || 1}
                                        onChange={(e) => setArrowScale(selectedArrow, e.target.value)}
                                        className="scale-slider"
                                    />
                                    <button
                                        className="slider-btn plus"
                                        onClick={() => {
                                            const current = arrows.find(a => a.id === selectedArrow)?.scale || 1;
                                            setArrowScale(selectedArrow, Math.min(3, current + 0.1).toFixed(1));
                                        }}
                                        title={tip('+0.1')}
                                    >+</button>
                                    <input
                                        type="number"
                                        min="0.5"
                                        max="3"
                                        step="0.1"
                                        value={arrows.find(a => a.id === selectedArrow)?.scale || 1}
                                        onChange={(e) => setArrowScale(selectedArrow, e.target.value)}
                                        className="scale-input"
                                    />
                                    <span className="scale-unit">x</span>
                                </div>
                            </div>
                            {/* Length option - only for Piéton/Cycle arrows */}
                            {(() => {
                                const selectedArrowData = arrows.find(a => a.id === selectedArrow);
                                const selectedGroupInfo = selectedArrowData ? getGroupInfo(selectedArrowData.groupId) : null;
                                // La hampe des mouvements composés se règle aussi en longueur.
                                const AVEC_LONGUEUR = ['Piéton', 'Cycle', 'TD_TàD', 'TD_TàG', 'TDTàD', 'TDTàG', 'TD-TàD', 'TD-TàG', 'TD_G_D'];
                                const isPedOrCycle = selectedGroupInfo && AVEC_LONGUEUR.includes(selectedGroupInfo.courant);
                                return isPedOrCycle ? (
                                    <div className="editor-row">
                                        <label>{t('Longueur:')}</label>
                                        <div className="length-controls">
                                            <input
                                                type="range"
                                                min="1"
                                                max="4"
                                                step="0.5"
                                                value={selectedArrowData?.length || 1}
                                                onChange={(e) => setArrowLength(selectedArrow, e.target.value)}
                                                className="length-slider"
                                            />
                                            <input
                                                type="number"
                                                min="1"
                                                max="4"
                                                step="0.5"
                                                value={selectedArrowData?.length || 1}
                                                onChange={(e) => setArrowLength(selectedArrow, e.target.value)}
                                                className="length-input"
                                            />
                                            <span className="length-unit">x</span>
                                        </div>
                                    </div>
                                ) : null;
                            })()}
                            {/* Turn length option - only for TàD/TàG arrows */}
                            {(() => {
                                const selectedArrowData = arrows.find(a => a.id === selectedArrow);
                                const selectedGroupInfo = selectedArrowData ? getGroupInfo(selectedArrowData.groupId) : null;
                                // « Retour » : portée de la branche tournante, pour les
                                // mouvements tournants comme pour les composés.
                                const AVEC_RETOUR = ['TàD', 'TàG', 'TD_TàD', 'TD_TàG', 'TDTàD', 'TDTàG', 'TD-TàD', 'TD-TàG', 'TD_G_D'];
                                const isTurnArrow = selectedGroupInfo && AVEC_RETOUR.includes(selectedGroupInfo.courant);
                                return isTurnArrow ? (
                                    <div className="editor-row">
                                        <label>{t('Retour:')}</label>
                                        <div className="turn-length-controls">
                                            <input
                                                type="range"
                                                min="0"
                                                max="1"
                                                step="0.1"
                                                value={selectedArrowData?.turnLength || 1}
                                                onChange={(e) => setArrowTurnLength(selectedArrow, e.target.value)}
                                                className="turn-length-slider"
                                            />
                                            <input
                                                type="number"
                                                min="0"
                                                max="1"
                                                step="0.1"
                                                value={selectedArrowData?.turnLength || 1}
                                                onChange={(e) => setArrowTurnLength(selectedArrow, e.target.value)}
                                                className="turn-length-input"
                                            />
                                            <span className="turn-length-unit">x</span>
                                        </div>
                                    </div>
                                ) : null;
                            })()}
                            <button className="delete-arrow-btn" onClick={() => deleteArrow(selectedArrow)}>
                                {t('Supprimer')}
                            </button>
                        </fieldset>
                    ) : showArrows ? (
                        <div className="no-selection-hint">
                            <p>{t("Cliquez sur l'image pour ajouter une flèche")}</p>
                            <p>{t('Sélectionnez une flèche pour la modifier')}</p>
                        </div>
                    ) : null}

                    {/* Paramètres de l'image, en deux familles : flèches et détecteurs. */}
                    <div className="display-options">
                        <div className="display-column">
                            <label className="checkbox-option">
                                <input
                                    type="checkbox"
                                    checked={showCurrents}
                                    onChange={(e) => setShowCurrents(e.target.checked)}
                                />
                                <span>{t('Flèche')}</span>
                            </label>
                            <label className={`checkbox-option sous-option ${showCurrents ? '' : 'inactive'}`}>
                                <input
                                    type="checkbox"
                                    checked={showGroupNumbers}
                                    disabled={!showCurrents}
                                    onChange={(e) => setShowGroupNumbers(e.target.checked)}
                                />
                                <span>{t('Numéro GF')}</span>
                            </label>
                            {/* Vue Signal : pas de noms ; la case retrouve sa valeur une fois décochée. */}
                            <label className={`checkbox-option sous-option ${!showCurrents || showSignals ? 'inactive' : ''}`}>
                                <input
                                    type="checkbox"
                                    checked={showGroupNames && !showSignals}
                                    disabled={!showCurrents || showSignals}
                                    onChange={(e) => setShowGroupNames(e.target.checked)}
                                />
                                <span>{t('Nom GF')}</span>
                            </label>
                            <label className={`checkbox-option ${peutAjouterFleche ? '' : 'inactive'}`}>
                                <input
                                    type="checkbox"
                                    checked={showArrows}
                                    disabled={!peutAjouterFleche}
                                    onChange={(e) => setShowArrows(e.target.checked)}
                                />
                                <span>{t('Ajouter une flèche')}</span>
                            </label>
                            <label
                                className={`checkbox-option ${!signalDisponible ? 'inactive' : ''}`}
                                title={tip(signalDisponible
                                    ? t('Affiche les signaux du formulaire à la place des flèches ; la case Flèche se décoche.')
                                    : t('Aucun signal renseigné : choisissez-en au moins un dans la colonne Signal du formulaire.'))}
                            >
                                <input
                                    type="checkbox"
                                    checked={showSignals}
                                    disabled={!signalDisponible}
                                    onChange={(e) => setShowSignals(e.target.checked)}
                                />
                                <span>{t('Signaux')}</span>
                            </label>
                        </div>
                        {detecteurModule && (
                            <div className="display-column">
                                <label className="checkbox-option">
                                    <input
                                        type="checkbox"
                                        checked={showDetecteurs}
                                        onChange={(e) => setShowDetecteurs(e.target.checked)}
                                    />
                                    <span>{t('Détecteur')}</span>
                                </label>
                                <label className={`checkbox-option sous-option ${showDetecteurs ? '' : 'inactive'}`}>
                                    <input
                                        type="checkbox"
                                        checked={showDetecteurNames}
                                        disabled={!showDetecteurs}
                                        onChange={(e) => setShowDetecteurNames(e.target.checked)}
                                    />
                                    <span>{t('Afficher nom')}</span>
                                </label>
                                <label className={`checkbox-option sous-option ${peutAjouterDetecteur ? '' : 'inactive'}`}>
                                    <input
                                        type="checkbox"
                                        checked={ajoutDetecteursActif}
                                        disabled={!peutAjouterDetecteur}
                                        onChange={(e) => activerAjoutDetecteurs(e.target.checked)}
                                    />
                                    <span>{t('Ajouter')}</span>
                                </label>
                                {onPixelsParMetreChange && (
                                    <div className="display-scale">
                                        <label title={tip(t("Nombre de pixels de l'image pour un mètre. Sur la base d'une estimation de l'échelle du plan."))}>
                                            {t('Échelle 1 m =')}
                                        </label>
                                        <LocalInput
                                            className="input-echelle"
                                            aria-label={t('Pixels par mètre')}
                                            value={pixelsParMetre}
                                            onCommit={(valeur) => onPixelsParMetreChange(normaliserPixelsParMetre(valeur))}
                                        />
                                        <span>px</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {imageData && setImageBrightness && (
                        <div className="image-filters">
                            <div className="filter-row">
                                <label>{t('Luminosité:')}</label>
                                <input
                                    type="range"
                                    min="20"
                                    max="200"
                                    value={imageBrightness}
                                    onChange={(e) => setImageBrightness(Number(e.target.value))}
                                    className="filter-slider"
                                />
                                <span className="filter-value">{imageBrightness}%</span>
                            </div>
                            <div className="filter-row">
                                <label>{t('Contraste:')}</label>
                                <input
                                    type="range"
                                    min="20"
                                    max="200"
                                    value={imageContrast}
                                    onChange={(e) => setImageContrast?.(Number(e.target.value))}
                                    className="filter-slider"
                                />
                                <span className="filter-value">{imageContrast}%</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {imageData && (
                <p className="hint">{t('Glissez pour déplacer. Double-clic pour tourner de 45°.')}</p>
            )}
        </div>
    </ZoneVerrouSaisie>);
};

export default IntersectionImage;
