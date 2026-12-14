import type { BandwidthData } from '../../utils/greenWaveBandwidth';
import { t } from '../../i18n';

interface GreenWaveLegendProps {
    speedUp: number;
    speedDown: number;
    bandwidthData: BandwidthData | null;
}

/** Légende du diagramme : groupes, vitesses, bandes passantes et actions signalées. */
const GreenWaveLegend = ({ speedUp, speedDown, bandwidthData }: GreenWaveLegendProps) => (
    <div className="green-wave-legend">
        <div className="legend-item">
            <div className="legend-color" style={{ background: '#FF9800' }}></div>
            <span>{t('Groupe 1 (descendant)')}</span>
        </div>
        <div className="legend-item">
            <div className="legend-color" style={{ background: '#8BC34A' }}></div>
            <span>{t('Groupe 2 (montant)')}</span>
        </div>
        <div className="legend-item">
            <div className="legend-line" style={{ borderColor: '#4CAF50' }}></div>
            <span>{t('V. montante: {v} km/h', { v: speedUp })}</span>
        </div>
        <div className="legend-item">
            <div className="legend-line" style={{ borderColor: '#FF9800' }}></div>
            <span>{t('V. descendante: {v} km/h', { v: speedDown })}</span>
        </div>
        {bandwidthData?.ascending && (
            <div className="legend-item">
                <div className="legend-bandwidth" style={{ background: 'rgba(76, 175, 80, 0.3)', borderColor: '#4CAF50' }}></div>
                <span>{t('Montant: {d}s', { d: bandwidthData.ascending.width.toFixed(1) })}</span>
            </div>
        )}
        {bandwidthData?.descending && (
            <div className="legend-item">
                <div className="legend-bandwidth" style={{ background: 'rgba(255, 152, 0, 0.3)', borderColor: '#FF9800' }}></div>
                <span>{t('Descendant: {d}s', { d: bandwidthData.descending.width.toFixed(1) })}</span>
            </div>
        )}
        <div className="legend-item">
            <div className="legend-color" style={{ background: '#2E7D32', border: '1px solid #4CAF50' }}></div>
            <span>{t('Seconde lucarne')}</span>
        </div>
        <div className="legend-item">
            <div className="legend-color" style={{
                background: 'repeating-linear-gradient(45deg, transparent, transparent 2px, #4CAF50 2px, #4CAF50 4px)',
                border: '1px solid #4CAF50'
            }}></div>
            <span>{t('Ouverture anticipée')}</span>
        </div>
    </div>
);

export default GreenWaveLegend;
