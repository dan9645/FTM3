export type ViewMode = 'SINGLE' | 'GALLERY';
export type SortType = 'AZ' | 'EDITED' | 'DENSITY';

export interface FontData {
  id: string;
  file: File;
  fileName: string;
  fontName: string; // The loaded font family name
  text: string;
  status: 'AUTO' | 'EDITED';
  widthMultiplier: number; // default 1.0
  letterSpacing: number; // default 0.0
  lineHeight: number; // default 1.1
  densityNormalize: boolean; // default false
  previewUrl: string | null;
  densityFactor?: number;
}

export interface AppSettings {
  autoDensityNormalization: boolean;
  prefix: string;
  viewMode: ViewMode;
  sortType: SortType;
  filterEditedOnly: boolean;
}
