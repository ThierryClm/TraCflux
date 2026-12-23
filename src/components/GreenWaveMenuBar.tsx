import React, { useState, useRef, useEffect } from 'react';
import './MenuBar.css';
import LanguageSwitch from './LanguageSwitch';
import { t } from '../i18n';

/**
 * Barre de menu de la fenêtre Onde verte.
 *
 * Reprend visuellement la barre de menu principale (Diagramme de feux)
 * pour homogénéiser l'ergonomie entre les deux fenêtres. Trois menus :
 * Fichier, Mise en page, À propos. Les contrôles continus (zoom X/Y,
 * cycles, lignes directrices) sont exposés en sous-menu.
 */
/** Entrée de menu : action, case à cocher, curseur, sous-menu, en-tête ou séparateur. */
interface MenuEntry {
    label?: string;
    action?: string;
    type?: 'separator' | 'header' | 'slider' | 'submenu';
    disabled?: boolean;
    title?: string;
    submenuId?: string;
    submenu?: MenuEntry[];
    toggle?: boolean;
    checked?: boolean;
    onSelect?: () => void;
    keepSubmenuOpen?: boolean;
    min?: number;
    max?: number;
    step?: number;
    value?: number;
    unit?: string;
    onChange?: (value: number) => void;
}

interface Menu {
    label: string;
    disabled?: boolean;
    items: MenuEntry[];
}

interface GreenWaveMenuBarProps {
    onAction?: (action: string) => void;
    pixelsPerSecond: number;
    onPixelsPerSecondChange?: (value: number) => void;
    pixelsPerMeter: number;
    onPixelsPerMeterChange?: (value: number) => void;
    displayCycles: number;
    onDisplayCyclesChange?: (value: number) => void;
    showSpeedLines: boolean;
    onShowSpeedLinesChange?: (value: boolean) => void;
    hasActiveProject?: boolean;
    isExampleProject?: boolean;
}

const GreenWaveMenuBar = ({
    onAction,
    pixelsPerSecond, onPixelsPerSecondChange,
    pixelsPerMeter, onPixelsPerMeterChange,
    displayCycles, onDisplayCyclesChange,
    showSpeedLines, onShowSpeedLinesChange,
    hasActiveProject = true,
    isExampleProject = false
}: GreenWaveMenuBarProps) => {
    const [openMenu, setOpenMenu] = useState<string | null>(null);
    const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setOpenMenu(null);
                setOpenSubmenu(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleMenuClick = (key: string) => {
        setOpenMenu(openMenu === key ? null : key);
        setOpenSubmenu(null);
    };

    const handleItemClick = (action: string | undefined, keepSubmenuOpen = false) => {
        if (!keepSubmenuOpen) {
            setOpenMenu(null);
            setOpenSubmenu(null);
        }
        if (action && onAction) onAction(action);
    };

    const handleSubmenuHover = (submenuId: string | undefined) => {
        // Une entrée de sous-menu porte toujours son identifiant.
        setOpenSubmenu(submenuId as string);
    };

    const menus: Record<string, Menu> = {
        fichier: {
            label: t('Fichier'),
            items: [
                { label: t('Nouveau...'), action: 'new' },
                { label: t('Ouvrir...'), action: 'open' },
                { label: t('Restaurer un projet récent...'), action: 'restoreRecent' },
                {
                    label: t('Enregistrer...'),
                    action: 'saveFile',
                    disabled: !hasActiveProject || isExampleProject,
                    title: isExampleProject ? t('Onde verte exemple : non enregistrable') : (!hasActiveProject ? t('Aucune onde verte ouverte') : t('Sauvegarder l\'onde verte dans un fichier (le cache navigateur est mis à jour automatiquement à chaque modification).'))
                },
                { label: t('Imprimer...'), action: 'print', disabled: !hasActiveProject, title: !hasActiveProject ? t('Aucune onde verte ouverte') : t('Imprimer le diagramme de l\'onde verte sur fond blanc') },
                { label: t('Exporter PDF...'), action: 'exportPdf', disabled: !hasActiveProject, title: !hasActiveProject ? t('Aucune onde verte ouverte') : t('Enregistrer le diagramme de l\'onde verte en PDF (choisir « Enregistrer au format PDF » dans la boîte d\'impression)') },
                { type: 'separator' },
                { label: t('Fermer'), action: 'close' }
            ]
        },
        miseEnPage: {
            label: t('Mise en page'),
            disabled: !hasActiveProject,
            items: [
                {
                    label: t('Zoom X (temps)'),
                    type: 'submenu',
                    submenuId: 'zoomX',
                    submenu: [{
                        type: 'slider',
                        label: t('Zoom X'),
                        min: 4, max: 20, step: 1,
                        value: pixelsPerSecond,
                        unit: ' px/s',
                        onChange: (v: number) => onPixelsPerSecondChange?.(v)
                    }]
                },
                {
                    label: t('Zoom Y (distance)'),
                    type: 'submenu',
                    submenuId: 'zoomY',
                    submenu: [{
                        type: 'slider',
                        label: t('Zoom Y'),
                        min: 0.2, max: 3, step: 0.1,
                        value: pixelsPerMeter,
                        unit: ' px/m',
                        onChange: (v: number) => onPixelsPerMeterChange?.(v)
                    }]
                },
                {
                    label: t('Cycles affichés'),
                    type: 'submenu',
                    submenuId: 'cycles',
                    submenu: [
                        { label: t('2 cycles'), toggle: true, checked: displayCycles === 2, onSelect: () => onDisplayCyclesChange?.(2), keepSubmenuOpen: true },
                        { label: t('3 cycles'), toggle: true, checked: displayCycles === 3, onSelect: () => onDisplayCyclesChange?.(3), keepSubmenuOpen: true }
                    ]
                },
                {
                    label: t('Lignes directrices'),
                    toggle: true,
                    checked: showSpeedLines,
                    onSelect: () => onShowSpeedLinesChange?.(!showSpeedLines),
                    keepSubmenuOpen: true
                },
                { type: 'separator' },
                { label: t('Synchroniser depuis projets'), action: 'sync' }
            ]
        },
        apropos: {
            label: t('À propos'),
            items: [
                { label: t('À propos'), action: 'about' },
                { label: t('Aide en ligne'), action: 'help' },
                { label: t('Questions fréquentes (FAQ)'), action: 'faq' }
            ]
        }
    };

    const renderSubmenuItem = (subItem: MenuEntry, subIdx: number) => {
        if (subItem.type === 'separator') {
            return <div key={subIdx} className="menu-separator" />;
        }
        if (subItem.type === 'header') {
            return <div key={subIdx} className="menu-header">{subItem.label}</div>;
        }
        if (subItem.type === 'slider') {
            return (
                <div key={subIdx} className="menu-slider-item" onClick={(e) => e.stopPropagation()}>
                    <span className="menu-slider-label">{subItem.label}</span>
                    <input
                        type="range"
                        min={subItem.min}
                        max={subItem.max}
                        step={subItem.step ?? 1}
                        value={subItem.value}
                        onChange={(e) => subItem.onChange?.(parseFloat(e.target.value))}
                        className="menu-slider-input"
                    />
                    <span className="menu-slider-value">
                        {typeof subItem.value === 'number' ? subItem.value.toFixed((subItem.step ?? 1) < 1 ? 1 : 0) : subItem.value}{subItem.unit}
                    </span>
                </div>
            );
        }
        if (subItem.toggle) {
            return (
                <button
                    key={subIdx}
                    className={`menu-item ${subItem.checked ? 'checked' : ''}`}
                    onClick={() => {
                        subItem.onSelect?.();
                        if (!subItem.keepSubmenuOpen) {
                            setOpenMenu(null);
                            setOpenSubmenu(null);
                        }
                    }}
                >
                    <span className="checkmark">{subItem.checked ? '✓' : '  '}</span>
                    {subItem.label}
                </button>
            );
        }
        return (
            <button
                key={subIdx}
                className={`menu-item ${subItem.disabled ? 'disabled' : ''}`}
                onClick={() => !subItem.disabled && handleItemClick(subItem.action, subItem.keepSubmenuOpen)}
                disabled={subItem.disabled}
            >
                {subItem.label}
            </button>
        );
    };

    const renderMenuItem = (item: MenuEntry, idx: number) => {
        if (item.type === 'separator') {
            return <div key={idx} className="menu-separator" />;
        }
        if (item.type === 'submenu') {
            return (
                <div
                    key={idx}
                    className="menu-item-with-submenu"
                    onMouseEnter={() => handleSubmenuHover(item.submenuId)}
                    onMouseLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                            setOpenSubmenu(null);
                        }
                    }}
                >
                    <button className="menu-item has-submenu">
                        {item.label}
                        <span className="submenu-arrow">▶</span>
                    </button>
                    {openSubmenu === item.submenuId && (
                        <div className="submenu-dropdown">
                            {item.submenu!.map((s, i) => renderSubmenuItem(s, i))}
                        </div>
                    )}
                </div>
            );
        }
        if (item.toggle) {
            return (
                <button
                    key={idx}
                    className={`menu-item ${item.checked ? 'checked' : ''}`}
                    onClick={() => {
                        item.onSelect?.();
                        if (!item.keepSubmenuOpen) {
                            setOpenMenu(null);
                            setOpenSubmenu(null);
                        }
                    }}
                    onMouseEnter={() => setOpenSubmenu(null)}
                >
                    <span className="checkmark">{item.checked ? '✓' : '  '}</span>
                    {item.label}
                </button>
            );
        }
        return (
            <button
                key={idx}
                className={`menu-item ${item.disabled ? 'disabled' : ''}`}
                onClick={() => !item.disabled && handleItemClick(item.action)}
                onMouseEnter={() => setOpenSubmenu(null)}
                disabled={item.disabled}
            >
                {item.label}
            </button>
        );
    };

    return (
        <div className="menu-bar" ref={menuRef}>
            <button
                type="button"
                className="menu-bar-logo-btn"
                onClick={() => handleItemClick('about')}
                title={t('À propos de TraCflux')}
                aria-label={t('À propos')}
            >
                <img src="./logo.svg" className="menu-bar-logo" alt="TraCflux" />
            </button>
            {Object.entries(menus).map(([key, menu]) => (
                <div key={key} className="menu-container">
                    <button
                        className={`menu-button ${openMenu === key ? 'active' : ''}`}
                        onClick={() => !menu.disabled && handleMenuClick(key)}
                        onMouseEnter={() => openMenu && !menu.disabled && setOpenMenu(key)}
                        disabled={menu.disabled}
                        title={menu.disabled && !hasActiveProject ? t('Aucune onde verte ouverte') : ''}
                    >
                        {menu.label}
                    </button>
                    {openMenu === key && !menu.disabled && (
                        <div className="menu-dropdown">
                            {menu.items.map((item, idx) => renderMenuItem(item, idx))}
                        </div>
                    )}
                </div>
            ))}
            <LanguageSwitch />
        </div>
    );
};

export default GreenWaveMenuBar;
