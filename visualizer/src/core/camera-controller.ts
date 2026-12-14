/** Advanced 3D Connectome Navigation & Camera Controller.
 * Supports:
 *  - 360° Unconstrained Orbit & Microscopic Neuron Focus
 *  - "INSIDE NETWORK" First-Person Free-Fly Mode (WASD + Free Mouselook)
 *  - "FOLLOW SIGNAL" Cinematic Action Potential Tracking Mode
 *  - Instant Perspective Presets (Front, Back, Left, Right, Top, Bottom, Inside Brain)
 */

import * as THREE from 'three';
import * as TWEEN from '@tweenjs/tween.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type HierarchyLevel =
  | 'WHOLE_OCTOPUS'
  | 'CENTRAL_BRAIN'
  | 'BRAIN_REGION'
  | 'ARM'
  | 'AXIAL_NERVE_CORD'
  | 'NEURAL_SEGMENT'
  | 'SUCKER_NETWORK'
  | 'INDIVIDUAL_NEURON'
  | 'CONNECTED_NEURONS'
  | 'INDIVIDUAL_CONNECTION';

export type NavigationMode = 'ORBIT' | 'FREE_FLY' | 'FOLLOW_SIGNAL';

export class CameraController {
  public camera: THREE.PerspectiveCamera;
  public controls: OrbitControls;
  public currentLevel: HierarchyLevel = 'WHOLE_OCTOPUS';
  public navMode: NavigationMode = 'ORBIT';
  public isTweening: boolean = false;
  public isUserInteracting: boolean = false;
  public userInteractedInTour: boolean = false;
  private activeTween: any = null;
  public onUserInteractionStart?: () => void;
  public onUserInteractionEnd?: () => void;

  // Free-fly navigation variables
  private flyVelocity = new THREE.Vector3();
  private flySpeed = 22.0;
  private isSprint = false;
  private keyState: Record<string, boolean> = {};
  private euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private isMouseDownForFly = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Signal follow smoothing
  private followTarget = new THREE.Vector3();
  private followCamPos = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera;
    this.controls = controls;

    // Configure OrbitControls for complete 360° unconstrained freedom
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.25; // Zoom down to single micron neuron soma level
    this.controls.maxDistance = 350.0;
    this.controls.minPolarAngle = 0; // Full 360 vertical rotation (no angle locks)
    this.controls.maxPolarAngle = Math.PI;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;

    // Listen to user interaction via OrbitControls events
    this.controls.addEventListener('start', () => {
      this.handleUserInteractionStart();
    });

    this.controls.addEventListener('end', () => {
      this.isUserInteracting = false;
      if (this.onUserInteractionEnd) {
        this.onUserInteractionEnd();
      }
    });

    // Direct user pointer down on 3D canvas
    if (this.controls.domElement) {
      const dom = this.controls.domElement;
      dom.addEventListener(
        'pointerdown',
        (e: Event) => {
          if ((e.target as HTMLElement)?.closest?.('.glass-panel')) return;
          this.handleUserInteractionStart();
        },
        { passive: true }
      );
    }

    // Mouse wheel handler: zooms the 3D model ONLY when scrolling on the canvas, NEVER inside UI panels/options
    window.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        const target = e.target as HTMLElement;
        if (!target) return;

        // If the cursor is inside any UI panel, window, options bar, menu, or control:
        // NEVER zoom the octopus! Let the user scroll through options and controls naturally.
        const isOverUI = target.closest(
          '.glass-panel, .floating-window, .floating-panel, #control-panel, #signal-trigger-panel, #inspector-panel, #cognitive-inspector, #tour-hud-container, #header, #app-header, .viewport-nav-dock, .window-body-scroll, .cognitive-content, .tour-overlay-card, select, input, button, label'
        );

        if (isOverUI) {
          return;
        }

        // Only zoom the 3D octopus when the mouse is over the open 3D canvas / background
        this.handleUserInteractionStart();
        if (e.deltaY < 0) {
          this.zoomIn(0.88);
        } else if (e.deltaY > 0) {
          this.zoomOut(1.14);
        }
      },
      { passive: true }
    );

    this.bindKeyboardAndFlyEvents();
  }

  public handleUserInteractionStart() {
    this.isUserInteracting = true;
    this.userInteractedInTour = true;

    // If an animated camera transition tween is running, cancel it so user takes control instantly
    if (this.isTweening && this.activeTween) {
      this.activeTween.stop();
      this.activeTween = null;
      this.isTweening = false;
    }

    if (this.navMode === 'ORBIT') {
      this.controls.enabled = true;
    }

    if (this.onUserInteractionStart) {
      this.onUserInteractionStart();
    }
  }

  public setNavigationMode(mode: NavigationMode) {
    this.navMode = mode;
    if (mode === 'FREE_FLY') {
      this.controls.enabled = false;
      this.euler.setFromQuaternion(this.camera.quaternion);
    } else if (mode === 'FOLLOW_SIGNAL') {
      this.controls.enabled = false;
    } else {
      this.controls.enabled = true;
      this.controls.target.copy(this.camera.position).add(
        this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(20.0)
      );
    }
  }

  public zoomIn(factor: number = 0.78) {
    this.handleUserInteractionStart();
    const offset = this.camera.position.clone().sub(this.controls.target);
    const currentDist = offset.length();
    const newDist = Math.max(this.controls.minDistance, currentDist * factor);
    offset.setLength(newDist);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  public zoomOut(factor: number = 1.28) {
    this.handleUserInteractionStart();
    const offset = this.camera.position.clone().sub(this.controls.target);
    const currentDist = offset.length();
    const newDist = Math.min(this.controls.maxDistance, currentDist * factor);
    offset.setLength(newDist);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  public manualOrbit(deltaTheta: number, deltaPhi: number = 0.0) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const radius = offset.length();
    let theta = Math.atan2(offset.x, offset.z);
    let phi = Math.acos(Math.max(-1, Math.min(1, offset.y / Math.max(0.001, radius))));

    theta += deltaTheta;
    phi = Math.max(0.05, Math.min(Math.PI - 0.05, phi + deltaPhi));

    offset.x = radius * Math.sin(phi) * Math.sin(theta);
    offset.y = radius * Math.cos(phi);
    offset.z = radius * Math.sin(phi) * Math.cos(theta);

    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  public rotateLeft(angle: number = 0.22) {
    this.handleUserInteractionStart();
    this.manualOrbit(angle, 0);
  }

  public rotateRight(angle: number = 0.22) {
    this.handleUserInteractionStart();
    this.manualOrbit(-angle, 0);
  }

  public rotateUp(angle: number = 0.18) {
    this.handleUserInteractionStart();
    this.manualOrbit(0, -angle);
  }

  public rotateDown(angle: number = 0.18) {
    this.handleUserInteractionStart();
    this.manualOrbit(0, angle);
  }

  public fitView() {
    this.handleUserInteractionStart();
    this.goToWholeOctopus();
  }

  private bindKeyboardAndFlyEvents() {
    window.addEventListener('keydown', (e) => {
      this.keyState[e.code] = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.isSprint = true;
      }
      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        this.zoomIn();
      } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        this.zoomOut();
      } else if (e.key === '0' || e.code === 'Numpad0') {
        this.fitView();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keyState[e.code] = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.isSprint = false;
      }
    });

    // Mouse drag for Free-Fly look
    window.addEventListener('mousedown', (e) => {
      if (this.navMode === 'FREE_FLY' && (e.button === 0 || e.button === 2)) {
        this.isMouseDownForFly = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mouseup', () => {
      this.isMouseDownForFly = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.navMode === 'FREE_FLY' && this.isMouseDownForFly) {
        const deltaX = e.clientX - this.lastMouseX;
        const deltaY = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;

        const lookSpeed = 0.0032;
        this.euler.y -= deltaX * lookSpeed;
        this.euler.x -= deltaY * lookSpeed;
        this.euler.x = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, this.euler.x));

        this.camera.quaternion.setFromEuler(this.euler);
      }
    });
  }

  public flyTo(
    targetPos: THREE.Vector3,
    lookAtPos: THREE.Vector3,
    durationMs: number = 1300,
    level: HierarchyLevel = 'WHOLE_OCTOPUS',
    onComplete?: () => void
  ) {
    if (this.activeTween) {
      this.activeTween.stop();
      this.activeTween = null;
    }

    this.currentLevel = level;
    this.isTweening = true;
    if (this.navMode === 'ORBIT') {
      this.controls.enabled = true;
    }

    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();

    this.activeTween = new TWEEN.Tween({
      camX: startPos.x,
      camY: startPos.y,
      camZ: startPos.z,
      tgtX: startTarget.x,
      tgtY: startTarget.y,
      tgtZ: startTarget.z,
    })
      .to(
        {
          camX: targetPos.x,
          camY: targetPos.y,
          camZ: targetPos.z,
          tgtX: lookAtPos.x,
          tgtY: lookAtPos.y,
          tgtZ: lookAtPos.z,
        },
        durationMs
      )
      .easing(TWEEN.Easing.Cubic.InOut)
      .onUpdate((obj) => {
        // If user interacted while tweening, don't overwrite user's camera
        if (this.isUserInteracting) return;
        this.camera.position.set(obj.camX, obj.camY, obj.camZ);
        this.controls.target.set(obj.tgtX, obj.tgtY, obj.tgtZ);
        this.camera.lookAt(this.controls.target);
      })
      .onComplete(() => {
        if (this.navMode === 'ORBIT') {
          this.controls.enabled = true;
        }
        this.isTweening = false;
        this.activeTween = null;
        if (onComplete) onComplete();
      })
      .start();
  }

  public tweenCameraTo(
    targetPos: THREE.Vector3,
    lookAtPos: THREE.Vector3,
    durationMs: number = 1800,
    onComplete?: () => void
  ) {
    this.flyTo(targetPos, lookAtPos, durationMs, this.currentLevel, onComplete);
  }

  public orbitBy(deltaTheta: number, deltaPhi: number = 0.0) {
    if (
      this.isTweening ||
      this.navMode !== 'ORBIT' ||
      this.isUserInteracting ||
      this.userInteractedInTour
    ) {
      return;
    }
    const offset = this.camera.position.clone().sub(this.controls.target);
    const radius = offset.length();
    let theta = Math.atan2(offset.x, offset.z);
    let phi = Math.acos(Math.max(-1, Math.min(1, offset.y / Math.max(0.001, radius))));

    theta += deltaTheta;
    phi = Math.max(0.05, Math.min(Math.PI - 0.05, phi + deltaPhi));

    offset.x = radius * Math.sin(phi) * Math.sin(theta);
    offset.y = radius * Math.cos(phi);
    offset.z = radius * Math.sin(phi) * Math.cos(theta);

    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.lookAt(this.controls.target);
  }


  // --- HIERARCHICAL NAVIGATION PRESETS ---

  public goToWholeOctopus() {
    this.flyTo(
      new THREE.Vector3(0, 48, 92),
      new THREE.Vector3(0, -2, 0),
      1400,
      'WHOLE_OCTOPUS'
    );
  }

  public goToCentralBrain() {
    this.flyTo(
      new THREE.Vector3(0, 16, 32),
      new THREE.Vector3(0, 3, 0),
      1300,
      'CENTRAL_BRAIN'
    );
  }

  public goToVerticalLobe() {
    this.flyTo(
      new THREE.Vector3(0, 18, 18),
      new THREE.Vector3(0, 8.5, 1.5),
      1200,
      'BRAIN_REGION'
    );
  }

  public goToOpticLobe(side: 'left' | 'right' = 'left') {
    const x = side === 'left' ? -26 : 26;
    const tgtX = side === 'left' ? -18 : 18;
    this.flyTo(
      new THREE.Vector3(x, 10, 20),
      new THREE.Vector3(tgtX, 3.5, 0),
      1200,
      'BRAIN_REGION'
    );
  }

  public goToArm(armIndex: number) {
    const angle = (armIndex / 8) * Math.PI * 2;
    const camR = 45.0;
    const tgtR = 25.0;

    const camX = camR * Math.cos(angle - 0.2);
    const camZ = camR * Math.sin(angle - 0.2);
    const camY = -12.0;

    const tgtX = tgtR * Math.cos(angle);
    const tgtZ = tgtR * Math.sin(angle);
    const tgtY = -16.0;

    this.flyTo(
      new THREE.Vector3(camX, camY, camZ),
      new THREE.Vector3(tgtX, tgtY, tgtZ),
      1400,
      'ARM'
    );
  }

  public goToAxialCord(armIndex: number, segmentIndex: number = 10) {
    const angle = (armIndex / 8) * Math.PI * 2;
    const r = 16.0 + segmentIndex * 0.7;
    const x = r * Math.cos(angle);
    const z = r * Math.sin(angle);
    const y = -14.0;

    this.flyTo(
      new THREE.Vector3(x + 5 * Math.cos(angle + 0.5), y + 4, z + 5 * Math.sin(angle + 0.5)),
      new THREE.Vector3(x, y, z),
      1100,
      'AXIAL_NERVE_CORD'
    );
  }

  public goToSuckerGanglion(armIndex: number, segmentIndex: number = 12) {
    const angle = (armIndex / 8) * Math.PI * 2;
    const r = 18.0 + segmentIndex * 0.8;
    const x = r * Math.cos(angle);
    const z = r * Math.sin(angle);
    const y = -18.0;

    this.flyTo(
      new THREE.Vector3(x + 2.5, y + 1.5, z + 2.5),
      new THREE.Vector3(x, y, z),
      1000,
      'SUCKER_NETWORK'
    );
  }

  public goToIndividualNeuron(nodePosition: THREE.Vector3, microZoom: boolean = false) {
    const dist = microZoom ? 0.65 : 2.2;
    const offset = new THREE.Vector3(dist * 0.7, dist * 0.5, dist * 0.7);
    this.flyTo(
      nodePosition.clone().add(offset),
      nodePosition.clone(),
      950,
      'INDIVIDUAL_NEURON'
    );
  }

  public goToConnectionFiber(p1: THREE.Vector3, p2: THREE.Vector3) {
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const offset = new THREE.Vector3(1.8, 1.2, 1.8);
    this.flyTo(
      mid.clone().add(offset),
      mid.clone(),
      900,
      'INDIVIDUAL_CONNECTION'
    );
  }

  // --- PERSPECTIVE ANGLE PRESETS (ANY ANGLE FREEDOM) ---

  public setPerspectiveAngle(preset: 'FRONT' | 'BACK' | 'LEFT' | 'RIGHT' | 'TOP' | 'BOTTOM' | 'INSIDE') {
    const target = this.controls.target.clone();
    const dist = 75.0;

    let camPos = new THREE.Vector3();
    if (preset === 'FRONT') camPos.set(0, target.y + 10, target.z + dist);
    else if (preset === 'BACK') camPos.set(0, target.y + 10, target.z - dist);
    else if (preset === 'LEFT') camPos.set(target.x - dist, target.y + 10, target.z);
    else if (preset === 'RIGHT') camPos.set(target.x + dist, target.y + 10, target.z);
    else if (preset === 'TOP') camPos.set(target.x, target.y + dist, target.z + 0.1);
    else if (preset === 'BOTTOM') camPos.set(target.x, target.y - dist, target.z + 0.1);
    else if (preset === 'INSIDE') {
      // Travel directly into central brain cavity
      camPos.set(0, 3.5, 0.5);
      target.set(0, 7.0, -1.0);
    }

    this.flyTo(camPos, target, 1100, this.currentLevel);
  }

  // --- SIGNAL TRACKING UPDATE ---

  public updateSignalFollow(pulsePos: THREE.Vector3, _deltaTime: number = 0.016) {
    if (this.navMode !== 'FOLLOW_SIGNAL') return;

    // Smoothly interpolate target to pulse position
    this.followTarget.lerp(pulsePos, 0.15);

    // Position camera slightly behind and above the pulse along forward vector
    const offset = new THREE.Vector3(0, 3.5, 7.0);
    this.followCamPos.copy(this.followTarget).add(offset);

    this.camera.position.lerp(this.followCamPos, 0.12);
    this.camera.lookAt(this.followTarget);
  }

  // --- PER-FRAME UPDATE LOOP ---

  public update(deltaTime: number = 0.016) {
    TWEEN.update();

    if (this.navMode === 'ORBIT') {
      this.controls.update();
    } else if (this.navMode === 'FREE_FLY') {
      this.updateFreeFly(deltaTime);
    }
  }

  private updateFreeFly(dt: number) {
    const currentSpeed = this.flySpeed * (this.isSprint ? 2.5 : 1.0);
    const moveVector = new THREE.Vector3();

    // WASD Movement relative to camera heading
    if (this.keyState['KeyW'] || this.keyState['ArrowUp']) moveVector.z -= 1;
    if (this.keyState['KeyS'] || this.keyState['ArrowDown']) moveVector.z += 1;
    if (this.keyState['KeyA'] || this.keyState['ArrowLeft']) moveVector.x -= 1;
    if (this.keyState['KeyD'] || this.keyState['ArrowRight']) moveVector.x += 1;
    if (this.keyState['Space'] || this.keyState['KeyE']) moveVector.y += 1;
    if (this.keyState['KeyC'] || this.keyState['KeyQ']) moveVector.y -= 1;

    if (moveVector.lengthSq() > 0) {
      moveVector.normalize();
      moveVector.applyQuaternion(this.camera.quaternion);

      this.flyVelocity.lerp(moveVector.multiplyScalar(currentSpeed), 0.15);
    } else {
      this.flyVelocity.lerp(new THREE.Vector3(0, 0, 0), 0.12);
    }

    this.camera.position.addScaledVector(this.flyVelocity, dt);
  }
}

