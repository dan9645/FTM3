import React from 'react';
import type { FontData } from '../types';
import './GalleryPanel.css';

interface GalleryPanelProps {
    fonts: FontData[];
    selectedFontId: string | null;
    onSelect: (id: string) => void;
    zoomLevel: number;
}

export const GalleryPanel: React.FC<GalleryPanelProps> = ({ fonts, selectedFontId, onSelect, zoomLevel }) => {
    return (
        <div className="gallery-grid" style={{ '--zoom-factor': zoomLevel / 100 } as React.CSSProperties}>
            {fonts.map(font => (
                <div
                    key={font.id}
                    className={`gallery-tile ${selectedFontId === font.id ? 'selected' : ''}`}
                    onClick={() => onSelect(font.id)}
                >
                    <div className="tile-preview-container checkerboard">
                        {font.previewUrl ? (
                            <img src={font.previewUrl} alt={font.fileName} className="tile-img" />
                        ) : (
                            <div className="tile-loading">Rendering...</div>
                        )}
                    </div>
                    <div className="tile-info">
                        <span className="tile-name" title={font.fileName}>{font.fileName}</span>
                        {font.status === 'EDITED' && <span className="status-dot edited"></span>}
                    </div>
                </div>
            ))}
        </div>
    );
};
