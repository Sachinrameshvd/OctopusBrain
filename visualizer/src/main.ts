/** Main Application Entrypoint for Octopus Connectome 3D Visualizer & Simulator. */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { OctopusConnectomeGenerator } from './visual/octopus-generator';
import type { NeuronNode, NeuralFiber } from './visual/octopus-generator';
import { NeuralNetworkMesh } from './visual/neural-network';
import { AnatomicalMeshGenerator } from './visual/anatomical-mesh';
import { SignalPropagator } from './visual/signal-propagator';
import { CameraController } from './core/camera-controller';
import { ConnectomeRaycaster } from './core/raycaster';

import { InspectorPanel } from './ui/inspector-panel';
import { HierarchyBreadcrumbs } from './ui/hierarchy-breadcrumbs';
import type { BreadcrumbItem } from './ui/hierarchy-breadcrumbs';
import { SignalTriggerPanel } from './ui/signal-trigger-panel';
import { ControlPanel } from './ui/control-panel';
import type { ControlState } from './ui/control-panel';
import { StoryTourManager } from './core/story-tour';
import { TourHUD } from './ui/tour-hud';
import { NEUROANATOMY_REGIONS } from './data/neuroanatomy';
import { WindowManager } from './ui/window-manager';
import { CognitiveInspector } from './ui/cognitive-inspector';

class OctopusConnectomeApp {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer!: EffectComposer;
  private controls: OrbitControls;

  private generator: OctopusConnectomeGenerator;
  private neuralNetwork!: NeuralNetworkMesh;
  private anatomicalMesh!: AnatomicalMeshGenerator;
  private signalPropagator!: SignalPropagator;

  private cameraController!: CameraController;
  private raycaster!: ConnectomeRaycaster;

  private inspectorPanel!: InspectorPanel;
  private breadcrumbs!: HierarchyBreadcrumbs;
  private signalPanel!: SignalTriggerPanel;
  private controlPanel!: ControlPanel;
  private storyTourManager!: StoryTourManager;
  private tourHUD!: TourHUD;
  private windowManager!: WindowManager;
  private cognitiveInspector!: CognitiveInspector;

  private tooltipElement: HTMLElement;
  private clock = new THREE.Clock();
  private pointerNDC = new THREE.Vector2(-999, -999);
  private customStimulusMode = false;
  public selectedNode: NeuronNode | null = null;
  public selectedFiber: NeuralFiber | null = null;

  constructor() {
    this.container = document.getElementById('canvas-container') || document.body;
    this.tooltipElement = document.getElementById('hover-tooltip') || document.createElement('div');

    // 1. Three.js Scene, Camera, WebGLRenderer
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020617); // Deep space slate
    this.scene.fog = new THREE.FogExp2(0x020617, 0.0035);

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    this.camera.position.set(0, 48, 92);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.container.appendChild(this.renderer.domElement);

    // 1b. Calibrated Post-Processing (Clean, Subtle Bloom & Tone-Mapping)
    const renderPass = new RenderPass(this.scene, this.camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.38, // Subtle, refined glow (not over-bloomed)
      0.25, // Focused radius
      0.70  // High threshold so only active impulses glow
    );
    const outputPass = new OutputPass();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(renderPass);
    this.composer.addPass(bloomPass);
    this.composer.addPass(outputPass);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxDistance = 350;
    this.controls.minDistance = 0.25;
    this.controls.minPolarAngle = 0;
    this.controls.maxPolarAngle = Math.PI;
    this.controls.target.set(0, -2, 0);
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;

    // Subtle atmospheric ambient lighting for anatomical silhouettes
    const ambientLight = new THREE.AmbientLight(0x0ea5e9, 0.6);
    this.scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
    directionalLight.position.set(20, 40, 30);
    this.scene.add(directionalLight);

    // 2. Generate Connectome & Visualizers
    this.generator = new OctopusConnectomeGenerator();
    const connectomeData = this.generator.generate(1.0);

    this.neuralNetwork = new NeuralNetworkMesh(connectomeData);
    this.scene.add(this.neuralNetwork.group);

    this.anatomicalMesh = new AnatomicalMeshGenerator();
    this.scene.add(this.anatomicalMesh.group);

    this.signalPropagator = new SignalPropagator(connectomeData);
    this.scene.add(this.signalPropagator.group);

    this.cameraController = new CameraController(this.camera, this.controls);
    this.raycaster = new ConnectomeRaycaster(this.camera, connectomeData);

    // 3. Initialize UI Components
    this.initUI(connectomeData.nodes);

    // 4. Bind Events & Resize
    this.bindEvents();

    // 5. Start Animation Loop
    this.animate();
  }

  private initUI(nodes: NeuronNode[]) {
    this.inspectorPanel = new InspectorPanel('inspector-panel');
    this.inspectorPanel.setNodesReference(nodes);

    this.breadcrumbs = new HierarchyBreadcrumbs('hierarchy-breadcrumbs');
    this.signalPanel = new SignalTriggerPanel('signal-trigger-panel');
    this.controlPanel = new ControlPanel('control-panel');

    this.storyTourManager = new StoryTourManager(
      this.cameraController,
      this.neuralNetwork,
      this.signalPropagator
    );
    this.tourHUD = new TourHUD(this.storyTourManager, 'tour-hud-container');

    // Initialize Window Manager for dragging, resizing, and minimizing windows
    this.windowManager = new WindowManager();

    const ctrlEl = document.getElementById('control-panel');
    if (ctrlEl) {
      this.windowManager.registerWindow({
        id: 'control-panel',
        element: ctrlEl,
        title: 'System Controls',
        defaultPosition: { top: 76, left: 20 },
        defaultDimensions: { width: 264, maxHeight: window.innerHeight - 170 },
        minWidth: 230,
        maxWidth: 420,
        minHeight: 160,
        maxHeight: window.innerHeight - 80,
        defaultMinimized: true,
      });
    }

    const inspEl = document.getElementById('inspector-panel');
    if (inspEl) {
      this.windowManager.registerWindow({
        id: 'inspector-panel',
        element: inspEl,
        title: 'Neuroanatomy Inspector',
        defaultPosition: { top: 76, right: 20 },
        defaultDimensions: { width: 330, maxHeight: window.innerHeight - 100 },
        minWidth: 280,
        maxWidth: 520,
        minHeight: 280,
        maxHeight: window.innerHeight - 80,
        defaultMinimized: true,
      });
    }

    const sigEl = document.getElementById('signal-trigger-panel');
    if (sigEl) {
      this.windowManager.registerWindow({
        id: 'signal-trigger-panel',
        element: sigEl,
        title: 'Signal Trigger Dock',
        defaultPosition: { bottom: 20, left: 20, right: 20 },
        defaultDimensions: { width: Math.min(window.innerWidth - 40, 1080) },
        minWidth: 320,
        maxWidth: window.innerWidth - 20,
        minHeight: 90,
        maxHeight: 380,
        defaultMinimized: true,
      });
    }

    const tourEl = document.getElementById('tour-hud-container');
    if (tourEl) {
      this.windowManager.registerWindow({
        id: 'tour-hud-container',
        element: tourEl,
        title: 'How The Brain Works Tour HUD',
        defaultPosition: { top: 68, left: Math.max(20, Math.round(window.innerWidth / 2 - 290)) },
        defaultDimensions: { width: 580, maxHeight: window.innerHeight - 90 },
        minWidth: 340,
        maxWidth: 820,
        minHeight: 200,
        maxHeight: window.innerHeight - 60,
      });
    }

    // Cognitive Flow & Problem Solver Window
    this.cognitiveInspector = new CognitiveInspector();
    const cogEl = document.getElementById('cognitive-inspector');
    if (cogEl) {
      this.windowManager.registerWindow({
        id: 'cognitive-inspector',
        element: cogEl,
        title: 'Cognitive Flow & Problem Solver',
        defaultPosition: { top: 76, left: Math.max(20, Math.round(window.innerWidth / 2 - 290)) },
        defaultDimensions: { width: 580, maxHeight: window.innerHeight - 100 },
        minWidth: 380,
        maxWidth: 820,
        minHeight: 300,
        maxHeight: window.innerHeight - 80,
      });
    }

    const btnCognitive = document.getElementById('btn-toggle-cognitive');
    if (btnCognitive) {
      btnCognitive.addEventListener('click', () => {
        this.cognitiveInspector.toggle();
        if (cogEl && cogEl.style.display !== 'none') {
          this.windowManager.bringToFront(cogEl);
        }
      });
    }

    this.cognitiveInspector.onVisualPulse = (reportingArms, coalitions, highSurpriseArms) => {
      for (const armIdx of reportingArms) {
        this.signalPropagator.triggerArmAxialStream(armIdx, true, '#89b4fa');
      }
      for (const cluster of coalitions) {
        if (cluster.length >= 2) {
          this.signalPropagator.triggerLateralRingPulse(cluster[0], cluster[1], '#cba6f7');
        }
      }
      if (highSurpriseArms.length > 0) {
        this.signalPropagator.stimulusOrigin.set(0, 0, 0);
        this.signalPropagator.stimulusWaveRadius = 0.5;
        this.signalPropagator.stimulusIntensity = 1.6;
      }
    };

    const btnResetLayout = document.getElementById('btn-reset-layout');
    if (btnResetLayout) {
      btnResetLayout.addEventListener('click', () => {
        this.windowManager.resetAll();
      });
    }

    this.tourHUD.onExitTour = () => {
      const sigContainer = document.getElementById('signal-trigger-panel');
      if (sigContainer) sigContainer.style.display = '';
      const ctrlPanel = document.getElementById('control-panel');
      if (ctrlPanel) ctrlPanel.style.display = '';
      this.cameraController.goToWholeOctopus();
      this.updateBreadcrumbs('WHOLE_OCTOPUS');
    };

    this.updateBreadcrumbs('WHOLE_OCTOPUS');

    // Inspector callbacks
    this.inspectorPanel.onIsolateRegion = (regionId) => {
      this.neuralNetwork.setIsolatedRegion(regionId);
    };

    this.inspectorPanel.onFocusCamera = (regionId) => {
      if (regionId === 'vertical_lobe') this.cameraController.goToVerticalLobe();
      else if (regionId === 'optic_lobes') this.cameraController.goToOpticLobe('left');
      else if (regionId === 'subesophageal_mass' || regionId === 'superior_frontal_lobe' || regionId === 'subfrontal_lobe') {
        this.cameraController.goToCentralBrain();
      } else if (regionId === 'axial_nerve_cords' || regionId === 'sucker_ganglia' || regionId === 'intramuscular_cords') {
        this.cameraController.goToArm(0);
      } else {
        this.cameraController.goToWholeOctopus();
      }
    };

    this.inspectorPanel.onFocusNeuron = (node, microZoom) => {
      this.cameraController.goToIndividualNeuron(node.position, microZoom);
      this.updateBreadcrumbs('INDIVIDUAL_NEURON', `Neuron #${node.index}`);
    };

    this.inspectorPanel.onZoomIn = () => {
      this.cameraController.zoomIn(0.72);
    };

    this.inspectorPanel.onZoomOut = () => {
      this.cameraController.zoomOut(1.35);
    };

    this.inspectorPanel.onFocusCurrent = () => {
      if (this.selectedNode) {
        this.cameraController.goToIndividualNeuron(this.selectedNode.position, true);
      } else if (this.selectedFiber && this.selectedFiber.sourceIndex !== undefined) {
        const src = this.neuralNetwork.connectome.nodes[this.selectedFiber.sourceIndex];
        const tgt = this.neuralNetwork.connectome.nodes[this.selectedFiber.targetIndex];
        if (src && tgt) {
          this.cameraController.goToConnectionFiber(src.position, tgt.position);
        }
      }
    };

    this.inspectorPanel.onFocusFiber = (src, tgt) => {
      this.cameraController.goToConnectionFiber(src.position, tgt.position);
      this.updateBreadcrumbs('INDIVIDUAL_CONNECTION', `Synapse #${this.selectedFiber ? this.selectedFiber.index : ''}`);
    };

    this.inspectorPanel.onStimulateNode = (nodeIdx) => {
      this.signalPropagator.triggerNeuronMicrocircuitCascade(nodeIdx, 35);
    };

    this.inspectorPanel.onStimulateFiber = (fiberIdx) => {
      this.signalPropagator.triggerSingleFiberStimulus(fiberIdx);
    };

    this.inspectorPanel.onSelectNeuron = (nodeIdx) => {
      const node = this.neuralNetwork.connectome.nodes[nodeIdx];
      if (node) {
        this.selectedNode = node;
        this.selectedFiber = null;
        this.neuralNetwork.setSelectedNeuron(nodeIdx);
        this.inspectorPanel.showNeuron(node);
        this.updateBreadcrumbs('INDIVIDUAL_NEURON', `Neuron #${nodeIdx}`);
      }
    };

    // Signal Panel callbacks
    this.signalPanel.onTriggerPathway = (pathwayId) => {
      this.signalPropagator.triggerPathway(pathwayId);
    };

    this.signalPanel.onToggleFollowSignal = (enabled) => {
      this.cameraController.setNavigationMode(enabled ? 'FOLLOW_SIGNAL' : 'ORBIT');
      this.controlPanel.setNavMode(enabled ? 'FOLLOW_SIGNAL' : 'ORBIT');
    };

    this.signalPanel.onCustomStimulusMode = () => {
      this.customStimulusMode = true;
      this.tooltipElement.textContent = 'Click any 3D neuron to fire action potential';
      this.tooltipElement.classList.remove('hidden');
    };

    this.signalPropagator.onStepChange = (_stepIdx, label, desc) => {
      this.signalPanel.setStepProgress(label, desc);
    };

    this.signalPropagator.onPathwayComplete = () => {
      this.signalPanel.clearProgress();
    };

    // Control Panel callbacks
    this.controlPanel.onStateChange = (state) => {
      this.applyControlState(state);
    };

    this.controlPanel.onSelectPerspectiveAngle = (angleKey) => {
      this.cameraController.setPerspectiveAngle(angleKey as any);
    };

    this.controlPanel.onResetCamera = () => {
      this.cameraController.goToWholeOctopus();
      this.neuralNetwork.setIsolatedRegion(null);
      this.neuralNetwork.setHighlightedArm(null);
      this.neuralNetwork.setSelectedNeuron(null);
      this.neuralNetwork.setSelectedFiber(null);
      this.inspectorPanel.hide();
      this.updateBreadcrumbs('WHOLE_OCTOPUS');
    };

    this.controlPanel.onSelectPresetView = (key) => {
      if (key === 'whole') {
        this.cameraController.goToWholeOctopus();
        this.updateBreadcrumbs('WHOLE_OCTOPUS');
      } else if (key === 'brain') {
        this.cameraController.goToCentralBrain();
        this.inspectorPanel.showRegion('subesophageal_mass');
        this.updateBreadcrumbs('CENTRAL_BRAIN');
      } else if (key === 'vertical') {
        this.cameraController.goToVerticalLobe();
        this.inspectorPanel.showRegion('vertical_lobe');
        this.updateBreadcrumbs('BRAIN_REGION', 'Vertical Lobe');
      } else if (key === 'optic_left') {
        this.cameraController.goToOpticLobe('left');
        this.inspectorPanel.showRegion('optic_lobes');
        this.updateBreadcrumbs('BRAIN_REGION', 'Optic Lobe (L)');
      } else if (key === 'optic_right') {
        this.cameraController.goToOpticLobe('right');
        this.inspectorPanel.showRegion('optic_lobes');
        this.updateBreadcrumbs('BRAIN_REGION', 'Optic Lobe (R)');
      } else if (key === 'arm1') {
        this.cameraController.goToArm(0);
        this.inspectorPanel.showRegion('axial_nerve_cords');
        this.updateBreadcrumbs('ARM', 'Arm 1');
      }
    };
  }

  private applyControlState(state: ControlState) {
    this.neuralNetwork.setFiberGlow(state.fiberGlow);
    this.neuralNetwork.setNeuropilHullOpacity(state.neuropilOpacity);
    this.neuralNetwork.setPunctaAlpha(state.punctaAlpha);
    this.neuralNetwork.setPunctaVisible(state.punctaVisible);
    this.neuralNetwork.setNeuralActivity(state.isPaused ? 0.0 : state.activityIntensity);
    this.anatomicalMesh.setOpacity(state.anatomyOpacity);
    this.cameraController.setNavigationMode(state.navMode);

    if (state.mode === 'ARM_MODE') {
      this.cameraController.goToArm(state.selectedArmIndex);
      this.neuralNetwork.setHighlightedArm(state.selectedArmIndex);
      this.updateBreadcrumbs('ARM', `Arm ${state.selectedArmIndex + 1}`);
    } else if (state.mode === 'BRAIN_MODE') {
      this.cameraController.goToCentralBrain();
      this.neuralNetwork.setHighlightedArm(null);
      this.updateBreadcrumbs('CENTRAL_BRAIN');
    } else if (state.mode === 'NETWORK_MODE') {
      this.anatomicalMesh.setOpacity(0.0);
    } else if (state.mode === 'COMPARE_ANATOMY') {
      this.anatomicalMesh.setOpacity(0.18);
    } else {
      this.neuralNetwork.setHighlightedArm(null);
    }
  }

  private updateBreadcrumbs(level: string, label?: string) {
    const items: BreadcrumbItem[] = [
      {
        level: 'WHOLE_OCTOPUS',
        label: 'WHOLE OCTOPUS',
        onClick: () => {
          this.cameraController.goToWholeOctopus();
          this.neuralNetwork.setIsolatedRegion(null);
          this.neuralNetwork.setHighlightedArm(null);
          this.neuralNetwork.setSelectedNeuron(null);
          this.neuralNetwork.setSelectedFiber(null);
          this.updateBreadcrumbs('WHOLE_OCTOPUS');
        },
      },
    ];

    if (level === 'CENTRAL_BRAIN' || level === 'BRAIN_REGION') {
      items.push({
        level: 'CENTRAL_BRAIN',
        label: 'CENTRAL BRAIN',
        onClick: () => {
          this.cameraController.goToCentralBrain();
          this.updateBreadcrumbs('CENTRAL_BRAIN');
        },
      });
      if (label) {
        items.push({
          level: 'BRAIN_REGION',
          label: label.toUpperCase(),
          onClick: () => {},
        });
      }
    } else if (level === 'ARM') {
      items.push({
        level: 'ARM',
        label: (label || 'ARM 1').toUpperCase(),
        onClick: () => {},
      });
    } else if (level === 'INDIVIDUAL_NEURON') {
      items.push({
        level: 'INDIVIDUAL_NEURON',
        label: (label || 'NEURON').toUpperCase(),
        onClick: () => {},
      });
    } else if (level === 'INDIVIDUAL_CONNECTION') {
      items.push({
        level: 'INDIVIDUAL_CONNECTION',
        label: (label || 'SYNAPTIC CONNECTION').toUpperCase(),
        onClick: () => {},
      });
    }

    this.breadcrumbs.setPath(items);
  }

  private bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('pointermove', (e) => {
      this.pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;

      // Raycast hover tooltip
      const hit = this.raycaster.pick(this.pointerNDC);
      if (hit) {
        this.tooltipElement.style.left = `${e.clientX}px`;
        this.tooltipElement.style.top = `${e.clientY}px`;

        if (hit.type === 'node' && hit.node) {
          const regionInfo = NEUROANATOMY_REGIONS[hit.node.regionId];
          this.tooltipElement.textContent = `Neuron #${hit.node.index} (${hit.node.type}) — ${regionInfo ? regionInfo.name : ''}`;
        } else if (hit.type === 'fiber' && hit.fiber) {
          this.tooltipElement.textContent = `Synapse #${hit.fiber.index} (${hit.fiber.pathwayName})`;
        }
        this.tooltipElement.classList.remove('hidden');
      } else if (!this.customStimulusMode) {
        this.tooltipElement.classList.add('hidden');
      }
    });

    // Single click for selecting and inspecting
    window.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.glass-panel')) return;

      const hit = this.raycaster.pick(this.pointerNDC);
      if (hit) {
        if (this.customStimulusMode) {
          if (hit.node) {
            this.signalPropagator.triggerNeuronMicrocircuitCascade(hit.node.index, 40);
          } else if (hit.fiber) {
            this.signalPropagator.triggerSingleFiberStimulus(hit.fiber.index);
          }
          this.customStimulusMode = false;
          this.tooltipElement.classList.add('hidden');
        } else if (hit.type === 'node' && hit.node) {
          // Open Inspector Panel for individual neuron
          this.selectedNode = hit.node;
          this.selectedFiber = null;
          this.neuralNetwork.setSelectedNeuron(hit.node.index);
          this.inspectorPanel.showNeuron(hit.node);
          const insp = document.getElementById('inspector-panel');
          if (insp) this.windowManager.bringToFront(insp);
          this.updateBreadcrumbs('INDIVIDUAL_NEURON', `Neuron #${hit.node.index}`);
        } else if (hit.type === 'fiber' && hit.fiber && hit.sourceNode && hit.targetNode) {
          // Open Inspector Panel for individual fiber
          this.selectedFiber = hit.fiber;
          this.selectedNode = null;
          this.neuralNetwork.setSelectedFiber(hit.fiber.index);
          this.inspectorPanel.showFiber(hit.fiber, hit.sourceNode, hit.targetNode);
          const insp = document.getElementById('inspector-panel');
          if (insp) this.windowManager.bringToFront(insp);
          this.signalPropagator.triggerSingleFiberStimulus(hit.fiber.index);
          this.updateBreadcrumbs('INDIVIDUAL_CONNECTION', `Synapse #${hit.fiber.index}`);
        }
      }
    });

    // Double-click to instantly orbit/focus on clicked neuron or fiber
    window.addEventListener('dblclick', (e) => {
      if ((e.target as HTMLElement).closest('.glass-panel')) return;

      const hit = this.raycaster.pick(this.pointerNDC);
      if (hit) {
        if (hit.type === 'node' && hit.node) {
          this.cameraController.goToIndividualNeuron(hit.node.position, false);
          this.neuralNetwork.setSelectedNeuron(hit.node.index);
          this.inspectorPanel.showNeuron(hit.node);
        } else if (hit.type === 'fiber' && hit.sourceNode && hit.targetNode) {
          this.cameraController.goToConnectionFiber(hit.sourceNode.position, hit.targetNode.position);
          this.neuralNetwork.setSelectedFiber(hit.fiber!.index);
          this.inspectorPanel.showFiber(hit.fiber!, hit.sourceNode, hit.targetNode);
        }
      }
    });

    // Guided Tour Launchers
    const btnHeaderTour = document.getElementById('btn-start-tour-header');
    if (btnHeaderTour) {
      btnHeaderTour.addEventListener('click', () => this.startGuidedTour());
    }
    this.controlPanel.onStartTour = () => this.startGuidedTour();

    // Floating 3D Viewport Navigation & Zoom Dock (100% Mouse Operated)
    const btnZoomIn = document.getElementById('btn-zoom-in');
    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', () => {
        this.cameraController.zoomIn();
      });
    }

    const btnZoomOut = document.getElementById('btn-zoom-out');
    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', () => {
        this.cameraController.zoomOut();
      });
    }

    const btnRotLeft = document.getElementById('btn-rot-left');
    if (btnRotLeft) {
      btnRotLeft.addEventListener('click', () => {
        this.cameraController.rotateLeft(0.25);
      });
    }

    const btnRotRight = document.getElementById('btn-rot-right');
    if (btnRotRight) {
      btnRotRight.addEventListener('click', () => {
        this.cameraController.rotateRight(0.25);
      });
    }

    const btnZoomReset = document.getElementById('btn-zoom-reset');
    if (btnZoomReset) {
      btnZoomReset.addEventListener('click', () => {
        this.cameraController.fitView();
      });
    }
  }

  private startGuidedTour() {
    this.selectedNode = null;
    this.selectedFiber = null;
    this.neuralNetwork.setSelectedNeuron(null);
    this.neuralNetwork.setSelectedFiber(null);
    this.inspectorPanel.hide();
    this.signalPanel.clearProgress();
    this.tooltipElement.classList.add('hidden');

    const sigContainer = document.getElementById('signal-trigger-panel');
    if (sigContainer) sigContainer.style.display = 'none';
    const ctrlPanel = document.getElementById('control-panel');
    if (ctrlPanel) ctrlPanel.style.display = 'none';

    this.tourHUD.show();
    this.storyTourManager.startTour();
    this.updateBreadcrumbs('WHOLE_OCTOPUS', 'ANIMATED TOUR');
  }

  private animate = () => {
    requestAnimationFrame(this.animate);

    const deltaTime = this.clock.getDelta();
    const elapsedTime = this.clock.getElapsedTime();

    // 0. Update Story Tour Walkthrough (if active)
    this.storyTourManager.update(deltaTime);

    // 1. Update Camera Controller (Orbit damping, Tween, or First-Person WASD)
    this.cameraController.update(deltaTime);

    // 2. Follow Signal tracking update
    if (this.cameraController.navMode === 'FOLLOW_SIGNAL') {
      const leadPos = this.signalPropagator.getLeadPulsePosition();
      if (leadPos) {
        this.cameraController.updateSignalFollow(leadPos, deltaTime);
      }
    }

    // 3. Update Neural Signal Propagator & Traveling Action Potentials
    const ctrlState = this.controlPanel.getState();
    this.signalPropagator.update(deltaTime, ctrlState.signalSpeed);

    // 4. Update GPU Shaders
    this.neuralNetwork.update(
      elapsedTime,
      this.signalPropagator.stimulusOrigin,
      this.signalPropagator.stimulusWaveRadius,
      this.signalPropagator.stimulusIntensity,
      this.camera
    );

    // 5. Render 3D Scene with FlyWire Cinematic Post-Processing
    this.composer.render();
  };
}

// Initialize Application on Window Load
window.addEventListener('DOMContentLoaded', () => {
  new OctopusConnectomeApp();
});

