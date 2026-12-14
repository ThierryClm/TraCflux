import { useState, useEffect } from 'react';
import usePopupWindow from './usePopupWindow';
import { t } from '../i18n';

/** Gère l'état et la fenêtre popup du formulaire flottant. */
const useFloatingForm = (groupCount: number, activePFName = '') => {
    const [showFloatingForm, setShowFloatingForm] = useState(() => {
        return localStorage.getItem('floating_form_visible') === 'true';
    });

    useEffect(() => {
        localStorage.setItem('floating_form_visible', showFloatingForm.toString());
    }, [showFloatingForm]);

    const pf = activePFName.trim();
    const popupTitle = pf ? t('Formulaire — {pf}', { pf }) : t('Formulaire');

    const formPopup = usePopupWindow({
        geometryKey: 'form',
        sectionVerrou: 'configuration',
        isOpen: showFloatingForm,
        onClose: () => setShowFloatingForm(false),
        title: popupTitle,
        width: 510,
        height: Math.min(520, 110 + groupCount * 32)
    });

    return { showFloatingForm, setShowFloatingForm, formPopup };
};

export default useFloatingForm;
