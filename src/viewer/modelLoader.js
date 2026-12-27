/**
 * Chargement, analyse et normalisation des modèles 3D.
 * Le même pipeline alimente la visionneuse interactive et les vignettes.
 */
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIALS } from '../../shared/catalog.js';

const TARGET_SIZE = 2.2;
const Z_UP_FORMATS = new Set(['stl', 'obj', '3mf', 'ply']);

export async function fetchModelBuffer(file, signal) {
  let response;
  try {
    response = await fetch(`/api/files/${encodeURIComponent(file.id)}/content?v=${file.mtime}`, { signal });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error('Impossible de contacter le serveur local pour charger ce fichier.');
  }
  if (!response.ok) {
    let message = 'Impossible de charger le fichier.';
    try {
      const payload = await response.json();
      if (payload?.error) message = payload.error;
    } catch { /* réponse non JSON */ }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return response.arrayBuffer();
}

function decodeText(buffer) {
  return new TextDecoder('utf-8').decode(buffer);
}

async function parseModelFile(file, buffer) {
  const ext = String(file.ext || '').toLowerCase();
  const fail = (err) => {
    console.warn(`[Atelier 3D] Analyse impossible pour ${file.name}`, err);
    throw new Error('Impossible d’analyser ce modèle. Le fichier est peut-être corrompu ou utilise une variante non prise en charge.');
  };

  if (ext === 'stl') {
    let root;
    try {
      const geometry = new STLLoader().parse(buffer);
      const position = geometry.getAttribute('position');
      if (!position || position.count < 3) throw new Error('Géométrie vide');
      let finalGeometry = geometry;
      const triangleCount = position.count / 3;
      // Les STL ne partagent pas leurs sommets : on lisse les courbes tout en
      // conservant les arêtes vives grâce à un angle de cassure.
      if (triangleCount <= 180_000) {
        try {
          finalGeometry = toCreasedNormals(geometry, THREE.MathUtils.degToRad(52));
          geometry.dispose();
        } catch (err) {
          console.warn('[Atelier 3D] Lissage STL ignoré', err);
          finalGeometry = geometry;
        }
      }
      if (!finalGeometry.getAttribute('normal')) finalGeometry.computeVertexNormals();
      root = new THREE.Mesh(finalGeometry, new THREE.MeshBasicMaterial());
    } catch (err) { fail(err); }
    return { root, ext };
  }

  if (ext === 'obj') {
    let root;
    try {
      root = new OBJLoader().parse(decodeText(buffer));
      if (!root) throw new Error('Objet vide');
    } catch (err) { fail(err); }
    return { root, ext };
  }

  if (ext === '3mf') {
    let root;
    try {
      root = new ThreeMFLoader().parse(buffer);
      if (!root) throw new Error('Objet vide');
    } catch (err) { fail(err); }
    return { root, ext };
  }

  if (ext === 'ply') {
    let root;
    try {
      const geometry = new PLYLoader().parse(buffer);
      const position = geometry.getAttribute('position');
      if (!position || position.count === 0) throw new Error('Géométrie vide');
      if (geometry.index) {
        if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
        root = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
      } else {
        // Nuage de points sans faces
        root = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.02 }));
        root.userData.isPointCloud = true;
      }
    } catch (err) { fail(err); }
    return { root, ext };
  }

  if (ext === 'glb' || ext === 'gltf') {
    let root;
    try {
      const loader = new GLTFLoader();
      const gltf = ext === 'glb'
        ? await loader.parseAsync(buffer, '')
        : await loader.parseAsync(decodeText(buffer), '');
      root = gltf.scene || gltf.scenes?.[0];
      if (!root) throw new Error('Scène vide');
    } catch (err) { fail(err); }
    return { root, ext };
  }

  throw new Error('Format de fichier non pris en charge.');
}

function disposeOldMaterial(material) {
  if (!material) return;
  for (const value of Object.values(material)) {
    if (value && value.isTexture) {
      try { value.dispose(); } catch { /* ignore */ }
    }
  }
  try { material.dispose?.(); } catch { /* ignore */ }
}

function geometryStats(root) {
  let triangles = 0;
  let points = 0;
  let meshes = 0;
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (object.isMesh) {
      meshes++;
      const geometry = object.geometry;
      if (!geometry?.getAttribute) return;
      const position = geometry.getAttribute('position');
      if (!position) return;
      if (geometry.index) triangles += Math.floor(geometry.index.count / 3);
      else if (object.userData.isPointCloud) points += position.count;
      else triangles += Math.floor(position.count / 3);
    } else if (object.isPoints) {
      points += object.geometry?.getAttribute?.('position')?.count || 0;
    }
  });
  return { triangles, points, meshes };
}

/**
 * Applique la matière d’aperçu, oriente le modèle (Y vers le haut), le centre
 * et le met à l’échelle pour un cadrage constant dans la visionneuse.
 */
export function buildPreviewModel(root, ext, materialKey = 'argile') {
  const materialName = MATERIALS[materialKey] ? materialKey : 'argile';
  const materialInfo = MATERIALS[materialName];
  const flatShading = ext === '3mf';
  const previewMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(materialInfo.color),
    roughness: materialInfo.roughness,
    metalness: materialInfo.metalness,
    side: THREE.DoubleSide,
    flatShading,
    envMapIntensity: 0.85,
  });
  previewMaterial.shadowSide = THREE.DoubleSide;
  let pointsMaterial = null;

  const oldMaterials = new Set();
  root.traverse((object) => {
    if (object.isMesh) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const m of materials) if (m) oldMaterials.add(m);
      if (object.geometry && !object.geometry.getAttribute('normal') && !flatShading) {
        object.geometry.computeVertexNormals();
      }
      object.material = previewMaterial;
      object.castShadow = true;
      object.receiveShadow = false;
    } else if (object.isPoints) {
      if (object.material) oldMaterials.add(object.material);
      pointsMaterial = new THREE.PointsMaterial({
        color: new THREE.Color(materialInfo.color),
        size: 0.022,
        sizeAttenuation: true,
      });
      object.material = pointsMaterial;
    }
  });
  for (const material of oldMaterials) disposeOldMaterial(material);

  const wrapper = new THREE.Group();
  const orientation = new THREE.Group();
  if (Z_UP_FORMATS.has(ext)) orientation.rotation.x = -Math.PI / 2;
  orientation.add(root);
  wrapper.add(orientation);
  wrapper.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(wrapper);
  if (rawBox.isEmpty()) {
    previewMaterial.dispose();
    pointsMaterial?.dispose();
    throw new Error('Ce modèle ne contient aucune géométrie exploitable.');
  }
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z);
  if (!Number.isFinite(maxDim) || maxDim <= 0) {
    previewMaterial.dispose();
    pointsMaterial?.dispose();
    throw new Error('Ce modèle ne contient aucune géométrie exploitable.');
  }

  // Recentre dans le repère orienté, puis met à l’échelle.
  orientation.position.set(-rawCenter.x, -rawCenter.y, -rawCenter.z);
  const normalizer = new THREE.Group();
  const scale = TARGET_SIZE / maxDim;
  normalizer.scale.setScalar(scale);
  normalizer.add(wrapper);
  normalizer.updateMatrixWorld(true);

  const normalizedBox = new THREE.Box3().setFromObject(normalizer);
  const sphere = normalizedBox.getBoundingSphere(new THREE.Sphere());
  const stats = geometryStats(root);
  const group = normalizer;

  const model = {
    group,
    material: previewMaterial,
    dims: { width: rawSize.x, depth: rawSize.z, height: rawSize.y },
    triangles: stats.triangles,
    points: stats.points,
    meshes: stats.meshes,
    boundingRadius: Math.max(sphere.radius, 0.01),
    groundY: normalizedBox.min.y,
    setMaterial(key) {
      const info = MATERIALS[key] || MATERIALS.argile;
      previewMaterial.color.set(info.color);
      previewMaterial.roughness = info.roughness;
      previewMaterial.metalness = info.metalness;
      previewMaterial.needsUpdate = true;
      if (pointsMaterial) {
        pointsMaterial.color.set(info.color);
        pointsMaterial.needsUpdate = true;
      }
    },
    setWireframe(enabled) {
      previewMaterial.wireframe = Boolean(enabled);
      previewMaterial.needsUpdate = true;
    },
    dispose() {
      group.traverse((object) => {
        if (object.geometry) {
          try { object.geometry.dispose(); } catch { /* ignore */ }
        }
      });
      previewMaterial.dispose();
      pointsMaterial?.dispose();
    },
  };
  return model;
}

/**
 * Charge un fichier 3D et retourne un modèle prêt à afficher.
 * @param {{id:string, ext:string, mtime:number}} file
 * @param {string} materialKey
 * @param {{signal?: AbortSignal}} options
 */
export async function loadPreparedModel(file, materialKey = 'argile', { signal } = {}) {
  const buffer = await fetchModelBuffer(file, signal);
  if (signal?.aborted) {
    throw new DOMException('Chargement annulé', 'AbortError');
  }
  const parsed = await parseModelFile(file, buffer);
  if (signal?.aborted) {
    throw new DOMException('Chargement annulé', 'AbortError');
  }
  return buildPreviewModel(parsed.root, parsed.ext, materialKey);
}
