import { useState, useEffect, useRef, useCallback } from 'react';
import usePopupWindow from './usePopupWindow';
import { fitDetachedImageBox, cropFromBoxToImage, DEFAULT_CROP, DEFAULT_ZOOM } from '../utils/floatingImageBox';
import { mesurerFondClair } from '../utils/fondImage';
import { t } from '../i18n';

// Barre d'outils zoom/rognage en tête de la fenêtre détachée : 6px de marge
// haut et bas, le contenu (~22px), et 1px de filet inférieur.
const HEADER_HEIGHT = 36;
// Battement en bas et à droite. La boîte est mise à l'échelle par une
// transformation : à 120 % sa taille de mise en page tombe volontiers sur une
// fraction de pixel, et une demi-décimale suffit à déclencher un ascenseur —
// qui vole alors 17px à l'autre axe et en déclenche un second.
const SAFETY_PX = 6;
// Estimation du chrome du navigateur (barre de titre + barre d'adresse),
// corrigée après ouverture via contentSize. La marge latérale couvre le cas où
// le navigateur refuserait le redimensionnement.
const CHROME_GUESS_H = 80;
const CHROME_GUESS_W = 16;

export interface FloatingCrop {
    top: number;
    bottom: number;
    left: number;
    right: number;
}

export interface ImageDimensions {
    width: number;
    height: number;
}

interface ContentSize {
    width: number;
    height: number;
}

interface StableImage extends ImageDimensions {
    source: string | null;
}

/**
 * Gère l'état de l'image du carrefour flottante :
 * visibilité, recadrage, zoom, dimensions naturelles et popup détachée.
 *
 * @param {string|null} intersectionImage - Data URL de l'image courante
 * @param {string} [intersectionName] - Nom du carrefour, repris dans le titre du popup
 * @param {string} [activePFName] - Nom du PF actif, repris dans le titre du popup
 * @param {Array} [_arrows] - Conservé pour compatibilité ; les flèches ne
 *        doivent plus agrandir le cadre strict de l'image détachée.
 */
const useFloatingImage = (
    intersectionImage: string | null | undefined,
    intersectionName = '',
    activePFName = '',
    _arrows: readonly unknown[] = []
) => {
    const [showFloatingImage, setShowFloatingImage] = useState(() => {
        const saved = localStorage.getItem('floating_image_visible');
        return saved === 'true';
    });

    // Recadrage et zoom appartiennent au projet (ils sont sérialisés dans le
    // .json et restaurés à l'ouverture), pas aux préférences du navigateur.
    // Les lire dans localStorage faisait hériter un nouveau projet du cadrage
    // du précédent : les curseurs n'étaient jamais à zéro au premier
    // détachement. Le rognage redevient une action volontaire, par projet.
    const [floatingCrop, setFloatingCrop] = useState<FloatingCrop>({ ...DEFAULT_CROP });

    const [showCropControls, setShowCropControls] = useState(false);

    const [floatingZoom, setFloatingZoom] = useState(DEFAULT_ZOOM);

    const [imageNaturalDims, setImageNaturalDims] = useState<ImageDimensions>({ width: 1, height: 1 });
    const [imageFondClair, setImageFondClair] = useState(true);

    // Rognage hérité d'un projet antérieur au retrait automatique des bandes :
    // il est encore compté depuis le bord de la boîte. La conversion réclame
    // les dimensions natives de l'image, qui arrivent en asynchrone — elle est
    // donc différée jusqu'à leur décodage.
    const [legacyCropPending, setLegacyCropPending] = useState(false);

    useEffect(() => {
        if (!legacyCropPending) return;
        if (imageNaturalDims.width <= 1 && imageNaturalDims.height <= 1) return;
        setFloatingCrop(prev => cropFromBoxToImage(prev, imageNaturalDims));
        setLegacyCropPending(false);
    }, [legacyCropPending, imageNaturalDims]);

    // Compute natural dimensions of intersection image (for print scaling)
    // Le même décodage sert à juger la clarté du fond : elle décide de la
    // couleur du halo de survol des flèches, qui doit contraster avec le plan.
    useEffect(() => {
        if (intersectionImage) {
            const img = new Image();
            img.onload = () => {
                setImageNaturalDims({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
                setImageFondClair(mesurerFondClair(img));
            };
            img.src = intersectionImage;
        }
    }, [intersectionImage]);

    // Persist to localStorage
    useEffect(() => {
        localStorage.setItem('floating_image_visible', showFloatingImage.toString());
    }, [showFloatingImage]);

    // Titre dynamique : « <Carrefour> — <PF> » selon ce qui est disponible.
    const trimmedName = (intersectionName || '').trim();
    const trimmedPF = (activePFName || '').trim();
    const popupTitle = trimmedName && trimmedPF
        ? `${trimmedName} — ${trimmedPF}`
        : (trimmedName || t('Carrefour'));

    // La fenêtre se cale sur le cadre utile (l'image inscrite dans la boîte de
    // référence), bandes vides exclues : sinon elle s'ouvrait au gabarit
    // 750×530 quel que soit le format de la photo, très au-delà de l'image.
    // Dimensions natives pas encore connues : l'image se décode en asynchrone
    // et n'est mesurée qu'après. Dimensionner la fenêtre sur le repli « boîte
    // pleine » l'ouvrirait très au-delà de l'image dès que celle-ci n'est pas au
    // format de référence — un plan en portrait s'y retrouvait deux fois et
    // demie trop large. On ne dimensionne donc pas tant qu'on ne sait pas.
    const dimsKnown = imageNaturalDims.width > 1 || imageNaturalDims.height > 1;
    const { w: cadreW, h: cadreH } = fitDetachedImageBox(imageNaturalDims);
    const contentWidth = Math.ceil(Math.max(1, cadreW - floatingCrop.left - floatingCrop.right) * floatingZoom) + SAFETY_PX;
    const contentHeight = Math.ceil(Math.max(1, cadreH - floatingCrop.top - floatingCrop.bottom) * floatingZoom) + HEADER_HEIGHT + SAFETY_PX;

    // Les dimensions naturelles arrivent après l'ouverture de la popup. Même
    // si le panneau de rognage a déjà été déployé entre-temps, cette première
    // mesure réelle doit remplacer le gabarit carré provisoire. Ensuite, tant
    // que l'utilisateur tire un curseur, on conserve la dernière taille stable
    // pour ne pas déplacer la fenêtre sous son pointeur ; elle se recale à la
    // fermeture du panneau.
    const stableContentSizeRef = useRef<ContentSize | null>(null);
    const stableImageRef = useRef<StableImage>({ source: null, width: 0, height: 0 });
    const imageDimensionsChanged = stableImageRef.current.source !== intersectionImage
        || stableImageRef.current.width !== imageNaturalDims.width
        || stableImageRef.current.height !== imageNaturalDims.height;

    if (dimsKnown && (imageDimensionsChanged || !showCropControls || !stableContentSizeRef.current)) {
        stableContentSizeRef.current = { width: contentWidth, height: contentHeight };
        stableImageRef.current = {
            source: intersectionImage ?? null,
            width: imageNaturalDims.width,
            height: imageNaturalDims.height
        };
    }

    // Popup window for floating image
    const floatingImagePopup = usePopupWindow({
        geometryKey: 'image',
        sectionVerrou: 'image',
        isOpen: showFloatingImage && !!intersectionImage,
        onClose: () => setShowFloatingImage(false),
        title: popupTitle,
        width: contentWidth + CHROME_GUESS_W,
        height: contentHeight + CHROME_GUESS_H,
        // Le titre système reprend déjà le carrefour et le plan de feux. Le
        // bandeau interne commun aux autres fenêtres ne faisait ici que les
        // répéter et ajoutait une marge vide au-dessus de l'image.
        showTitleBanner: false,
        // Le gabarit passé à window.open est une estimation : la hauteur réelle
        // du chrome du navigateur varie. On la corrige à l'ouverture pour que
        // la zone utile tienne pile — c'est ce qui faisait apparaître des
        // ascenseurs sur une fenêtre pourtant plus grande que l'image.
        //
        // Recadrage en cours : on suspend l'ajustement. Les curseurs sont DANS
        // la fenêtre ; la voir se redimensionner sous le pointeur pendant qu'on
        // tire un curseur casserait le geste. Elle se recale à la fermeture du
        // panneau de rognage.
        contentSize: dimsKnown ? stableContentSizeRef.current : null
    });

    const openFloatingImage = useCallback(() => {
        setShowFloatingImage(true);
        floatingImagePopup.retryOpen();
    }, [floatingImagePopup.retryOpen]);

    return {
        showFloatingImage, setShowFloatingImage, openFloatingImage,
        floatingCrop, setFloatingCrop,
        markLegacyCrop: setLegacyCropPending,
        showCropControls, setShowCropControls,
        floatingZoom, setFloatingZoom,
        imageNaturalDims,
        imageFondClair,
        floatingImagePopup
    };
};

export default useFloatingImage;
