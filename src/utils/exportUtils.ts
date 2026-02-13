
import JSZip from 'jszip';
import type { FontData } from '../types';

export const exportBatch = async (fonts: FontData[]) => {
    const zip = new JSZip();
    let count = 0;

    for (const font of fonts) {
        if (font.previewUrl) {
            // Remove data:image/png;base64, prefix
            const base64Data = font.previewUrl.split(',')[1];
            if (base64Data) {
                zip.file(`${font.fileName}.png`, base64Data, { base64: true });
                count++;
            }
        }
    }

    if (count === 0) return null;

    const content = await zip.generateAsync({ type: 'blob' });
    return content;
};

export const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};
