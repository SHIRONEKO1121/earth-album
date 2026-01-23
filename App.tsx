import React, { useEffect, useRef, useState, useCallback } from 'react';
// @ts-ignore
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LeftPanel } from './components/UIPanels';
import { URLS, CONFIG } from './constants';
import { correctGeoJSON, latLngToVector3, getGeoJSONCentroid, buildWallAttributes } from './utils/geoUtils';
import { GeoJSONCollection, TravelLocation } from './types';
import { initDB, savePhoto, getAllPhotos, deletePhoto, StoredPhoto } from './utils/db';
import { compressImage } from './utils/image';

interface ThreeState {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
}

interface PhotoData {
  mesh: THREE.Mesh;
  basePosition: THREE.Vector3;
  normal: THREE.Vector3;
  phase: number;
  speed: number;
  imageUrl: string;
  locationId: string;
  dbId?: string;
  storagePath?: string;
}

interface SatelliteData {
  mesh: THREE.Group;
  orbitRadius: number;
  orbitSpeed: number;
  phi: number;
  theta: number;
}

const PHOTO_FRAGMENT_SHADER = `
  varying vec2 vUv;
  uniform sampler2D map;
  uniform float aspect;
  float sdRoundedRect(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }
  void main() {
    vec2 p = vUv - 0.5;
    vec2 b = vec2(0.5, 0.5);
    vec2 p_scaled = vec2(p.x * aspect, p.y);
    vec2 b_scaled = vec2(0.5 * aspect, 0.5);
    float radius = 0.08; 
    float d = sdRoundedRect(p_scaled, b_scaled, radius);
    float alpha = 1.0 - smoothstep(-0.005, 0.005, d);
    if (alpha < 0.01) discard;
    vec4 texColor = texture2D(map, vUv);
    float border = smoothstep(0.0, -0.01, d) * smoothstep(-0.02, -0.01, d);
    vec3 color = mix(texColor.rgb, vec3(1.0), border * 0.15);
    gl_FragColor = vec4(color, alpha);
  }
`;

const EARTH_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPosition;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const AURORA_FRAGMENT_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPosition;
  uniform float time;
  uniform sampler2D noiseMap;
  void main() {
    vec3 pos = normalize(vWorldPosition);
    float lat = abs(pos.y); 
    float mask = smoothstep(0.55, 0.75, lat) * (1.0 - smoothstep(0.92, 0.98, lat));
    if (mask < 0.001) discard;
    float t = time * 0.1;
    float angle = atan(pos.z, pos.x);
    float h = clamp((lat - 0.55) / (0.95 - 0.55), 0.0, 1.0);
    vec2 curtainUv = vec2(angle * 4.0 + sin(angle * 2.0 + t) * 0.5, h * 0.1 - t * 0.4);
    vec4 noise = texture2D(noiseMap, curtainUv);
    float intensity = pow(noise.r, 2.5) * 4.0 * mask;
    float shimmer = sin(angle * 50.0 + t * 5.0) * 0.5 + 0.5;
    intensity *= (0.8 + 0.2 * shimmer);
    vec3 colorGreen = vec3(0.1, 1.0, 0.4); 
    vec3 colorPurple = vec3(0.5, 0.2, 1.0);
    vec3 colorPink = vec3(1.0, 0.2, 0.8);
    vec3 finalColor = h < 0.4 ? mix(colorGreen, colorPurple, h / 0.4) : mix(colorPurple, colorPink, (h - 0.4) / 0.6);
    finalColor *= intensity;
    float bloom = pow(intensity, 3.0) * 0.5;
    gl_FragColor = vec4(finalColor + bloom * colorPink, intensity * 0.7);
  }
`;

const EARTH_FRAGMENT_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  uniform sampler2D map;
  uniform vec3 sunDirection;
  void main() {
    vec4 tex = texture2D(map, vUv);
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float diffuse = max(dot(normal, normalize(sunDirection)), 0.0);
    float rim = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);
    vec3 rimColor = vec3(0.4, 0.6, 1.0) * rim * diffuse;
    gl_FragColor = vec4(tex.rgb * (diffuse + 0.35) + rimColor * 0.5, 1.0);
  }
`;

const ATMOSPHERE_VERTEX_SHADER = `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  uniform vec3 sunDirection;
  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float intensity = pow(0.7 - dot(normal, viewDir), 4.0);
    float diffuse = max(dot(normal, normalize(sunDirection)), 0.0);
    gl_FragColor = vec4(vec3(0.3, 0.6, 1.0), intensity * diffuse * 0.8);
  }
`;

const WALL_FRAGMENT_SHADER = `
  varying vec2 vUv;
  uniform vec3 color;
  uniform float time;
  void main() {
    float h = vUv.y;
    float alpha = pow(1.0 - h, 2.0); 
    float scan = smoothstep(0.4, 0.5, 0.5 + 0.5 * sin(h * 10.0 - time * 4.0));
    gl_FragColor = vec4(color, alpha * 0.7 * (0.5 + 0.5 * scan));
  }
`;

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const threeRef = useRef<ThreeState | null>(null);
  const highlightRef = useRef<THREE.Mesh | null>(null);
  const auroraMeshRef = useRef<THREE.Mesh | null>(null);
  const starFieldRef = useRef<THREE.Points | null>(null);
  const userPhotosRef = useRef<PhotoData[]>([]);
  const satellitesRef = useRef<SatelliteData[]>([]);
  const inactivityTimerRef = useRef<number | null>(null);

  const [locations, setLocations] = useState<TravelLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [isAutoRotate, setIsAutoRotate] = useState(true);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<TravelLocation | null>(null);
  const [photoDescriptions, setPhotoDescriptions] = useState<Record<string, string>>({});
  const [debugInfo, setDebugInfo] = useState<string>('INITIATING_SYSTEM_SYNC');


  const isFlyingRef = useRef(false);
  const targetPosRef = useRef<THREE.Vector3 | null>(null);
  const targetZoomDistanceRef = useRef<number>(CONFIG.CAMERA_Z);
  const isAutoRotateRef = useRef<boolean>(true);
  const selectedImageRef = useRef<string | null>(null);
  const selectedLocationRef = useRef<TravelLocation | null>(null);

  useEffect(() => { isAutoRotateRef.current = isAutoRotate; }, [isAutoRotate]);
  useEffect(() => { selectedImageRef.current = selectedImage; }, [selectedImage]);
  useEffect(() => { selectedLocationRef.current = selectedLocation; }, [selectedLocation]);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) window.clearTimeout(inactivityTimerRef.current);
    inactivityTimerRef.current = window.setTimeout(() => { if (!selectedImageRef.current) handleSelect(null); }, 15000);
  }, []);

  const createStarfield = () => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(CONFIG.STAR_COUNT * 3);
    const colors = new Float32Array(CONFIG.STAR_COUNT * 3);
    for (let i = 0; i < CONFIG.STAR_COUNT; i++) {
      const r = 800 + Math.random() * 400;
      const theta = 2 * Math.PI * Math.random();
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
      const intensity = 0.5 + Math.random() * 0.5;
      colors[i * 3] = intensity;
      colors[i * 3 + 1] = intensity;
      colors[i * 3 + 2] = intensity;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.5, vertexColors: true, transparent: true, opacity: 0.8 }));
  };

  const createSatellite = () => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.9, roughness: 0.2, emissive: 0x443300, emissiveIntensity: 0.2 }));
    body.rotation.x = Math.PI / 2; group.add(body);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.2, 32, 32, 0, Math.PI * 2, 0, Math.PI / 4), new THREE.MeshStandardMaterial({ color: 0xeeeeee, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide }));
    dish.position.z = 1.4; dish.rotation.x = -Math.PI / 2; group.add(dish);
    const panels = new THREE.Group();
    const pMat = new THREE.MeshStandardMaterial({ color: 0x001133, metalness: 0.7, roughness: 0.1, emissive: 0x001144, emissiveIntensity: 0.3 });
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.2, 0.05), pMat); w1.position.x = 3.2; panels.add(w1);
    const w2 = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.2, 0.05), pMat); w2.position.x = -3.2; panels.add(w2);
    group.add(panels);
    return { mesh: group, orbitRadius: 125 + Math.random() * 50, orbitSpeed: (0.001 + Math.random() * 0.002), phi: Math.random() * Math.PI, theta: Math.random() * Math.PI * 2 };
  };

  const handleSelect = useCallback((loc: TravelLocation | null) => {
    setSelectedLocation(loc); selectedLocationRef.current = loc;
    if (!threeRef.current) return;
    if (highlightRef.current) { threeRef.current.scene.remove(highlightRef.current); highlightRef.current.geometry.dispose(); highlightRef.current = null; }
    if (!loc) {
      setIsAutoRotate(true); isAutoRotateRef.current = true;
      targetZoomDistanceRef.current = CONFIG.CAMERA_Z;
      if (!isFlyingRef.current) { targetPosRef.current = threeRef.current.camera.position.clone().normalize(); isFlyingRef.current = true; }
      return;
    }
    setIsAutoRotate(false); isAutoRotateRef.current = false; resetInactivityTimer();
    try {
      const { positions, uvs, indices } = buildWallAttributes(loc.geometry, CONFIG.GLOBE_RADIUS, 5);
      const wallGeo = new THREE.BufferGeometry();
      wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      wallGeo.setIndex(indices);
      highlightRef.current = new THREE.Mesh(wallGeo, new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: WALL_FRAGMENT_SHADER, uniforms: { color: { value: new THREE.Color(0x22d3ee) }, time: { value: 0 } },
        transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      threeRef.current.scene.add(highlightRef.current);
      const vec = latLngToVector3(loc.coords.lat, loc.coords.lng, CONFIG.GLOBE_RADIUS);
      targetPosRef.current = new THREE.Vector3(vec.x, vec.y, vec.z); targetZoomDistanceRef.current = 160; isFlyingRef.current = true;
    } catch (err) { console.warn(err); }
  }, [resetInactivityTimer]);

  const addPhotoToScene = useCallback((loc: TravelLocation, imageUrl: string, dbId?: string, storagePath?: string) => {
    if (!threeRef.current) return;

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(imageUrl, (tex) => {
      const image = tex.image;
      const aspect = image.width / image.height;
      const size = 12;

      const rawPos = latLngToVector3(
        loc.coords.lat + (Math.random() - 0.5) * 0.4,
        loc.coords.lng + (Math.random() - 0.5) * 0.4,
        CONFIG.GLOBE_RADIUS
      );
      const pos = new THREE.Vector3(rawPos.x, rawPos.y, rawPos.z);
      const normal = pos.clone().normalize();

      const width = aspect >= 1 ? size : size * aspect;
      const height = aspect >= 1 ? size / aspect : size;

      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.ShaderMaterial({
          vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: PHOTO_FRAGMENT_SHADER,
          uniforms: { map: { value: tex }, aspect: { value: aspect } },
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );

      mesh.position.copy(pos).addScaledVector(normal, 9);
      mesh.visible = !selectedLocationRef.current || String(loc.id) === String(selectedLocationRef.current.id);

      if (threeRef.current) {
        threeRef.current.scene.add(mesh);
        userPhotosRef.current.push({
          mesh,
          basePosition: pos,
          normal,
          phase: Math.random() * Math.PI * 2,
          speed: 1 + Math.random(),
          imageUrl,
          locationId: String(loc.id),
          dbId,
          storagePath
        });
      }
    }, undefined, (err) => {
      console.error('Failed to load image texture:', imageUrl, err);
    });
  }, []);

  const handleDeletePhoto = useCallback(async (url: string, locId: string) => {
    const idx = userPhotosRef.current.findIndex(p => p.imageUrl === url && p.locationId === String(locId));
    if (idx === -1) return;
    const photo = userPhotosRef.current[idx];
    if (photo.dbId && photo.storagePath) {
      try {
        await deletePhoto(photo.dbId, photo.storagePath);
      } catch (error) {
        console.error('Delete failed:', error);
        alert('删除失败，请检查网络连接。');
        return;
      }
    }

    if (threeRef.current) threeRef.current.scene.remove(photo.mesh);
    userPhotosRef.current.splice(idx, 1);
    setLocations(prev => prev.map(l => String(l.id) === String(locId) ? { ...l, photoCount: l.photoCount - 1, photos: l.photos.filter(p => p !== url) } : l));
    setPhotoDescriptions(prev => { const n = { ...prev }; delete n[url]; return n; });
    if (selectedLocationRef.current && String(selectedLocationRef.current.id) === String(locId)) {
      setSelectedLocation(prev => prev ? { ...prev, photoCount: prev.photoCount - 1, photos: prev.photos.filter(p => p !== url) } : null);
    }
    if (selectedImageRef.current === url) setSelectedImage(null);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020205);
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 2000); camera.position.z = CONFIG.CAMERA_Z;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio); renderer.setSize(window.innerWidth, window.innerHeight);
    containerRef.current.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = CONFIG.ROTATION_SPEED;
    controls.minDistance = CONFIG.MIN_ZOOM; controls.maxDistance = CONFIG.MAX_ZOOM;
    threeRef.current = { scene, camera, renderer, controls };
    const texLoader = new THREE.TextureLoader(); const sunDir = new THREE.Vector3(50, 40, 30).normalize();
    scene.add(new THREE.AmbientLight(0x404040, 2));
    const dirLight = new THREE.DirectionalLight(0xffffff, 3); dirLight.position.copy(sunDir).multiplyScalar(100); scene.add(dirLight);
    starFieldRef.current = createStarfield(); scene.add(starFieldRef.current);
    for (let i = 0; i < CONFIG.SATELLITE_COUNT; i++) { const sat = createSatellite(); satellitesRef.current.push(sat); scene.add(sat.mesh); }
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(CONFIG.GLOBE_RADIUS, 128, 128), new THREE.ShaderMaterial({ vertexShader: EARTH_VERTEX_SHADER, fragmentShader: EARTH_FRAGMENT_SHADER, uniforms: { map: { value: texLoader.load(URLS.EARTH_TEXTURE) }, sunDirection: { value: sunDir } } })));
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(CONFIG.GLOBE_RADIUS * 1.02, 128, 128), new THREE.ShaderMaterial({ vertexShader: ATMOSPHERE_VERTEX_SHADER, fragmentShader: ATMOSPHERE_FRAGMENT_SHADER, uniforms: { sunDirection: { value: sunDir } }, transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending })));
    const noise = texLoader.load(URLS.AURORA_NOISE_TEXTURE); noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    auroraMeshRef.current = new THREE.Mesh(new THREE.SphereGeometry(CONFIG.GLOBE_RADIUS * 1.12, 128, 64), new THREE.ShaderMaterial({ vertexShader: EARTH_VERTEX_SHADER, fragmentShader: AURORA_FRAGMENT_SHADER, uniforms: { time: { value: 0 }, noiseMap: { value: noise } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    scene.add(auroraMeshRef.current);

    const clock = new THREE.Clock(); const ray = new THREE.Raycaster();
    const animate = () => {
      requestAnimationFrame(animate); const t = clock.getElapsedTime();
      if (!threeRef.current) return;
      const { controls, camera } = threeRef.current;
      controls.autoRotate = isAutoRotateRef.current && !isFlyingRef.current; controls.update();
      if (auroraMeshRef.current) (auroraMeshRef.current.material as any).uniforms.time.value = t;
      if (starFieldRef.current) starFieldRef.current.rotation.y = t * 0.005;
      satellitesRef.current.forEach(sat => {
        sat.theta += sat.orbitSpeed;
        sat.mesh.position.set(sat.orbitRadius * Math.sin(sat.phi) * Math.cos(sat.theta), sat.orbitRadius * Math.cos(sat.phi), sat.orbitRadius * Math.sin(sat.phi) * Math.sin(sat.theta));
        sat.mesh.lookAt(0, 0, 0); sat.mesh.rotateZ(Math.sin(t * 0.5) * 0.05);
      });
      if (isFlyingRef.current && targetPosRef.current) { const d = targetPosRef.current.clone().normalize().multiplyScalar(targetZoomDistanceRef.current); camera.position.lerp(d, 0.05); camera.lookAt(0, 0, 0); if (camera.position.distanceTo(d) < 0.5) isFlyingRef.current = false; }
      userPhotosRef.current.forEach(p => { if (!p.mesh.visible) return; p.mesh.position.copy(p.basePosition).addScaledVector(p.normal, 9 + Math.sin(t * p.speed + p.phase) * 1.5); p.mesh.lookAt(camera.position); });
      if (highlightRef.current) (highlightRef.current.material as any).uniforms.time.value = t;
      threeRef.current.renderer.render(scene, camera);
    };
    animate();
    const click = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('.glass-panel') || (e.target as HTMLElement).closest('button')) return;
      ray.setFromCamera(new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1), threeRef.current!.camera);
      const hits = ray.intersectObjects(userPhotosRef.current.filter(p => p.mesh.visible).map(p => p.mesh));
      if (hits.length > 0) { const d = userPhotosRef.current.find(p => p.mesh === hits[0].object); if (d) { setSelectedImage(d.imageUrl); setIsAutoRotate(false); isAutoRotateRef.current = false; } }
    };
    window.addEventListener('pointerdown', click);
    window.addEventListener('resize', () => { if (!threeRef.current) return; threeRef.current.camera.aspect = window.innerWidth / window.innerHeight; threeRef.current.camera.updateProjectionMatrix(); threeRef.current.renderer.setSize(window.innerWidth, window.innerHeight); });
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setLoadProgress(5);
      console.log('🔄 Syncing with global servers...');

      try {
        await initDB();
        setLoadProgress(20);
        const stored = await getAllPhotos();
        setLoadProgress(40);
        setDebugInfo(`SYNC_COMPLETE: Found ${stored.length} footprints`);
        console.log(`✅ Firebase: Fetched ${stored.length} footprints.`);
        if (stored.length > 0) {
          console.log('Sample data from cloud:', {
            id: stored[0].id,
            location: stored[0].locationId,
            timestamp: new Date(stored[0].timestamp).toLocaleString()
          });
        }

        const [w, c] = await Promise.all([
          fetch(URLS.WORLD_GEOJSON).then(r => {
            if (!r.ok) throw new Error(`${r.status} ${r.statusText} on ${URLS.WORLD_GEOJSON}`);
            return r.json();
          }),
          fetch(URLS.CHINA_GEOJSON).then(r => {
            if (!r.ok) throw new Error(`${r.status} ${r.statusText} on ${URLS.CHINA_GEOJSON}`);
            return r.json();
          })
        ]);

        console.log('✅ Sector data loaded (World & China).');
        const list: TravelLocation[] = [];
        const descs: Record<string, string> = {};

        w.features.forEach((f: any) => {
          const name = f.properties.name || f.properties.NAME || f.properties.name_long || 'Unknown';
          const up = stored.filter(p => String(p.locationId) === String(name));
          const urls: string[] = [];
          up.forEach(p => { urls.push(p.url); descs[p.url] = p.note; });
          list.push({ id: name, name, coords: getGeoJSONCentroid(f.geometry), geometry: f.geometry, category: 'WORLD', photoCount: urls.length, photos: urls, isAuroraZone: Math.abs(getGeoJSONCentroid(f.geometry).lat) > 55 });
        });
        setLoadProgress(60);

        c.features.forEach((f: any) => {
          f.geometry.coordinates = correctGeoJSON(f.geometry.coordinates);
          const adcode = String(f.properties.adcode || f.properties.name);
          const name = f.properties.name || adcode;
          const up = stored.filter(p => String(p.locationId) === String(adcode));
          const urls: string[] = [];
          up.forEach(p => { urls.push(p.url); descs[p.url] = p.note; });
          list.push({ id: adcode, name, coords: getGeoJSONCentroid(f.geometry), geometry: f.geometry, category: 'CHN', photoCount: urls.length, photos: urls });
        });
        setLoadProgress(80);

        // Debug: Check if any stored photos are missing their locations in the list
        if (stored.length > 0) {
          const matchedIds = new Set(list.map(l => String(l.id)));
          const missing = stored.filter(p => !matchedIds.has(String(p.locationId)));
          if (missing.length > 0) {
            console.warn(`⚠️ Warning: ${missing.length} photos have locationIds that don't match any GeoJSON sectors.`, missing.slice(0, 3).map(p => p.locationId));
          }
        }

        setPhotoDescriptions(descs);
        setLocations(list);
        setLoadProgress(90);

        const ready = setInterval(() => {
          if (threeRef.current) {
            list.forEach(l => {
              const up = stored.filter(p => String(p.locationId) === String(l.id));
              l.photos.forEach(u => {
                const sp = up.find(p => p.url === u);
                addPhotoToScene(l, u, sp?.id, sp?.storagePath);
              });
            });
            setLoadProgress(100);
            setTimeout(() => setLoading(false), 500);
            clearInterval(ready);
          }
        }, 100);
      } catch (err: any) {
        console.error("❌ Initialization Failed:", err);
        alert(`系统初始化失败: ${err.message}\n请检查 Firebase 环境配置与网络。`);
        setLoading(false);
      }
    };
    load();
  }, [addPhotoToScene]);

  const handleUpload = async (locId: string, file: File, note: string) => {
    const loc = locations.find(l => String(l.id) === String(locId));
    if (!loc) return;

    try {
      const compressedFile = await compressImage(file, {
        maxWidth: 2048,
        maxHeight: 2048,
        quality: 0.8,
        maxFileSize: 5 * 1024 * 1024
      });

      const savedPhoto = await savePhoto({ locationId: String(locId), file: compressedFile, note });
      const url = savedPhoto.url;

      setPhotoDescriptions(prev => ({ ...prev, [url]: note }));
      setLocations(prev => prev.map(l => String(l.id) === String(locId) ? { ...l, photoCount: l.photoCount + 1, photos: [url, ...l.photos] } : l));
      addPhotoToScene(loc, url, savedPhoto.id, savedPhoto.storagePath);
      setSelectedImage(url);
    } catch (error: any) {
      console.error('Upload failed:', error);
      alert(error.message || '上传失败，请稍后重试');
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-screen bg-black overflow-hidden">
      {loading && (
        <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-black transition-opacity duration-1000">
          <div className="w-full max-w-sm px-8">
            <div className="flex justify-between items-end mb-4">
              <div className="flex flex-col">
                <span className="text-cyan-400 font-orbitron text-[10px] tracking-[0.3em] font-bold uppercase opacity-80">System_Initializing</span>
                <span className="text-white/20 font-mono text-[8px] uppercase tracking-widest mt-1">{debugInfo}</span>
              </div>
              <span className="text-cyan-400 font-orbitron text-sm font-bold tracking-widest">{loadProgress}%</span>
            </div>

            {/* Cyberpunk Progress Bar */}
            <div className="relative h-2 w-full bg-cyan-500/10 rounded-full overflow-hidden border border-cyan-500/20 shadow-[0_0_15px_rgba(34,211,238,0.1)]">
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-600 to-cyan-400 transition-all duration-500 ease-out flex items-center justify-end"
                style={{ width: `${loadProgress}%` }}
              >
                <div className="w-2 h-2 bg-white rounded-full shadow-[0_0_10px_#fff]" />
              </div>

              {/* Scanline Effect */}
              <div className="absolute inset-0 skew-x-[-20deg] flex gap-2 opacity-20">
                {Array.from({ length: 20 }).map((_, i) => (
                  <div key={i} className="h-full w-px bg-white/20" />
                ))}
              </div>
            </div>

            <div className="mt-6 flex justify-center">
              <div className="flex gap-4">
                <div className="w-1 h-1 rounded-full bg-cyan-500 animate-pulse" />
                <div className="w-1 h-1 rounded-full bg-cyan-500 animate-pulse delay-75" />
                <div className="w-1 h-1 rounded-full bg-cyan-500 animate-pulse delay-150" />
              </div>
            </div>
          </div>
        </div>
      )}
      <LeftPanel
        locations={locations}
        onSelect={handleSelect}
        onSearch={() => { }}
        onUpload={handleUpload}
        onDeletePhoto={handleDeletePhoto}
        onViewImage={setSelectedImage}
        loading={loading}
        selectedImage={selectedImage}
        onCloseImage={() => setSelectedImage(null)}
        selectedLocation={selectedLocation}
        isAutoRotate={isAutoRotate}
        onToggleRotate={() => setIsAutoRotate(!isAutoRotate)}
        photoDescriptions={photoDescriptions}
      />
    </div>
  );
};