
export interface RenderOptions {
    font: FontFace;
    text: string;
    widthMultiplier: number;
    letterSpacing?: number; // px, default 0
    lineHeight?: number; // relative float (e.g. 1.1)
    autoDensity: boolean;
    canvasSize: number;
}

export interface RenderResult {
    dataUrl: string;
    stats: {
        finalScale: number;
        densityFactor: number;
        coverage: number;
        effectiveTargetWidth: number;
    };
}

// Global constant for default canvas size
export const CANVAS_SIZE = 688;

export async function renderThumbnail(options: RenderOptions): Promise<RenderResult> {
    const {
        font,
        text,
        widthMultiplier,
        letterSpacing = 0,
        lineHeight = 1.1,
        autoDensity,
        canvasSize
    } = options;

    // 1. Render for Measurement
    const measureFontSize = 200;

    // 0. Ensure Font is loaded before rendering
    // This is critical because measurement depends on the font being fully ready in the document
    try {
        await document.fonts.load(`${measureFontSize}px "${font.family}"`);
        await document.fonts.ready;
    } catch (e) {
        console.warn("Font loading wait failed, continuing anyway", e);
    }

    // Prepare offscreen canvas for measurement
    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d', { willReadFrequently: true });
    if (!measureCtx) throw new Error('Could not get 2D context');

    // RESET DRAWING STATE
    measureCtx.setTransform(1, 0, 0, 1, 0, 0);
    measureCtx.globalAlpha = 1;
    measureCtx.globalCompositeOperation = "source-over";
    measureCtx.font = `${measureFontSize}px "${font.family}"`;
    measureCtx.textBaseline = 'alphabetic';
    measureCtx.fillStyle = '#FFFFFF';

    // Handle multiline - splitting by real newlines
    const lines = text.split('\n');

    // Scale letter spacing relative to the large measurement font size?
    // The user input is likely in "pixels relative to final view" or relative to 100% scale?
    // "Letter Spacing (px)... range -3.0 to +8.0" implies typical UI values.
    // If we render at 200px, but final might be ~688px or less, these values seem small for 200px.
    // However, usually "px" spacing means literal pixels at the *rendered* size.
    // Since we scale *after* rendering, if we apply spacing at 200px font size, we need to decide if the input "px"
    // refers to the *input* font size conceptual frame or the *final* output frame.
    // Given the pipeline: "Apply Letter Spacing during width calculation... then Apply width scaling",
    // the scaling happens to the *entire block*.
    // So if the user says "5px spacing" and we scale the text down by 0.5x, the visual spacing becomes 2.5px.
    // THIS IS TRICKY.
    // BUT usually in such tools, spacing is relative to the font creation size locally.
    // Let's assume the user input values are "logical pixels" at a "normal" viewing size (e.g. font size ~100-200px?).
    // Or maybe they are relative to the *output*?
    // If I apply 5px spacing at 200px font size, it's very small.
    // If I apply 5px at 20px font size, it's huge.
    // The previous implementation used 200px for measurement.
    // If the slider says "Letter Spacing (px)", and the user sees the preview change, it's fine.
    // But we need to make sure the range (-3 to +8) has a visible effect.
    // At 200px font size, 8px is 0.04em. Not very large.
    // Maybe we should scale the input spacing by `measureFontSize / referenceSize`?
    // Let's just use the raw value first and see. 
    // Wait, the prompt says "Default 0.0".
    // Let's assume the input values are to be applied directly at the measurement phase?
    // Actually, because we SCALE the result to fit 390/535px, the *measurement* size doesn't matter for the final *relative* look, 
    // EXCEPT for how spacing compares to the glyphs.
    // So if we render at 200px, we should probably scale the spacing up so it feels like "px" relative to a standard size.
    // Let's multiply spacing by (measureFontSize / 100) or just use it raw?
    // Let's stick to raw first. If it's too subtle, we can adjust.
    // Actually, 8px at 200px size is tight.
    // Let's multiply by 2 (assuming 100px reference) or something? No, keep strictly to prompt first.
    // Prompt: "range = -3.0 to +8.0".

    // Calculate Line Height in pixels for measurement
    const lineHeightPx = measureFontSize * lineHeight;

    // Helper to get graphemes
    const getGraphemes = (str: string) => [...str]; // Simple spread works for most common cases, sufficient for this task.

    // Calculate width of each line manually
    const lineMetrics = lines.map(line => {
        const graphemes = getGraphemes(line);
        if (graphemes.length === 0) return { width: 0, graphemes: [] };

        const graphemeWidths = graphemes.map(g => measureCtx.measureText(g).width);

        // Let's try scaling letterSpacing to make it impactful at 200px. 
        // If the user expects standard web "px", usually that's for ~16-24px text.
        // Hand-waving: Let's apply a factor of (measureFontSize / 50) = 4?
        // Let's stick to passed value. The user can adjust slider.
        // Wait, "range = -5.0 to +20.0" for longer text.
        // If I use 20px spacing at 200px font size, that's 0.1em. Visible.
        // Let's just use raw `letterSpacing` but we might need to adjust based on visual feedback if I could see it.
        // Proceeding with raw value.

        // Wait! The user says "Letter Spacing (px)".
        // If this is applied *before* scaling, then the final result depends on scaling.
        // That is acceptable behavior for "thumbnail generation" context usually.

        const totalWidth = graphemeWidths.reduce((a, b) => a + b, 0) + (graphemes.length > 1 ? (graphemes.length - 1) * letterSpacing : 0);
        return { width: totalWidth, graphemes, graphemeWidths };
    });

    const maxLineWidth = Math.max(...lineMetrics.map(m => m.width));

    // Set canvas size
    const totalHeight = lines.length * lineHeightPx;
    // Ensure canvas is big enough
    measureCanvas.width = Math.max(maxLineWidth * 2, 1000);
    measureCanvas.height = Math.max(totalHeight * 2, 1000);

    // Re-configure context
    measureCtx.font = `${measureFontSize}px "${font.family}"`;
    measureCtx.textBaseline = 'top';
    measureCtx.fillStyle = 'white';

    measureCtx.clearRect(0, 0, measureCanvas.width, measureCanvas.height);

    const centerX = measureCanvas.width / 2;

    // Draw lines
    lineMetrics.forEach((metrics, i) => {
        if (metrics.graphemes.length === 0) return;

        // Calculate start X for this line to be centered
        const startX = centerX - (metrics.width / 2);
        let currentX = startX;
        const y = 50 + (i * lineHeightPx);

        if (!metrics.graphemeWidths) return;

        metrics.graphemes.forEach((char, charIdx) => {
            measureCtx.fillText(char, currentX, y);
            currentX += metrics.graphemeWidths[charIdx] + letterSpacing;
        });
    });

    // 2. Tight Bounding Box Measurement
    const imageData = measureCtx.getImageData(0, 0, measureCanvas.width, measureCanvas.height);
    const { data, width, height } = imageData;

    let minX = width, minY = height, maxX = 0, maxY = 0;
    let hasInk = false;
    let inkPixelCount = 0;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const alpha = data[(y * width + x) * 4 + 3];
            if (alpha > 0) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
                hasInk = true;
                inkPixelCount++;
            }
        }
    }

    if (!hasInk) {
        return generateEmptyResult();
    }

    const croppedWidth = maxX - minX + 1;
    const croppedHeight = maxY - minY + 1;

    // 3. Compute Base Scale
    const cleanText = text.replace(/[\s\t\n]/g, '');
    const charCount = [...cleanText].length;
    const autoTargetWidth = charCount === 2 ? 390 : 535;
    const effectiveTargetWidth = autoTargetWidth * widthMultiplier;

    const baseScale = effectiveTargetWidth / croppedWidth;

    // 4. Density Normalization
    let densityFactor = 1.0;
    let coverage = 0;

    if (autoDensity) {
        const bboxArea = croppedWidth * croppedHeight;
        coverage = inkPixelCount / bboxArea;

        if (coverage > 0) {
            const kRaw = Math.sqrt(0.25 / coverage);
            densityFactor = Math.max(0.93, Math.min(1.08, kRaw));
        }
    }

    const finalScale = baseScale * densityFactor;

    // 5. Final Render
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = canvasSize;
    finalCanvas.height = canvasSize;
    const finalCtx = finalCanvas.getContext('2d');
    if (!finalCtx) throw new Error('Could not get final 2D context');

    // RESET FINAL CANVAS STATE
    finalCtx.setTransform(1, 0, 0, 1, 0, 0);
    finalCtx.globalAlpha = 1;
    finalCtx.globalCompositeOperation = "source-over";
    finalCtx.clearRect(0, 0, canvasSize, canvasSize);

    const scaledWidth = croppedWidth * finalScale;
    const scaledHeight = croppedHeight * finalScale;

    // Centering calculation
    const destX = (canvasSize - scaledWidth) / 2;
    const destY = (canvasSize - scaledHeight) / 2;

    finalCtx.imageSmoothingEnabled = true;
    finalCtx.imageSmoothingQuality = 'high';

    finalCtx.drawImage(
        measureCanvas,
        minX, minY, croppedWidth, croppedHeight,
        destX, destY, scaledWidth, scaledHeight
    );

    return {
        dataUrl: finalCanvas.toDataURL('image/png'),
        stats: {
            finalScale,
            densityFactor,
            coverage,
            effectiveTargetWidth
        }
    };
}

function generateEmptyResult(): RenderResult {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;
    return {
        dataUrl: canvas.toDataURL('image/png'),
        stats: { finalScale: 1, densityFactor: 1, coverage: 0, effectiveTargetWidth: 0 }
    };
}
