/** Cinematic Guided Tour HUD & Story Player for Octopus Connectome.
 * Displays chapter narrative, biological microcircuit flow, and playback controls with Apple VisionOS styling.
 */

import type { StoryTourManager, TourChapter } from '../core/story-tour';
import { ICONS } from './icons';

export class TourHUD {
  private container: HTMLElement;
  private tourManager: StoryTourManager;
  private isMinimized: boolean = false;
  private currentCardSize: 'compact' | 'normal' | 'expanded' = 'normal';

  public onExitTour?: () => void;

  constructor(tourManager: StoryTourManager, containerId: string = 'tour-hud-container') {
    this.tourManager = tourManager;
    let el = document.getElementById(containerId);
    if (!el) {
      el = document.createElement('div');
      el.id = containerId;
      el.className = 'hidden';
      const appContainer = document.getElementById('app-container');
      if (appContainer) {
        appContainer.appendChild(el);
      } else {
        document.body.appendChild(el);
      }
    }
    this.container = el;

    this.tourManager.onChapterChange = (chapter, index, total) => {
      this.render(chapter, index, total);
    };

    this.tourManager.onTimeUpdate = (_elapsed, _duration, percent) => {
      const bar = this.container.querySelector<HTMLElement>('#tour-progress-fill');
      if (bar) {
        bar.style.width = `${Math.min(100, Math.max(0, percent * 100))}%`;
      }
    };

    this.tourManager.onTourEnd = () => {
      this.hide();
      if (this.onExitTour) this.onExitTour();
    };
  }

  public setCardSize(size: 'compact' | 'normal' | 'expanded') {
    this.currentCardSize = size;
    const widthMap = {
      compact: '380px',
      normal: '520px',
      expanded: '680px',
    };
    this.container.style.width = widthMap[size];
    this.container.style.maxWidth = 'calc(100vw - 24px)';
    this.container.querySelectorAll('.btn-tour-size').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-size') === size);
    });
  }

  public show() {
    this.container.classList.remove('hidden');
    const chapter = this.tourManager.getCurrentChapter();
    this.render(chapter, this.tourManager.currentChapterIndex, this.tourManager.chapters.length);
  }

  public hide() {
    this.container.classList.add('hidden');
  }

  public render(chapter: TourChapter, index: number, total: number) {
    if (!chapter) return;

    const isPaused = this.tourManager.isTourPaused();
    const isLastChapter = index === total - 1;

    this.container.innerHTML = `
      <div class="tour-overlay-card glass-panel ${this.isMinimized ? 'is-minimized' : ''}">
        <!-- Progress Bar at Top -->
        <div class="tour-progress-track">
          <div id="tour-progress-fill" class="tour-progress-fill"></div>
        </div>

        <!-- Header -->
        <div class="tour-header window-drag-handle" style="cursor: grab;">
          <div class="tour-badge-row">
            <span class="window-drag-icon">${ICONS.dragGrip(14, 'rgba(255,255,255,0.6)')}</span>
            <span class="tour-badge">CHAPTER ${chapter.number} OF ${total}</span>
            <span class="tour-category-tag">${chapter.category}</span>
          </div>
          <div class="tour-header-actions">
            <!-- Window Size Preset Switches -->
            <div class="tour-window-size-group" title="Adjust Window Card Size">
              <button class="btn-tour-size ${this.currentCardSize === 'compact' ? 'active' : ''}" data-size="compact" title="Compact Window (380px)">S</button>
              <button class="btn-tour-size ${this.currentCardSize === 'normal' ? 'active' : ''}" data-size="normal" title="Standard Window (520px)">M</button>
              <button class="btn-tour-size ${this.currentCardSize === 'expanded' ? 'active' : ''}" data-size="expanded" title="Wide Window (680px)">L</button>
            </div>

            <button id="btn-tour-reset-view" class="btn-tour-cam-reset" title="Snap camera back to chapter focal view">
              ${ICONS.resetLayout(11, '#38bdf8')}
              <span>Reset</span>
            </button>
            <button id="btn-tour-minimize" class="btn-tour-action-btn" title="${this.isMinimized ? 'Expand Tour Details' : 'Minimize Tour HUD'}">
              ${this.isMinimized ? ICONS.maximize(11, '#cbd5e1') : ICONS.minimize(11, '#cbd5e1')}
            </button>
            <button id="btn-tour-close" class="btn-tour-close" title="Exit Tour">
              ${ICONS.closeCross(12, '#cbd5e1')}
            </button>
          </div>
        </div>

        <div class="tour-title-block">
          <h2 class="tour-title">${chapter.title}</h2>
          <p class="tour-subtitle">${chapter.subtitle}</p>
        </div>

        <!-- 100% Mouse Navigation Bar (No Keyboards Needed) -->
        <div class="tour-camera-interactive-hint">
          <div class="mouse-tool-row">
            <!-- Octopus Size (Zoom) -->
            <div class="mouse-tool-group">
              <span class="tool-group-label">Octopus Size:</span>
              <button id="btn-quick-zoom-in" class="btn-mouse-action btn-zoom-in" title="Click with mouse to make octopus bigger">
                <span>+ Bigger</span>
              </button>
              <button id="btn-quick-zoom-out" class="btn-mouse-action btn-zoom-out" title="Click with mouse to make octopus smaller">
                <span>− Smaller</span>
              </button>
              <button id="btn-quick-zoom-fit" class="btn-mouse-action" title="Fit whole octopus in view">Fit View</button>
            </div>

            <!-- Octopus 360° Rotate by Mouse Click -->
            <div class="mouse-tool-group">
              <span class="tool-group-label">Turn Octopus:</span>
              <button id="btn-quick-rotate-left" class="btn-mouse-action" title="Rotate Octopus Left">⟲ Left</button>
              <button id="btn-quick-rotate-right" class="btn-mouse-action" title="Rotate Octopus Right">⟳ Right</button>
              <button id="btn-quick-rotate-up" class="btn-mouse-action" title="Look from Above">⬆ Up</button>
              <button id="btn-quick-rotate-down" class="btn-mouse-action" title="Look from Below">⬇ Down</button>
            </div>
          </div>
          <div class="mouse-hint-footnote">
            ${ICONS.mousePointer(12, '#38bdf8')}
            <span>100% Mouse Operated: Click buttons above • Left-drag to orbit • Scroll wheel to zoom</span>
          </div>
        </div>

        <!-- Key Scientific Insight Callout -->
        <div class="tour-key-concept">
          <span class="concept-icon">${ICONS.concept(16, '#fab387')}</span>
          <span class="concept-text">${chapter.keyConcept}</span>
        </div>

        <!-- Step-by-Step Microcircuit Flowchart -->
        <div class="tour-flow-container">
          <div class="tour-flow-title">NEURAL SIGNAL PATHWAY</div>
          <div class="tour-flow-steps">
            ${chapter.flowSteps
              .map(
                (s, i) => `
              <div class="flow-step flow-${s.type}">
                <span class="flow-step-num">${i + 1}</span>
                <span class="flow-step-name">${s.step}</span>
              </div>
              ${i < chapter.flowSteps.length - 1 ? `<span class="flow-arrow">${ICONS.flowArrow(10, 'rgba(255,255,255,0.4)')}</span>` : ''}
            `
              )
              .join('')}
          </div>
        </div>

        <!-- Main Narrative Description -->
        <div class="tour-narrative">
          ${chapter.narration.map((p) => `<p>${p}</p>`).join('')}
        </div>

        <!-- Chapter Jump Dots -->
        <div class="tour-chapter-dots">
          ${this.tourManager.chapters
            .map(
              (c, i) => `
            <button class="btn-chapter-dot ${i === index ? 'active' : ''}" data-chapter="${i}" title="${c.title}">
              <span class="dot-num">${i + 1}</span>
            </button>
          `
            )
            .join('')}
        </div>

        <!-- Playback Navigation Bar -->
        <div class="tour-playback-controls">
          <button id="btn-tour-prev" class="btn-tour-nav" ${index === 0 ? 'disabled' : ''}>
            ${ICONS.stepPrev(11, index === 0 ? 'rgba(255,255,255,0.3)' : '#ffffff')}
            <span>Prev</span>
          </button>
          
          <button id="btn-tour-playpause" class="btn-tour-playpause ${isPaused ? 'paused' : ''}">
            <span class="btn-tour-icon">${isPaused ? ICONS.play(11, '#ffffff') : ICONS.pause(11, '#ffffff')}</span>
            <span class="btn-tour-text">${isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button id="btn-tour-next" class="btn-tour-nav">
            <span>${isLastChapter ? 'Finish' : 'Next'}</span>
            ${isLastChapter ? ICONS.finishFlag(12, '#34d399') : ICONS.stepNext(11, '#ffffff')}
          </button>

          <div class="tour-speed-selector">
            <button class="btn-speed active" data-speed="1.0">1.0x</button>
            <button class="btn-speed" data-speed="1.5">1.5x</button>
            <button class="btn-speed" data-speed="2.0">2.0x</button>
          </div>
        </div>

        <!-- Resizable Corner Gripper -->
        <div class="window-resize-gripper tour-resize-gripper" title="Drag to resize card width & height">
          <svg width="12" height="12" viewBox="0 0 10 10" fill="none">
            <path d="M8 2L2 8M9 5L5 9M9 8L8 9" stroke="rgba(255,255,255,0.55)" stroke-width="1.3" stroke-linecap="round"/>
          </svg>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private bindEvents() {
    // 3D Model Zoom In / Out Buttons
    const btnZoomIn = this.container.querySelector('#btn-quick-zoom-in');
    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', () => {
        this.tourManager.cameraController?.zoomIn();
      });
    }

    const btnZoomOut = this.container.querySelector('#btn-quick-zoom-out');
    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', () => {
        this.tourManager.cameraController?.zoomOut();
      });
    }

    const btnZoomFit = this.container.querySelector('#btn-quick-zoom-fit');
    if (btnZoomFit) {
      btnZoomFit.addEventListener('click', () => {
        this.tourManager.cameraController?.fitView();
      });
    }

    // 3D Model Mouse Rotation Buttons
    const btnRotLeft = this.container.querySelector('#btn-quick-rotate-left');
    if (btnRotLeft) {
      btnRotLeft.addEventListener('click', () => {
        this.tourManager.cameraController?.rotateLeft(0.3);
      });
    }

    const btnRotRight = this.container.querySelector('#btn-quick-rotate-right');
    if (btnRotRight) {
      btnRotRight.addEventListener('click', () => {
        this.tourManager.cameraController?.rotateRight(0.3);
      });
    }

    const btnRotUp = this.container.querySelector('#btn-quick-rotate-up');
    if (btnRotUp) {
      btnRotUp.addEventListener('click', () => {
        this.tourManager.cameraController?.rotateUp(0.25);
      });
    }

    const btnRotDown = this.container.querySelector('#btn-quick-rotate-down');
    if (btnRotDown) {
      btnRotDown.addEventListener('click', () => {
        this.tourManager.cameraController?.rotateDown(0.25);
      });
    }

    // Card Window Size Selectors (S / M / L)
    this.container.querySelectorAll('.btn-tour-size').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const size = (target.getAttribute('data-size') || 'normal') as 'compact' | 'normal' | 'expanded';
        this.setCardSize(size);
      });
    });

    // Snap Camera Back to Chapter Focus
    const btnResetCam = this.container.querySelector('#btn-tour-reset-view');
    if (btnResetCam) {
      btnResetCam.addEventListener('click', () => {
        this.tourManager.resetCurrentChapterCamera();
      });
    }

    // Minimize / Expand Tour HUD
    const btnMinimize = this.container.querySelector('#btn-tour-minimize');
    if (btnMinimize) {
      btnMinimize.addEventListener('click', () => {
        this.isMinimized = !this.isMinimized;
        const card = this.container.querySelector('.tour-overlay-card');
        if (card) {
          card.classList.toggle('is-minimized', this.isMinimized);
        }
        btnMinimize.innerHTML = this.isMinimized
          ? ICONS.maximize(11, '#cbd5e1')
          : ICONS.minimize(11, '#cbd5e1');
        btnMinimize.setAttribute(
          'title',
          this.isMinimized ? 'Expand Tour Details' : 'Minimize Tour HUD'
        );
      });
    }

    // Close / Exit
    const btnClose = this.container.querySelector('#btn-tour-close');
    if (btnClose) {
      btnClose.addEventListener('click', () => {
        this.tourManager.stopTour();
        this.hide();
        if (this.onExitTour) this.onExitTour();
      });
    }

    // Play / Pause
    const btnPlayPause = this.container.querySelector('#btn-tour-playpause');
    if (btnPlayPause) {
      btnPlayPause.addEventListener('click', () => {
        const isPaused = this.tourManager.togglePlayPause();
        const iconSpan = btnPlayPause.querySelector('.btn-tour-icon');
        const textSpan = btnPlayPause.querySelector('.btn-tour-text');
        if (iconSpan) {
          iconSpan.innerHTML = isPaused ? ICONS.play(11, '#ffffff') : ICONS.pause(11, '#ffffff');
        }
        if (textSpan) {
          textSpan.textContent = isPaused ? 'Resume' : 'Pause';
        }
        btnPlayPause.classList.toggle('paused', isPaused);
      });
    }

    // Prev
    const btnPrev = this.container.querySelector('#btn-tour-prev');
    if (btnPrev) {
      btnPrev.addEventListener('click', () => {
        this.tourManager.prevChapter();
      });
    }

    // Next
    const btnNext = this.container.querySelector('#btn-tour-next');
    if (btnNext) {
      btnNext.addEventListener('click', () => {
        this.tourManager.nextChapter();
      });
    }

    // Chapter Dots
    this.container.querySelectorAll('.btn-chapter-dot').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const chapIdx = parseInt(target.getAttribute('data-chapter') || '0', 10);
        this.tourManager.jumpToChapter(chapIdx);
      });
    });

    // Speed Selector
    this.container.querySelectorAll('.btn-speed').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const speed = parseFloat(target.getAttribute('data-speed') || '1.0');
        this.tourManager.setSpeed(speed);
        this.container.querySelectorAll('.btn-speed').forEach((b) => b.classList.remove('active'));
        target.classList.add('active');
      });
    });
  }
}
