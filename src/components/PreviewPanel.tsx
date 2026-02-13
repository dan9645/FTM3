import React from 'react';
import type { FontData } from '../types';
import './PreviewPanel.css';

interface PreviewPanelProps {
    font: FontData | null;
    loading: boolean;
}

export const PreviewPanel: React.FC<PreviewPanelProps> = ({ font, loading }) => {
    if (!font) {
        return (
            <div className="preview-panel-empty">
                <div className="empty-content">
                    <p>Select a font to preview</p>
                </div>
            </div>
        );
    }

    return (
        <div className="preview-panel">
            <div className="preview-stage checkerboard">
                {font.previewUrl ? (
                    <img src={font.previewUrl} alt="Main Preview" className="main-preview-img" />
                ) : (
                    loading && <div className="preview-loading">Rendering...</div>
                )}
            </div>
            <div className="preview-footer">
                688 x 688 Transparent PNG Preview
            </div>
        </div>
    );
};
