import { useState, useEffect } from 'react';
import usePopupWindow from './usePopupWindow';
import { t } from '../i18n';

/** Gère l'état et la fenêtre popup de la matrice flottante. */
const useFloatingMatrix = (groupCount: number, activePFName = '', verrouillee = false) => {
    const [showFloatingMatrix, setShowFloatingMatrix] = useState(() => {
        return localStorage.getItem('floating_matrix_visible') === 'true';
    });

    useEffect(() => {
        localStorage.setItem('floating_matrix_visible', showFloatingMatrix.toString());
    }, [showFloatingMatrix]);

    const pf = activePFName.trim();
    const popupTitle = pf ? t('Matrice intervert — {pf}', { pf }) : t('Matrice intervert');

    const matrixPopup = usePopupWindow({
        geometryKey: 'matrix',
        sectionVerrou: 'matrice',
        verrouille: verrouillee,
        isOpen: showFloatingMatrix,
        onClose: () => setShowFloatingMatrix(false),
        title: popupTitle,
        width: Math.min(620, -10 + groupCount * 42),
        height: Math.min(520, -10 + groupCount * 42)
    });

    return { showFloatingMatrix, setShowFloatingMatrix, matrixPopup };
};

export default useFloatingMatrix;
