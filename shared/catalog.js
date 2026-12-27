/**
 * Catalogue partagé entre le serveur local et l'interface.
 * Les clés de format sont les extensions de fichier (en minuscules).
 */
export const MATERIALS = {
  argile: {
    label: 'Argile',
    color: '#E87549',
    roughness: 0.5,
    metalness: 0.04,
    stageA: '#FCEEE6',
    stageB: '#F2DCCF',
    accent: '#B94F26',
  },
  celadon: {
    label: 'Céladon',
    color: '#79B49D',
    roughness: 0.48,
    metalness: 0.04,
    stageA: '#EAF4EF',
    stageB: '#D5E8DE',
    accent: '#397B65',
  },
  ambre: {
    label: 'Ambre',
    color: '#E1AC4F',
    roughness: 0.34,
    metalness: 0.34,
    stageA: '#FAF2E2',
    stageB: '#EFE0C4',
    accent: '#94671A',
  },
  givre: {
    label: 'Givre',
    color: '#8FB8DA',
    roughness: 0.26,
    metalness: 0.14,
    stageA: '#ECF3F9',
    stageB: '#D7E5F1',
    accent: '#3C7098',
  },
  ivoire: {
    label: 'Ivoire',
    color: '#EAE1D3',
    roughness: 0.52,
    metalness: 0.03,
    stageA: '#F5F2EC',
    stageB: '#E7E1D7',
    accent: '#6A6053',
  },
};

export const FORMATS = {
  stl: {
    label: 'STL',
    longLabel: 'Stéréolithographie',
    material: 'argile',
    mime: 'model/stl',
  },
  obj: {
    label: 'OBJ',
    longLabel: 'Wavefront OBJ',
    material: 'givre',
    mime: 'text/plain; charset=utf-8',
  },
  '3mf': {
    label: '3MF',
    longLabel: '3D Manufacturing Format',
    material: 'ambre',
    mime: 'model/3mf',
  },
  ply: {
    label: 'PLY',
    longLabel: 'Polygon File Format',
    material: 'celadon',
    mime: 'application/octet-stream',
  },
  glb: {
    label: 'GLB',
    longLabel: 'glTF binaire',
    material: 'ivoire',
    mime: 'model/gltf-binary',
  },
  gltf: {
    label: 'GLTF',
    longLabel: 'glTF JSON',
    material: 'ivoire',
    mime: 'model/gltf+json',
  },
};

export const SUPPORTED_EXTENSIONS = Object.keys(FORMATS);
export const ACCEPTED_ATTRIBUTE = SUPPORTED_EXTENSIONS.map((e) => `.${e}`).join(',');

export const PROJECT_COLORS = {
  argile: { label: 'Argile', value: '#E36F45' },
  ambre: { label: 'Ambre', value: '#D6A13F' },
  celadon: { label: 'Céladon', value: '#4F9C84' },
  givre: { label: 'Givre', value: '#5B8FB9' },
  iris: { label: 'Iris', value: '#7B72CE' },
  rose: { label: 'Rose', value: '#C96787' },
  graphite: { label: 'Graphite', value: '#5A676B' },
};

export const APP_NAME = 'Atelier 3D';
export const APP_VERSION = '1.0.0';

/**
 * Garde-fous pour les bibliothèques contenant de très gros fichiers :
 * les vignettes ne sont pas précalculées au-delà de cette taille, et
 * l’aperçu 3D interactif est refusé avec un message explicite au-delà.
 */
export const THUMBNAIL_MAX_BYTES = 30 * 1024 * 1024;
export const VIEWER_MAX_BYTES = 300 * 1024 * 1024;
