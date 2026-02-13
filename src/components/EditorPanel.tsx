import React, { useEffect, useState, useRef } from 'react';
import type { FontData } from '../types';
import { renderThumbnail, CANVAS_SIZE } from '../utils/fontRenderer';
import './EditorPanel.css';

interface EditorPanelProps {
    font: FontData | null;
    globalDensityEnabled: boolean;
    onUpdate: (id: string, updates: Partial<FontData>) => void;
    onRenderTrigger: () => void;
}

export const EditorPanel: React.FC<EditorPanelProps> = ({ font, globalDensityEnabled, onUpdate, onRenderTrigger }) => {
    const [loading, setLoading] = useState(false);
    const [stats, setStats] = useState<{ finalScale: number; densityFactor: number; effectiveTargetWidth: number } | null>(null);
    const debounceTimer = useRef<NodeJS.Timeout | null>(null);

    // Initial render when selection changes or local props change
    useEffect(() => {
        if (font) {
            triggerRender(font);
        }
    }, [
        font?.id,
        font?.text,
        font?.widthMultiplier,
        font?.letterSpacing,
        font?.lineHeight,
        globalDensityEnabled
    ]);

    const triggerRender = (f: FontData) => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);

        debounceTimer.current = setTimeout(async () => {
            onRenderTrigger(); // Increment tick
            setLoading(true);

            try {
                const fontFace = Array.from(document.fonts).find(face => face.family === f.fontName);

                const result = await renderThumbnail({
                    font: fontFace || { family: f.fontName } as FontFace,
                    text: f.text,
                    widthMultiplier: f.widthMultiplier,
                    letterSpacing: f.letterSpacing,
                    lineHeight: f.lineHeight,
                    autoDensity: globalDensityEnabled,
                    canvasSize: CANVAS_SIZE
                });
                onUpdate(f.id, {
                    previewUrl: result.dataUrl,
                    densityFactor: result.stats.densityFactor
                });
                setStats(result.stats);
            } catch (e) {
                console.error("Render failed", e);
            } finally {
                setLoading(false);
            }
        }, 300);
    };

    if (!font) {
        return <div className="editor-panel-empty">Select a font to edit properties</div>;
    }

    const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        onUpdate(font.id, { text: e.target.value, status: 'EDITED' });
    };

    const handleSliderChange = (field: keyof FontData, value: number | boolean) => {
        onUpdate(font.id, { [field]: value });
    };

    const resetAll = () => {
        onUpdate(font.id, {
            widthMultiplier: 1.0,
            letterSpacing: 0.0,
            lineHeight: 1.1,
            densityNormalize: true
        });
    };

    const cleanText = font.text.replace(/[\s\t\n]/g, '');
    const charCount = [...cleanText].length;
    const baseAutoWidth = charCount === 2 ? 390 : 535;
    const currentTargetWidth = Math.round(baseAutoWidth * font.widthMultiplier);

    return (
        <div className="editor-panel">
            <div className="editor-section">
                <label className="field-label">Text (Enter = new line)</label>
                <textarea
                    className="editor-textarea"
                    value={font.text}
                    onChange={handleTextChange}
                    rows={4}
                />
            </div>

            <div className="editor-section">
                <div className="field-header">
                    <label className="field-label">Width Scale</label>
                    <button className="reset-small" onClick={() => handleSliderChange('widthMultiplier', 1.0)}>Reset</button>
                </div>
                <div className="slider-row">
                    <input
                        type="range" min="250" max="1000" step="1"
                        value={currentTargetWidth}
                        onChange={(e) => {
                            const px = parseInt(e.target.value);
                            handleSliderChange('widthMultiplier', px / baseAutoWidth);
                        }}
                    />
                    <div className="field-info">
                        {Math.round(font.widthMultiplier * 100)}% ({currentTargetWidth}px)
                    </div>
                </div>
            </div>

            <div className="editor-section">
                <div className="field-header">
                    <label className="field-label">Letter Spacing (px)</label>
                    <button className="reset-small" onClick={() => handleSliderChange('letterSpacing', 0.0)}>Reset</button>
                </div>
                <div className="slider-row">
                    <input
                        type="range" min="-90" max="200" step="0.1"
                        value={font.letterSpacing}
                        onChange={(e) => handleSliderChange('letterSpacing', parseFloat(e.target.value))}
                    />
                    <div className="field-info">{font.letterSpacing.toFixed(1)}px</div>
                </div>
            </div>

            <div className="editor-section">
                <div className="field-header">
                    <label className="field-label">Line Height</label>
                    <button className="reset-small" onClick={() => handleSliderChange('lineHeight', 1.1)}>Reset</button>
                </div>
                <div className="slider-row">
                    <input
                        type="range" min="0.6" max="2.0" step="0.01"
                        value={font.lineHeight}
                        onChange={(e) => handleSliderChange('lineHeight', parseFloat(e.target.value))}
                    />
                    <div className="field-info">{font.lineHeight.toFixed(2)}</div>
                </div>
            </div>

            <div className="editor-section toggle-row">
                <div className="density-global-info">
                    <span className="info-label">Density Normalization:</span>
                    <span className={`info-value ${globalDensityEnabled ? 'on' : 'off'}`}>
                        Global {globalDensityEnabled ? 'ON' : 'OFF'}
                    </span>
                </div>


                {stats && stats.densityFactor !== 1 && (
                    <div className="density-factor-val">Applied Factor: {stats.densityFactor.toFixed(3)}</div>
                )}
            </div>

            <div className="editor-actions">
                <button className="btn-reset-all" onClick={resetAll}>Reset All Overrides</button>
                <a
                    href={font.previewUrl || '#'}
                    download={`${font.fileName}.png`}
                    className={`btn-download-single ${!font.previewUrl ? 'disabled' : ''}`}
                >
                    Download PNG
                </a>
            </div>

            {loading && <div className="editor-rendering-msg">Updating...</div>}
        </div>
    );
};
