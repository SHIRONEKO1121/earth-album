
import { GeoPoint } from '../types';

// Constants for GCJ-02 to WGS-84 conversion
const PI = 3.1415926535897932384626;
const a = 6378245.0;
const ee = 0.00669342162296594323;

function outOfChina(lng: number, lat: number): boolean {
  return (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271);
}

function transformLat(x: number, y: number): number {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
  ret += (20.0 * Math.sin(y * PI) + 40.0 * Math.sin(y / 3.0 * PI)) * 2.0 / 3.0;
  ret += (160.0 * Math.sin(y / 12.0 * PI) + 320 * Math.sin(y * PI / 30.0)) * 2.0 / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
  ret += (20.0 * Math.sin(x * PI) + 40.0 * Math.sin(x / 3.0 * PI)) * 2.0 / 3.0;
  ret += (150.0 * Math.sin(x / 12.0 * PI) + 300.0 * Math.sin(x / 30.0 * PI)) * 2.0 / 3.0;
  return ret;
}

/**
 * GCJ-02 to WGS-84 coordinate transformation.
 * @param lng GCJ-02 Longitude
 * @param lat GCJ-02 Latitude
 * @returns [lng, lat] in WGS-84
 */
export const gcj02ToWgs84 = (lng: number, lat: number): [number, number] => {
  if (outOfChina(lng, lat)) {
    return [lng, lat];
  }
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = lat / 180.0 * PI;
  let magic = Math.sin(radLat);
  magic = 1 - ee * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / ((a * (1 - ee)) / (magic * sqrtMagic) * PI);
  dLng = (dLng * 180.0) / (a / sqrtMagic * Math.cos(radLat) * PI);
  const mglat = lat + dLat;
  const mglng = lng + dLng;
  return [lng * 2 - mglng, lat * 2 - mglat];
};

/**
 * Recursively process GeoJSON coordinates to apply GCJ-02 correction.
 */
export const correctGeoJSON = (coordinates: any): any => {
  if (typeof coordinates[0] === 'number') {
    return gcj02ToWgs84(coordinates[0], coordinates[1]);
  }
  return coordinates.map((coord: any) => correctGeoJSON(coord));
};

/**
 * Calculates a rough centroid for a GeoJSON geometry.
 */
export const getGeoJSONCentroid = (geometry: any): GeoPoint => {
    let polygon = [];
    
    if (geometry.type === 'Polygon') {
        polygon = geometry.coordinates[0]; // Exterior ring
    } else if (geometry.type === 'MultiPolygon') {
        let maxLen = 0;
        geometry.coordinates.forEach((poly: any[]) => {
             if (poly[0].length > maxLen) {
                 maxLen = poly[0].length;
                 polygon = poly[0];
             }
        });
    }

    if (!polygon || polygon.length === 0) return { lng: 0, lat: 0 };

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    
    for (let i = 0; i < polygon.length; i++) {
        const pt = polygon[i];
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
    }
    
    return {
        lng: (minX + maxX) / 2,
        lat: (minY + maxY) / 2
    };
};

/**
 * Standard Spherical conversion for placing markers.
 * Aligned with Three.js SphereGeometry texture mapping.
 * 0 longitude is at the center of the texture (PI radians).
 */
export const latLngToVector3 = (lat: number, lng: number, radius: number) => {
  // phi: 0 at North Pole (+Y), PI at South Pole (-Y)
  const phi = (90 - lat) * (Math.PI / 180);
  // theta: 0 at -180 longitude, PI at 0 longitude, 2*PI at 180 longitude
  const theta = (lng + 180) * (Math.PI / 180);
  
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  
  return { x, y, z };
}

/**
 * Chaikin's Smoothing Algorithm for 2D points.
 */
const smoothPath = (points: number[][], iterations: number = 3): number[][] => {
  if (points.length < 3) return points;
  
  let currentPoints = points;
  
  for(let iter=0; iter<iterations; iter++) {
    const newPoints: number[][] = [];
    newPoints.push(currentPoints[0]);
    
    for(let i=0; i<currentPoints.length-1; i++) {
        const p0 = currentPoints[i];
        const p1 = currentPoints[i+1];
        
        const q0 = [
            0.75 * p0[0] + 0.25 * p1[0],
            0.75 * p0[1] + 0.25 * p1[1]
        ];
        const q1 = [
            0.25 * p0[0] + 0.75 * p1[0],
            0.25 * p0[1] + 0.75 * p1[1]
        ];
        
        newPoints.push(q0);
        newPoints.push(q1);
    }
    
    newPoints.push(currentPoints[currentPoints.length-1]);
    currentPoints = newPoints;
  }
  
  return currentPoints;
}

/**
 * Generates geometry attributes for a vertical wall following the GeoJSON paths.
 */
export const buildWallAttributes = (geometry: any, radius: number, height: number) => {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  
  let vertexIndex = 0;

  const addWallSegment = (p1: number[], p2: number[]) => {
      const v1 = latLngToVector3(p1[1], p1[0], radius); 
      const v2 = latLngToVector3(p2[1], p2[0], radius); 
      const v3 = latLngToVector3(p1[1], p1[0], radius + height); 
      const v4 = latLngToVector3(p2[1], p2[0], radius + height); 

      positions.push(v1.x, v1.y, v1.z); 
      positions.push(v2.x, v2.y, v2.z); 
      positions.push(v3.x, v3.y, v3.z); 
      positions.push(v4.x, v4.y, v4.z); 

      uvs.push(0, 0);
      uvs.push(1, 0);
      uvs.push(0, 1);
      uvs.push(1, 1);

      indices.push(vertexIndex, vertexIndex + 1, vertexIndex + 2);
      indices.push(vertexIndex + 2, vertexIndex + 1, vertexIndex + 3);
      
      vertexIndex += 4;
  };

  const processPolygon = (polygon: any[][]) => {
      polygon.forEach(ring => {
          const smoothed = smoothPath(ring, 1);
          for (let i = 0; i < smoothed.length - 1; i++) {
              addWallSegment(smoothed[i], smoothed[i+1]);
          }
      });
  };

  if (geometry.type === 'Polygon') {
      processPolygon(geometry.coordinates);
  } else if (geometry.type === 'MultiPolygon') {
      geometry.coordinates.forEach((poly: any[][]) => processPolygon(poly));
  }

  return { positions, uvs, indices };
};
