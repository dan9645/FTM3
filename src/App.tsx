import { useState, useCallback, useMemo, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type { FontData } from './types';
import { Dropzone } from './components/Dropzone';
import { FontListItem } from './components/FontListItem';
import { PreviewPanel } from './components/PreviewPanel';
import { EditorPanel } from './components/EditorPanel';
import { parseTSV } from './utils/tsvParser';
import { downloadAllPresetsZip } from './utils/presetExportUtils';
import { GalleryPanel } from './components/GalleryPanel';
import { renderThumbnail, CANVAS_SIZE } from './utils/fontRenderer';
import type { ViewMode, SortType } from './types';
import './App.css';
import './AppExtra.css';

function App() {
  const [fonts, setFonts] = useState<FontData[]>([]);
  const [selectedFontId, setSelectedFontId] = useState<string | null>(null);
  const [tsvInput, setTsvInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [viewMode, setViewMode] = useState<ViewMode>('GALLERY');
  const [sortType, setSortType] = useState<SortType>('AZ');
  const [filterEditedOnly, setFilterEditedOnly] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [globalDensityEnabled, setGlobalDensityEnabled] = useState(false);

  const selectedFont = useMemo(() =>
    fonts.find(f => f.id === selectedFontId) || null
    , [fonts, selectedFontId]);

  const sortedFonts = useMemo(() => {
    let result = [...fonts];

    if (filterEditedOnly) {
      result = result.filter(f => f.status === 'EDITED');
    }

    result.sort((a, b) => {
      if (sortType === 'AZ') {
        return a.fileName.localeCompare(b.fileName);
      }
      if (sortType === 'EDITED') {
        if (a.status === 'EDITED' && b.status !== 'EDITED') return -1;
        if (a.status !== 'EDITED' && b.status === 'EDITED') return 1;
        return a.fileName.localeCompare(b.fileName);
      }
      if (sortType === 'DENSITY') {
        const da = a.densityFactor || 1;
        const db = b.densityFactor || 1;
        if (da !== db) return db - da; // Higher density first
        return a.fileName.localeCompare(b.fileName);
      }
      return 0;
    });

    return result;
  }, [fonts, sortType, filterEditedOnly]);

  // Batch rendering helper
  const triggerBatchRender = useCallback(async (fontList: FontData[]) => {
    // Process in small batches or one by one to avoid UI freeze
    for (const f of fontList) {
      if (f.previewUrl) continue; // Skip if already rendered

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

        setFonts(prev => prev.map(item =>
          item.id === f.id ? { ...item, previewUrl: result.dataUrl, densityFactor: result.stats.densityFactor } : item
        ));
      } catch (e) {
        console.error("Batch render failed for", f.fileName, e);
      }
    }
  }, [globalDensityEnabled]);

  // Keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key.toLowerCase() === 'g') {
        setViewMode(prev => prev === 'GALLERY' ? 'SINGLE' : 'GALLERY');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleFilesAdded = useCallback(async (files: File[]) => {
    const newFonts: FontData[] = await Promise.all(
      files.map(async (file) => {
        const id = uuidv4();
        const family = `AGFont__${id}`;

        try {
          const buffer = await file.arrayBuffer();
          const face = new FontFace(family, buffer);
          await face.load();
          document.fonts.add(face);
          console.log(`Registered font: ${file.name} as ${family}`);
        } catch (e) {
          console.error(`Failed to load font ${file.name}:`, e);
        }

        const mappedText = mappings[file.name] || file.name.replace(/\.(ttf|otf)$/i, '');

        return {
          id,
          file,
          fileName: file.name,
          fontName: family, // Store the unique family name
          text: mappedText,
          status: mappings[file.name] ? 'EDITED' : 'AUTO',
          widthMultiplier: 1.0,
          letterSpacing: 0.0,
          lineHeight: 1.1,
          densityNormalize: false,
          previewUrl: null,
        };
      })
    );

    setFonts((prev) => {
      const combined = [...prev, ...newFonts];
      // Auto-select first if none selected
      if (!selectedFontId && combined.length > 0) {
        setSelectedFontId(combined[0].id);
      }
      return combined;
    });

    // Auto-render newly added fonts
    triggerBatchRender(newFonts);
  }, [mappings, selectedFontId, triggerBatchRender]);

  // Handle global density change
  useEffect(() => {
    // Force immediate re-render of ALL fonts
    const resetFonts = fonts.map(f => ({ ...f, previewUrl: null }));
    setFonts(resetFonts);
    // Use the newly reset list for trigger
    triggerBatchRender(resetFonts);
  }, [globalDensityEnabled, triggerBatchRender]);

  // Handle Zoom change (Grid Density based)
  useEffect(() => {
    const BASE_CARD = 240;
    const clamped = Math.max(60, Math.min(100, zoomLevel));
    const scale = clamped / 100;
    const size = BASE_CARD * scale;
    document.documentElement.style.setProperty('--cardSize', `${size}px`);
  }, [zoomLevel]);


  const handleUpdateFont = (id: string, updates: Partial<FontData>) => {
    setFonts((prev) =>
      prev.map((font) => (font.id === id ? { ...font, ...updates } : font))
    );
  };

  const handleRemoveFont = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFonts((prev) => {
      const filtered = prev.filter((font) => font.id !== id);
      if (selectedFontId === id) {
        setSelectedFontId(filtered.length > 0 ? filtered[0].id : null);
      }
      return filtered;
    });
  };

  const handleApplyTsv = () => {
    const newMappings = parseTSV(tsvInput);
    setMappings(prevMappings => ({ ...prevMappings, ...newMappings }));

    const updatedFonts = fonts.map((font: FontData): FontData => {
      if (newMappings[font.fileName] && font.status !== 'EDITED') {
        return {
          ...font,
          text: newMappings[font.fileName],
          status: 'EDITED' as const,
          previewUrl: null // Clear for re-render
        };
      }
      return font;
    });

    setFonts(updatedFonts);

    // Auto-render edited fonts
    const editedSet = updatedFonts.filter((f: FontData) => !!newMappings[f.fileName]);
    if (editedSet.length > 0) {
      triggerBatchRender(editedSet);
    }
  };

  const handleExportAll = async () => {
    if (fonts.length === 0) return;
    setIsProcessing(true);
    try {
      await downloadAllPresetsZip(fonts, {
        zipName: 'FTM_exports.zip',
        baseFontSize: 120, // High quality reference
        globalDensityEnabled: globalDensityEnabled
      });
    } catch (e) {
      console.error("Export failed", e);
      alert('Export failed');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="app-layout">
      <header className="topbar">
        <h1>Font Thumbnail Tool</h1>
        <div className="header-actions">
          <div className="global-density-toggle">
            <label className="switch-label">
              <input
                type="checkbox"
                checked={globalDensityEnabled}
                onChange={(e) => setGlobalDensityEnabled(e.target.checked)}
              />
              <span className="switch-text">Density Normalization</span>
            </label>
          </div>

          <div className="view-toggle">
            <button
              className={`btn-view ${viewMode === 'GALLERY' ? 'active' : ''}`}
              onClick={() => setViewMode('GALLERY')}
            >
              Gallery (G)
            </button>
            <button
              className={`btn-view ${viewMode === 'SINGLE' ? 'active' : ''}`}
              onClick={() => setViewMode('SINGLE')}
            >
              Single
            </button>
          </div>

          {viewMode === 'GALLERY' && (
            <div className="zoom-control">
              <span className="zoom-label">Zoom:</span>
              <button className="btn-zoom-step" onClick={() => setZoomLevel(Math.max(60, zoomLevel - 10))}>-</button>
              <span className="zoom-value">{zoomLevel}%</span>
              <button className="btn-zoom-step" onClick={() => setZoomLevel(Math.min(100, zoomLevel + 10))}>+</button>
            </div>
          )}

          <button
            className="btn-zip"
            onClick={handleExportAll}
            disabled={isProcessing || fonts.length === 0}
          >
            {isProcessing ? 'Processing...' : 'Download All (ZIP)'}
            {fonts.length > 0 && <span className="count-badge">{fonts.length}</span>}
          </button>

          <button
            className={`btn-inspector-toggle ${isInspectorOpen ? 'active' : ''}`}
            onClick={() => setIsInspectorOpen(!isInspectorOpen)}
            title="Toggle Inspector"
          >
            Inspector
          </button>
        </div>
      </header>

      <aside className="left-panel">
        <div className="list-header">
          <h3>Fonts</h3>
          <Dropzone onFilesAdded={handleFilesAdded} compact={true} />
        </div>

        <div className="tsv-section-sidebar">
          <textarea
            className="tsv-input-mini"
            placeholder="Paste TSV: fileName<TAB>text"
            value={tsvInput}
            onChange={(e) => setTsvInput(e.target.value)}
          />
          <button className="btn-tsv-apply" onClick={handleApplyTsv}>Apply TSV</button>
        </div>

        <div className="list-controls">
          <div className="sort-wrapper">
            <span className="sort-label-indicator">Sorted by</span>
            <select
              className="sort-select"
              value={sortType}
              onChange={(e) => setSortType(e.target.value as SortType)}
            >
              <option value="AZ">A–Z</option>
              <option value="EDITED">Edited First</option>
              <option value="DENSITY">Density (Highest)</option>
            </select>
          </div>
          <label className="filter-label">
            <input
              type="checkbox"
              checked={filterEditedOnly}
              onChange={(e) => setFilterEditedOnly(e.target.checked)}
            />
            Edited Only
          </label>
        </div>

        <div className="font-list-scroll">
          {sortedFonts.length === 0 ? (
            <div className="empty-list-msg">No fonts match filters.</div>
          ) : (
            sortedFonts.map(font => (
              <FontListItem
                key={font.id}
                font={font}
                isSelected={selectedFontId === font.id}
                onClick={() => setSelectedFontId(font.id)}
                onRemove={handleRemoveFont}
              />
            ))
          )}
        </div>
      </aside>

      <main className="center-panel">
        {viewMode === 'GALLERY' ? (
          <GalleryPanel
            fonts={sortedFonts}
            selectedFontId={selectedFontId}
            onSelect={(id) => {
              setSelectedFontId(id);
              // Auto-open drawer on mobile when selecting if not already open
              if (window.innerWidth <= 1100) setIsInspectorOpen(true);
            }}
            zoomLevel={zoomLevel}
          />
        ) : (
          <PreviewPanel
            font={selectedFont}
            loading={false}
          />
        )}
      </main>

      <aside className={`right-panel ${isInspectorOpen ? 'drawer-open' : ''}`}>
        <EditorPanel
          font={selectedFont}
          globalDensityEnabled={globalDensityEnabled}
          onUpdate={handleUpdateFont}
          onRenderTrigger={() => { }} // Legacy/unused
        />
      </aside>

      {isInspectorOpen && (
        <div className="drawer-backdrop" onClick={() => setIsInspectorOpen(false)} />
      )}
    </div>
  );
}

export default App;
