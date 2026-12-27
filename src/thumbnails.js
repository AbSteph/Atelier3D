/**
 * Vignettes : rendu hors écran avec Three.js, mise en file d’attente et
 * mise en cache côté serveur (PNG indexé par fichier + date de modification).
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadPreparedModel } from './viewer/modelLoader.js';
import { FORMATS, THUMBNAIL_MAX_BYTES } from '../shared/catalog.js';

const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 320;

class ThumbnailRenderer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = THUMB_WIDTH;
    this.canvas.height = THUMB_HEIGHT;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.8;

    this.scene.add(new THREE.HemisphereLight(0xfff5ea, 0x5a4a3c, 1.25));

    const key = new THREE.DirectionalLight(0xfff1df, 3.0);
    key.position.set(3.1, 5.4, 4.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -3;
    key.shadow.camera.right = 3;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 16;
    key.shadow.radius = 5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xb7d3ff, 1.2);
    fill.position.set(-4, 2.4, -2.2);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffc09d, 1.1);
    rim.position.set(0.4, 3.2, -4.2);
    this.scene.add(rim);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShadowMaterial({ opacity: 0.24, color: 0x3a2c20 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.ground.visible = false;
    this.scene.add(this.ground);

    this.camera = new THREE.PerspectiveCamera(30, THUMB_WIDTH / THUMB_HEIGHT, 0.05, 100);
  }

  async render(file, materialKey) {
    const model = await loadPreparedModel(file, materialKey);
    this.scene.add(model.group);
    this.ground.visible = true;
    this.ground.position.y = model.groundY - 0.004;

    const { dims, boundingRadius } = model;
    const flatness = dims.height / Math.max(dims.width, dims.depth, 0.0001);
    const direction = flatness < 0.42
      ? new THREE.Vector3(1.08, 1.62, 1.42)
      : new THREE.Vector3(1.36, 0.98, 1.85);
    direction.normalize();
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const fitHeight = boundingRadius / Math.sin(halfFov);
    const fitWidth = boundingRadius / Math.sin(Math.atan(Math.tan(halfFov) * (THUMB_WIDTH / THUMB_HEIGHT)));
    const distance = Math.max(fitHeight, fitWidth) * 1.02;
    this.camera.position.copy(direction.multiplyScalar(distance));
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();

    try {
      this.renderer.render(this.scene, this.camera);
      const blob = await new Promise((resolve) => this.canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Rendu de la vignette impossible.');
      return blob;
    } finally {
      this.scene.remove(model.group);
      model.dispose();
      this.ground.visible = false;
    }
  }
}

export class ThumbnailService {
  /**
   * @param {object} options
   * @param {(id:string) => object|undefined} options.getFile
   * @param {(file:object) => void} options.onUpdate  rafraîchit les emplacements d’image
   */
  constructor({ getFile, onUpdate }) {
    this.getFile = getFile;
    this.onUpdate = onUpdate;
    this.ready = new Set();
    this.errors = new Set();
    this.queued = new Set();
    this.queue = [];
    this.active = 0;
    this.concurrency = 1;
    this.observer = null;
    this.floatingObservers = [];
    this.renderer = null;
    this.rendererUnavailable = false;
  }

  observe(root, { floating = false } = {}) {
    if (this.rendererUnavailable || !root) return;
    let observer;
    if (floating) {
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const slot = entry.target;
          observer.unobserve(slot);
          const id = slot.dataset.thumbSlot;
          if (id) this.enqueue(id);
        }
      }, { root: null, rootMargin: '240px 0px' });
      this.floatingObservers.push(observer);
    } else {
      if (!this.observer) {
        this.observer = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const slot = entry.target;
            this.observer.unobserve(slot);
            const id = slot.dataset.thumbSlot;
            if (id) this.enqueue(id);
          }
        }, { root, rootMargin: '180px 0px' });
      }
      observer = this.observer;
    }
    for (const slot of root.querySelectorAll('[data-thumb-slot]')) {
      const id = slot.dataset.thumbSlot;
      const file = this.getFile(id);
      if (!file || file.hasThumb || this.ready.has(id) || this.errors.has(id) || this.queued.has(id)) continue;
      if (file.size > THUMBNAIL_MAX_BYTES) continue;
      observer.observe(slot);
    }
  }

  disconnectFloating() {
    for (const observer of this.floatingObservers) observer.disconnect();
    this.floatingObservers = [];
  }

  enqueue(id) {
    if (this.ready.has(id) || this.errors.has(id) || this.queued.has(id)) return;
    const file = this.getFile(id);
    if (!file) return;
    if (file.size > THUMBNAIL_MAX_BYTES) return;
    if (file.hasThumb) {
      this.ready.add(id);
      return;
    }
    this.queued.add(id);
    this.queue.push(id);
    this.process();
  }

  process() {
    while (this.active < this.concurrency && this.queue.length > 0) {
      const id = this.queue.shift();
      const file = this.getFile(id);
      if (!file) {
        this.queued.delete(id);
        continue;
      }
      this.active++;
      this.generate(file).finally(() => {
        this.active--;
        this.queued.delete(id);
        this.onUpdate?.(file);
        this.process();
      });
    }
  }

  async generate(file) {
    try {
      if (!this.renderer) this.renderer = new ThumbnailRenderer();
      const materialKey = FORMATS[file.ext]?.material || 'argile';
      const blob = await this.renderer.render(file, materialKey);
      const response = await fetch(`/api/files/${encodeURIComponent(file.id)}/thumb`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/png' },
        body: blob,
      });
      if (!response.ok) {
        let message = 'Impossible d’enregistrer la vignette.';
        try { message = (await response.json()).error || message; } catch { /* ignore */ }
        throw new Error(message);
      }
      this.ready.add(file.id);
      file.hasThumb = true;
    } catch (err) {
      if (err?.name === 'AbortError') return;
      console.warn(`[Atelier 3D] Vignette indisponible pour ${file.name} :`, err);
      this.errors.add(file.id);
    }
  }
}
