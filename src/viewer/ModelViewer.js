/**
 * Visionneuse 3D interactive (Three.js) : caméra orbitale, matières,
 * fil de fer, rotation automatique et cadrage automatique.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadPreparedModel } from './modelLoader.js';

export class ModelViewer {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.token = 0;
    this.abortController = null;
    this.model = null;
    this.loadedKey = null;
    this.loadedMeta = null;
    this.materialKey = 'argile';
    this.wireframe = false;
    this.autoRotate = false;
    this.active = false;
    this.raf = 0;
    this.width = 0;
    this.height = 0;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.domElement.className = 'viewer-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Aperçu 3D interactif du modèle — glisser pour pivoter, molette pour zoomer');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.72;

    const hemisphere = new THREE.HemisphereLight(0xfff3e2, 0x16231f, 1.0);
    this.scene.add(hemisphere);

    this.keyLight = new THREE.DirectionalLight(0xfff1de, 3.1);
    this.keyLight.position.set(3.3, 5.2, 4.1);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -3.2;
    this.keyLight.shadow.camera.right = 3.2;
    this.keyLight.shadow.camera.top = 3.2;
    this.keyLight.shadow.camera.bottom = -3.2;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 16;
    this.keyLight.shadow.radius = 4;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    const fill = new THREE.DirectionalLight(0xa9c9ff, 1.1);
    fill.position.set(-4.2, 2.3, -2.4);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffb78f, 1.35);
    rim.position.set(0.6, 3.1, -4.4);
    this.scene.add(rim);

    // Ombre de contact sur le sol
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.ShadowMaterial({ opacity: 0.34, color: 0x020706 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.ground.visible = false;
    this.scene.add(this.ground);

    // Tapis de découpe (grille discrète)
    this.grid = new THREE.GridHelper(6.8, 26, 0x7a9c8d, 0x3c594d);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.34;
    this.grid.material.depthWrite = false;
    this.grid.visible = false;
    this.scene.add(this.grid);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.05, 100);
    this.camera.position.set(3.2, 2.6, 4.6);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.rotateSpeed = 0.82;
    this.controls.zoomSpeed = 0.86;
    this.controls.panSpeed = 0.7;
    this.controls.screenSpacePanning = true;
    this.controls.autoRotateSpeed = 1.35;
    this.controls.minPolarAngle = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.94;

    this.loop = this.loop.bind(this);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
  }

  get isWebGLAvailable() {
    return Boolean(this.renderer);
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.model) this.resetCamera();
    if (this.active) this.renderer.render(this.scene, this.camera);
  }

  loop() {
    if (!this.active) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  }

  setActive(active) {
    if (active) {
      if (this.active) return;
      this.active = true;
      this.resize();
      this.loop();
    } else {
      this.active = false;
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  clearModel() {
    if (this.model) {
      this.scene.remove(this.model.group);
      this.model.dispose();
      this.model = null;
    }
    this.loadedKey = null;
    this.loadedMeta = null;
    this.ground.visible = false;
    this.grid.visible = false;
  }

  async load(file, materialKey = 'argile') {
    const token = ++this.token;
    if (this.abortController) this.abortController.abort();
    this.abortController = new AbortController();
    this.materialKey = materialKey;
    this.clearModel();
    this.callbacks.onBusy?.(file);
    try {
      const model = await loadPreparedModel(file, materialKey, { signal: this.abortController.signal });
      if (token !== this.token) {
        model.dispose();
        return;
      }
      this.model = model;
      this.loadedKey = `${file.id}:${file.mtime}:${file.size}`;
      this.loadedMeta = {
        dims: model.dims,
        triangles: model.triangles,
        points: model.points,
      };
      this.scene.add(model.group);
      // La matière a pu être changée pendant le chargement.
      model.setMaterial(this.materialKey);
      model.setWireframe(this.wireframe);
      this.ground.visible = true;
      this.grid.visible = true;
      this.ground.position.y = model.groundY - 0.004;
      this.grid.position.y = model.groundY + 0.001;
      this.resetCamera();
      if (this.active) this.renderer.render(this.scene, this.camera);
      this.callbacks.onLoaded?.(file, {
        dims: model.dims,
        triangles: model.triangles,
        points: model.points,
      });
    } catch (err) {
      if (err?.name === 'AbortError' || token !== this.token) return;
      this.callbacks.onError?.(file, err);
    }
  }

  resetCamera() {
    if (!this.model) return;
    const { dims, boundingRadius } = this.model;
    const aspect = this.width / this.height;
    const flatness = dims.height / Math.max(dims.width, dims.depth, 0.0001);
    const direction = flatness < 0.42
      ? new THREE.Vector3(1.08, 1.62, 1.42)
      : new THREE.Vector3(1.38, 0.92, 1.82);
    direction.normalize();
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const fitHeight = boundingRadius / Math.sin(halfFov);
    const fitWidth = boundingRadius / Math.sin(Math.atan(Math.tan(halfFov) * Math.max(aspect, 0.3)));
    const distance = Math.max(fitHeight, fitWidth) * 1.18;
    this.controls.target.set(0, 0, 0);
    this.camera.position.copy(direction.multiplyScalar(distance));
    this.camera.lookAt(0, 0, 0);
    this.controls.minDistance = distance * 0.32;
    this.controls.maxDistance = distance * 3.0;
    this.controls.update();
  }

  setMaterial(materialKey) {
    this.materialKey = materialKey;
    this.model?.setMaterial(materialKey);
  }

  setWireframe(enabled) {
    this.wireframe = Boolean(enabled);
    this.model?.setWireframe(this.wireframe);
  }

  setAutoRotate(enabled) {
    this.autoRotate = Boolean(enabled);
    this.controls.autoRotate = this.autoRotate;
  }

  resetView() {
    this.resetCamera();
  }
}
