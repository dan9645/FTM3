import React, { useCallback } from 'react';
import './Dropzone.css';

interface DropzoneProps {
    onFilesAdded: (files: File[]) => void;
    compact?: boolean;
}

export const Dropzone: React.FC<DropzoneProps> = ({ onFilesAdded, compact }) => {
    const handleDrop = useCallback(
        (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            const files = Array.from(e.dataTransfer.files).filter((file) =>
                /\.(ttf|otf)$/i.test(file.name)
            );
            if (files.length > 0) {
                onFilesAdded(files);
            }
        },
        [onFilesAdded]
    );

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const files = Array.from(e.target.files).filter((file) =>
                /\.(ttf|otf)$/i.test(file.name)
            );
            if (files.length > 0) {
                onFilesAdded(files);
            }
        }
    };

    if (compact) {
        return (
            <div
                className="dropzone compact"
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onClick={() => document.getElementById('fileInputMini')?.click()}
            >
                <input
                    type="file"
                    id="fileInputMini"
                    multiple
                    accept=".ttf,.otf"
                    onChange={handleChange}
                    style={{ display: 'none' }}
                />
                <p>+ Add Files</p>
            </div>
        );
    }

    return (
        <div
            className="dropzone"
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onClick={() => document.getElementById('fileInput')?.click()}
        >
            <input
                type="file"
                id="fileInput"
                multiple
                accept=".ttf,.otf"
                onChange={handleChange}
                style={{ display: 'none' }}
            />
            <p>Drag & Drop Font Files (.ttf, .otf) Here</p>
            <p className="subtext">or click to browse</p>
        </div>
    );
};
