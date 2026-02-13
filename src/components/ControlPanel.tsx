import React from 'react';
import './ControlPanel.css';

interface ControlPanelProps {
    autoDensity: boolean;
    onAutoDensityChange: (enabled: boolean) => void;
    onResetAll: () => void;
    onExportAll: () => void;
    isProcessing: boolean;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
    autoDensity,
    onAutoDensityChange,
    onResetAll,
    onExportAll,
    isProcessing,
}) => {
    return (
        <div className="control-panel">
            <div className="control-group">
                <label className="toggle">
                    <input
                        type="checkbox"
                        checked={autoDensity}
                        onChange={(e) => onAutoDensityChange(e.target.checked)}
                    />
                    <span className="slider"></span>
                    Auto Density Normalization
                </label>
            </div>

            <div className="actions">
                <button className="btn secondary" onClick={onResetAll}>
                    Reset All
                </button>
                <button className="btn primary" onClick={onExportAll} disabled={isProcessing}>
                    {isProcessing ? 'Processing...' : 'Download All (ZIP)'}
                </button>
            </div>
        </div>
    );
};
