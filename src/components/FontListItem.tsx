import React from 'react';
import type { FontData } from '../types';
import './FontListItem.css';

interface FontListItemProps {
    font: FontData;
    isSelected: boolean;
    onClick: () => void;
    onRemove: (id: string, e: React.MouseEvent) => void;
}

export const FontListItem: React.FC<FontListItemProps> = ({ font, isSelected, onClick, onRemove }) => {
    return (
        <div
            className={`font-list-item ${isSelected ? 'selected' : ''}`}
            onClick={onClick}
        >
            <div className="font-info">
                <span className="font-name" title={font.fileName}>
                    {font.fileName}
                </span>
                <span className={`status-tag ${font.status.toLowerCase()}`}>
                    {font.status}
                </span>
            </div>
            <button
                className="remove-item-btn"
                onClick={(e) => onRemove(font.id, e)}
                title="Remove font"
            >
                ×
            </button>
        </div>
    );
};
