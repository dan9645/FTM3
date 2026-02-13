import JSZip from "jszip";
import type { FontData } from "../types";
import { renderThumbnail, CANVAS_SIZE } from "./fontRenderer";

/**
 * [PURPOSE / 목적]
 * Font Thumbnail Tool Export 파이프라인(antigravity용 복붙 1블럭)
 * - 4가지 프리셋 PNG를 생성하여 1개의 ZIP 안에 4개 폴더로 저장
 * - 배경: 모두 투명(transparent)
 * - 글자색: EPIK,wikit / wikit_Web / SNOW_W = 흰색, SNOW_B = 검정
 *
 * [✅ 최종 PNG 픽셀 규격(고정)]
 * 1) EPIK,wikit : 688 x 688
 * 2) wikit_Web  : (가로/세로 연동) 세로 128px 고정, 가로는 비율에 맞춰 자동 (=> PNG 높이 = 128)
 * 3) SNOW_W     : 288 x 102 (프레임 중앙 배치)
 * 4) SNOW_B     : 288 x 102 (SNOW_W와 동일, 글자색만 검정)
 *
 * [TEXT RULE]
 * - wikit_Web / SNOW_W / SNOW_B 는 반드시 1줄:
 *   "\n" 은 공백으로 치환 (띄어쓰기), 공백 정리(trim + multiple spaces -> one)
 *
 * [FILENAME RULE]
 * - 파일명 기본: "텍스트 문구(1줄 정규화)" + ".png"
 * - 폴더 안에서 같은 파일명이 여러 번 나오면 자동으로 (2), (3) suffix를 붙여 충돌 방지
 *
 * [ZIP STRUCTURE]
 * FTM_exports.zip
 *   ├─ EPIK,wikit /  <text>.png, <text> (2).png, ...
 *   ├─ wikit_Web  /  ...
 *   ├─ SNOW_W     /  ...
 *   └─ SNOW_B     /  ...
 */

// ===== Presets =====
const EXPORT_PRESETS = {
    "EPIK,wikit": {
        canvas: { width: 688, height: 688 },
        textMode: "original",
        color: "#FFFFFF",
        scaleRule: { type: "fitIntoCanvas", padding: 0 },
        align: "center"
    },

    "wikit_Web": {
        canvas: { height: 128, width: "auto" },
        textMode: "singleLine",
        color: "#FFFFFF",
        scaleRule: { type: "fixedTextHeight", value: 128 },
        align: "left"
    },

    "SNOW_W": {
        canvas: { width: 228, height: 102 }, // 288 → 228
        textMode: "singleLine",
        color: "#FFFFFF",
        scaleRule: { type: "fitWidthWithMaxHeight", width: 180, maxHeight: 63 },
        align: "center"
    },

    "SNOW_B": {
        canvas: { width: 228, height: 102 }, // 288 → 228
        textMode: "singleLine",
        color: "#000000",
        scaleRule: { type: "fitWidthWithMaxHeight", width: 180, maxHeight: 63 },
        align: "center"
    }
};

// ===== Text / Filename Utils =====
function normalizeTextSingleLine(text: string): string {
    return String(text ?? "")
        .replace(/\n+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

// 확장자 제거: en_font.ttf → en_font
function stripExtension(filename: string): string {
    return filename.replace(/\.[^/.]+$/, "");
}

function sanitizeFilename(name: string, maxLen = 80): string {
    return String(name ?? "")
        .replace(/[\/:*?"<>|]/g, "_")
        .trim()
        .slice(0, maxLen);
}

function makeUniqueName(takenSet: Set<string>, baseNameWithExt: string): string {
    if (!takenSet.has(baseNameWithExt)) {
        takenSet.add(baseNameWithExt);
        return baseNameWithExt;
    }
    const dot = baseNameWithExt.lastIndexOf(".");
    const base = dot >= 0 ? baseNameWithExt.slice(0, dot) : baseNameWithExt;
    const ext = dot >= 0 ? baseNameWithExt.slice(dot) : "";
    let i = 2;
    while (true) {
        const candidate = `${base} (${i})${ext}`;
        if (!takenSet.has(candidate)) {
            takenSet.add(candidate);
            return candidate;
        }
        i++;
    }
}

// ===== Font Ready =====
async function ensureFontReady(fontFamily: string) {
    try {
        await document.fonts.load(`100px ${fontFamily}`);
        await document.fonts.ready;
    } catch { }
}

// ===== Measure =====
function measureLineBBox(ctx: CanvasRenderingContext2D, line: string) {
    const m = ctx.measureText(line);
    const width = m.width;
    const ascent = m.actualBoundingBoxAscent || 0;
    const descent = m.actualBoundingBoxDescent || 0;
    return { width, height: ascent + descent, ascent, descent };
}

function measureTextBlockBBox(ctx: CanvasRenderingContext2D, text: string, lineHeight = 1.0) {
    const lines = String(text ?? "").split("\n");
    if (lines.length === 0 || text === "") return { width: 0, height: 0, ascent: 0, lines: [] };

    const boxes = lines.map((ln) => measureLineBBox(ctx, ln));
    const maxWidth = Math.max(...boxes.map((b) => b.width), 0);

    let totalHeight = 0;
    for (let i = 0; i < boxes.length; i++) {
        const h = boxes[i].height;
        totalHeight += (i === 0) ? h : h * lineHeight;
    }

    return {
        width: maxWidth,
        height: totalHeight,
        ascent: boxes[0]?.ascent || 0,
        lines
    };
}

function drawTextBlock(ctx: CanvasRenderingContext2D, {
    text,
    x,
    baselineY,
    font,
    fillStyle,
    lineHeight = 1.0,
    align = "left" as CanvasTextAlign
}: {
    text: string;
    x: number;
    baselineY: number;
    font: string;
    fillStyle: string;
    lineHeight?: number;
    align?: CanvasTextAlign;
}) {
    ctx.font = font;
    ctx.fillStyle = fillStyle;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";

    const lines = text.split("\n");
    const tempCanvas = document.createElement("canvas");
    const tempCtx = tempCanvas.getContext("2d")!;
    tempCtx.font = font;
    const firstBox = measureLineBBox(tempCtx, lines[0] ?? "");
    const step = firstBox.height * lineHeight;

    for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], x, baselineY + i * step);
    }
}

// Helper to convert dataUrl to Blob
async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
    const res = await fetch(dataUrl);
    return await res.blob();
}

// ===== Core: Generate preset PNG Blob =====
async function generatePresetPNGBlob({
    text,
    fontFamily,
    presetName,
    baseFontSize = 100,
    lineHeight = 1.0
}: {
    text: string;
    fontFamily: string;
    presetName: string;
    baseFontSize?: number;
    lineHeight?: number;
}): Promise<Blob> {
    const cfg = (EXPORT_PRESETS as any)[presetName];
    if (!cfg) throw new Error(`Unknown preset: ${presetName}`);

    await ensureFontReady(fontFamily);

    const renderText =
        cfg.textMode === "singleLine" ? normalizeTextSingleLine(text) : String(text ?? "");

    // 1) measure
    const temp = document.createElement("canvas");
    const tctx = temp.getContext("2d")!;
    tctx.font = `${baseFontSize}px ${fontFamily}`;
    const bbox0 = measureTextBlockBBox(tctx, renderText, lineHeight);

    // 2) compute scale
    let scale = 1;

    if (cfg.scaleRule?.type === "fixedTextHeight") {
        scale = bbox0.height > 0 ? cfg.scaleRule.value / bbox0.height : 1;
    } else if (cfg.scaleRule?.type === "fitWidthWithMaxHeight") {
        const scaleW = bbox0.width > 0 ? cfg.scaleRule.width / bbox0.width : 1;
        const scaledH = bbox0.height * scaleW;
        scale = (scaledH <= cfg.scaleRule.maxHeight)
            ? scaleW
            : (bbox0.height > 0 ? cfg.scaleRule.maxHeight / bbox0.height : 1);
    } else if (cfg.scaleRule?.type === "fitIntoCanvas") {
        const pad = cfg.scaleRule.padding ?? 0;
        const cw = cfg.canvas.width - pad * 2;
        const ch = cfg.canvas.height - pad * 2;
        const sW = bbox0.width > 0 ? cw / bbox0.width : 1;
        const sH = bbox0.height > 0 ? ch / bbox0.height : 1;
        scale = Math.min(sW, sH);
    }

    // 3) size
    let canvasW: number, canvasH: number;
    if (presetName === "wikit_Web") {
        canvasH = 128;
        canvasW = Math.max(1, Math.ceil(bbox0.width * scale));
    } else {
        canvasW = cfg.canvas.width;
        canvasH = cfg.canvas.height;
    }

    const canvas = document.createElement("canvas");
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext("2d")!;

    ctx.clearRect(0, 0, canvasW, canvasH);

    const fontPx = baseFontSize * scale;
    const font = `${fontPx}px ${fontFamily}`;
    ctx.font = font;

    const bbox = measureTextBlockBBox(ctx, renderText, lineHeight);

    let x: number, baselineY: number;

    if (presetName === "wikit_Web") {
        ctx.textAlign = "left";
        x = 0;
        baselineY = (bbox as any).ascent;
    } else {
        ctx.textAlign = "center";
        x = canvasW / 2;
        const top = (canvasH - bbox.height) / 2;
        baselineY = top + (bbox as any).ascent;
    }

    drawTextBlock(ctx, {
        text: renderText,
        x,
        baselineY,
        font,
        fillStyle: cfg.color,
        lineHeight,
        align: ctx.textAlign
    });

    return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob!), "image/png");
    });
}

// ===== Helper: Internal Download Utility =====
function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// ===== Public: Download ZIP =====
export async function downloadAllPresetsZip(fonts: FontData[], options: any = {}) {
    const {
        zipName = "FTM_exports.zip",
        baseFontSize = 100,
        lineHeight = 1.0
    } = options;

    const zip = new JSZip();
    const presetNames = Object.keys(EXPORT_PRESETS);

    for (const presetName of presetNames) {
        const folder = zip.folder(presetName)!;
        const taken = new Set<string>();

        for (const font of fonts) {
            let blob: Blob;

            if (presetName === "EPIK,wikit") {
                // ✅ Use UI Rendering Engine to match exactly
                const fontFace = Array.from(document.fonts).find(f => f.family === font.fontName);
                const result = await renderThumbnail({
                    font: fontFace || { family: font.fontName } as FontFace,
                    text: font.text,
                    widthMultiplier: font.widthMultiplier,
                    letterSpacing: font.letterSpacing,
                    lineHeight: font.lineHeight,
                    autoDensity: options.globalDensityEnabled ?? false,
                    canvasSize: CANVAS_SIZE
                });
                blob = await dataUrlToBlob(result.dataUrl);
            } else {
                blob = await generatePresetPNGBlob({
                    text: font.text,
                    fontFamily: font.fontName,
                    presetName,
                    baseFontSize,
                    lineHeight: font.lineHeight || lineHeight
                });
            }

            // Filename based on font filename (ref Iteration 18)
            const rawFontName = font.fileName || font.fontName || "font";
            const baseName = sanitizeFilename(stripExtension(rawFontName));
            const fileName = makeUniqueName(taken, `${baseName}.png`);

            folder.file(fileName, blob);
        }
    }

    const out = await zip.generateAsync({ type: "blob" });
    downloadBlob(out, zipName);
}
