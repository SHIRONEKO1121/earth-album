
export const URLS = {
  // Use Blue Marble texture
  EARTH_TEXTURE: "/assets/earth-blue-marble.jpg",

  // Added missing noise texture for the aurora shader effect
  AURORA_NOISE_TEXTURE: "/assets/aurora-noise.png",

  // World Map: High reliability GeoJSON source
  WORLD_GEOJSON: "/assets/countries.geojson",

  // China Map: Official DataV source
  CHINA_GEOJSON: "/assets/china.geojson",

  PLACEHOLDER_IMAGE: "https://picsum.photos/200/200"
};

export const CONFIG = {
  GLOBE_RADIUS: 100,
  CAMERA_Z: 250,
  ROTATION_SPEED: 0.2, // Reduced from 0.8 to 0.4 (cut by half)
  FLY_DURATION: 2000, // ms
  MIN_ZOOM: 135,       // Stricter minimum zoom (closer to globe)
  MAX_ZOOM: 350,       // Stricter maximum zoom (further from globe)
  STAR_COUNT: 4000,
  SATELLITE_COUNT: 5,   // Reduced from 12 to 5 for realism
};