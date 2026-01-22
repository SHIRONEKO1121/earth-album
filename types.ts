
export interface GeoPoint {
  lng: number;
  lat: number;
}

export interface TravelLocation {
  id: string;
  name: string; // Chinese or English name
  coords: GeoPoint;
  geometry: any; // GeoJSON geometry for highlighting
  category?: string; // 'CHN' | 'WORLD'
  date?: string;
  imageUrl?: string;
  photoCount: number; // Number of photos in this region
  photos: string[]; // List of photo URLs for this location
  isAuroraZone?: boolean; // Flag for high-latitude regions
}

export interface GeoJSONFeature {
  type: "Feature";
  properties: {
    name?: string;
    NAME?: string; // Natural Earth
    name_local?: string;
    [key: string]: any;
  };
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: any[];
  };
}

export interface GeoJSONCollection {
  type: "FeatureCollection";
  features: GeoJSONFeature[];
}

export enum ViewMode {
  EXPLORE = "EXPLORE",
  ALBUM = "ALBUM"
}
