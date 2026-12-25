/* ============================================================================
 * hud_controls.js — Contrôles universels pour toutes les vues 3D / 360°
 * - Force preserveDrawingBuffer:true sur WebGL pour des captures d'écran fiables
 * - Bouton "Capture d'écran" (PNG propre sans interface, raccourci P)
 * - Bouton "Afficher / Cacher les contrôles" (raccourci H)
 * - Auto-transparence des panneaux de contrôle après 10 s + réapparition au survol
 * ============================================================================ */
(function () {
  'use strict';
  if (window.__MT_HUD_CONTROLS_LOADED__) return;
  window.__MT_HUD_CONTROLS_LOADED__ = true;

  // 1. Patch WebGL getContext early so canvas.toDataURL() NEVER returns black
  try {
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
        attrs = Object.assign({}, attrs || {}, { preserveDrawingBuffer: true });
      }
      return origGetContext.call(this, type, attrs);
    };
  } catch (e) {
    console.warn('[hud_controls] getContext patch skipped:', e);
  }

  const IDLE_MS = 10000; // 10 seconds before panels become nearly transparent
  const PANEL_SELECTORS = [
    '.topbar',
    '#topHud',
    '.panel',
    '#bottomDock',
    '.bottom-dock',
    '#optionsDrawer',
    '.options-drawer',
    '#joysticksWrap',
    '.joysticks-wrap',
    '#disclaimerPill',
    '.disclaimer-pill',
    '#measureToast',
    '.measure-toast',
    '.sse-ui',
    '[id^="mt-"]',
    '[class^="mt-bar"]',
    '[class*=" mt-bar"]',
    '[id*="maison-"]',
    '.maison-bar',
    '.maison-hud',
    '.room-bar',
    '.orbit-bar',
    '.ctrl-bar',
    '.hud-bar',
  ];

  function injectStyles() {
    if (document.getElementById('mtHudControlsStyle')) return;
    const style = document.createElement('style');
    style.id = 'mtHudControlsStyle';
    style.textContent = `
      .mt-hud-fadeable {
        transition: opacity 0.45s ease !important;
      }
      body.mt-hud-idle .mt-hud-fadeable,
      body.mt-hud-idle #mtHudQuickTools {
        opacity: 0.14 !important;
      }
      body.mt-hud-idle .mt-hud-fadeable:hover,
      body.mt-hud-idle .mt-hud-fadeable:focus-within,
      body.mt-hud-idle #mtHudQuickTools:hover,
      body.mt-hud-idle #mtHudQuickTools:focus-within {
        opacity: 1 !important;
      }
      body.mt-hud-hidden .mt-hud-fadeable {
        opacity: 0 !important;
        pointer-events: none !important;
        visibility: hidden !important;
      }
      #mtHudQuickTools {
        position: fixed;
        right: 12px;
        bottom: max(74px, calc(env(safe-area-inset-bottom) + 72px));
        z-index: 9500;
        display: flex;
        flex-direction: column;
        gap: 6px;
        pointer-events: auto;
        transition: opacity 0.45s ease !important;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      }
      .mt-qbtn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 36px;
        padding: 0 12px;
        border-radius: 18px;
        background: rgba(14, 18, 28, 0.84);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: #eef3fa;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
        transition: background 0.16s, border-color 0.16s, transform 0.1s;
        touch-action: manipulation;
      }
      .mt-qbtn:hover {
        background: rgba(28, 36, 52, 0.94);
        border-color: rgba(255, 157, 82, 0.85);
      }
      .mt-qbtn:active {
        transform: scale(0.96);
      }
      .mt-qbtn.mt-qbtn-active {
        background: linear-gradient(135deg, #ff7b24 0%, #e95905 100%);
        border-color: rgba(255, 200, 150, 0.9);
        color: #fff;
      }
      #mtShotFlash {
        position: fixed;
        inset: 0;
        z-index: 9998;
        background: #ffffff;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.22s ease-out;
      }
      #mtShotToast {
        position: fixed;
        left: 50%;
        top: max(18px, env(safe-area-inset-top));
        transform: translateX(-50%) translateY(-12px);
        z-index: 9999;
        padding: 9px 16px;
        border-radius: 20px;
        background: rgba(14, 18, 28, 0.92);
        border: 1px solid rgba(255, 157, 82, 0.75);
        color: #fff;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
        font-size: 13px;
        font-weight: 700;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.25s ease, transform 0.25s ease;
      }
      #mtShotToast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }
      @media (max-width: 960px), (max-height: 560px) {
        #mtHudQuickTools {
          right: 8px;
          bottom: max(50px, calc(env(safe-area-inset-bottom) + 48px));
          flex-direction: row;
          gap: 5px;
        }
        .mt-qbtn {
          width: 34px;
          height: 34px;
          padding: 0;
          border-radius: 50%;
          font-size: 15px;
        }
        .mt-qbtn-lbl {
          display: none;
        }
      }
    `;
    document.head.appendChild(style);
  }

  let idleTimer = null;
  let hudHidden = false;
  let toastTimer = null;

  function wakeHud() {
    document.body.classList.remove('mt-hud-idle');
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      document.body.classList.add('mt-hud-idle');
    }, IDLE_MS);
  }

  function showToast(msg) {
    let t = document.getElementById('mtShotToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'mtShotToast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  function isExcludedElement(el) {
    if (!el || el.nodeType !== 1) return true;
    const id = (el.id || '').toLowerCase();
    const cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
    if (
      id === 'mthudquicktools' ||
      id === 'mtshotflash' ||
      id === 'mtshottoast' ||
      id === 'canvaswrap' ||
      id === 'overlay3d' ||
      id === 'loaderoverlay' ||
      id === 'loaderpill' ||
      cls.includes('loader-overlay') ||
      cls.includes('loader-pill') ||
      el.tagName === 'CANVAS' ||
      el.tagName === 'SCRIPT' ||
      el.tagName === 'STYLE'
    ) {
      return true;
    }
    return false;
  }

  function tagControlPanels() {
    const candidates = new Set();
    for (const sel of PANEL_SELECTORS) {
      try {
        document.querySelectorAll(sel).forEach((el) => candidates.add(el));
      } catch (_) {}
    }
    // Also detect any fixed-position floating HUD overlay directly under body (e.g. SuperSplat / custom bars)
    Array.from(document.body.children).forEach((el) => {
      if (isExcludedElement(el)) return;
      try {
        const st = window.getComputedStyle(el);
        if (st.position === 'fixed' && !el.querySelector('canvas')) {
          candidates.add(el);
        }
      } catch (_) {}
    });

    candidates.forEach((el) => {
      if (isExcludedElement(el)) return;
      if (el.dataset.mtHudTagged === '1') return;
      el.dataset.mtHudTagged = '1';
      el.classList.add('mt-hud-fadeable');
      el.addEventListener('pointerenter', wakeHud, { passive: true });
      el.addEventListener('pointermove', wakeHud, { passive: true });
      el.addEventListener('pointerdown', wakeHud, { passive: true });
      el.addEventListener('touchstart', wakeHud, { passive: true });
      el.addEventListener('focusin', wakeHud, { passive: true });
    });
  }

  function takeScreenshot() {
    // Find the largest visible canvas on the page
    const canvases = Array.from(document.querySelectorAll('canvas')).filter(
      (c) => c.width > 0 && c.height > 0 && window.getComputedStyle(c).display !== 'none'
    );
    canvases.sort((a, b) => b.width * b.height - a.width * a.height);
    const canvas = canvases[0];
    if (!canvas) {
      showToast('Aucune vue 3D à capturer');
      return;
    }

    const doCapture = () => {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
        const pageSlug = (location.pathname.split('/').pop() || 'vue3d').replace(/\.html$/i, '').replace(/[^a-z0-9_-]/gi, '_');
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `visite-3d-${pageSlug}-${stamp}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();

        // Subtle camera-shutter flash
        let flash = document.getElementById('mtShotFlash');
        if (!flash) {
          flash = document.createElement('div');
          flash.id = 'mtShotFlash';
          document.body.appendChild(flash);
        }
        flash.style.opacity = '0.55';
        requestAnimationFrame(() => {
          setTimeout(() => {
            flash.style.opacity = '0';
          }, 60);
        });
        showToast("📷 Capture d'écran enregistrée");
      } catch (err) {
        console.error('[hud_controls] Screenshot error:', err);
        showToast("Impossible de capturer l'écran");
      }
    };

    // Wait one animation frame so the latest frame is freshly drawn
    requestAnimationFrame(doCapture);
  }

  function setHudHidden(hidden) {
    hudHidden = !!hidden;
    document.body.classList.toggle('mt-hud-hidden', hudHidden);
    const btn = document.getElementById('mtHudToggleBtn');
    if (btn) {
      btn.innerHTML = hudHidden
        ? '👁️<span class="mt-qbtn-lbl"> Contrôles</span>'
        : '🙈<span class="mt-qbtn-lbl"> Masquer</span>';
      btn.classList.toggle('mt-qbtn-active', hudHidden);
      btn.title = hudHidden
        ? 'Réafficher les boutons de contrôle (H)'
        : 'Cacher les boutons de contrôle (H)';
    }
    wakeHud();
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (ok) resolve();
        else reject(new Error('execCommand copy failed'));
      } catch (e) {
        reject(e);
      }
    });
  }

  function buildShareableViewUrl() {
    const url = new URL(location.href);
    let camVal = null;

    if (window.__MT_VIEW_STATE__ && typeof window.__MT_VIEW_STATE__.get === 'function') {
      const st = window.__MT_VIEW_STATE__.get();
      if (st && st.cam) camVal = st.cam;
      if (st && st.extraParams) {
        Object.entries(st.extraParams).forEach(([k, v]) => {
          if (v === null || v === undefined || v === '') url.searchParams.delete(k);
          else url.searchParams.set(k, String(v));
        });
      }
    } else if (window.__mtHandle && window.__mtHandle.viewer && window.__mtHandle.viewer.cameraManager) {
      // Fallback for standalone SuperSplat 3DGS HTML pages
      const cam = window.__mtHandle.viewer.cameraManager.camera;
      if (cam && cam.position && cam.angles) {
        const r = (n) => Number(n).toFixed(3);
        const d = (n) => Number(n).toFixed(2);
        camVal = [r(cam.position.x), r(cam.position.y), r(cam.position.z), d(cam.angles.x), d(cam.angles.y), d(cam.fov || 60)].join(',');
      }
    }

    if (camVal) {
      url.searchParams.set('cam', camVal);
    }
    return url.toString();
  }

  function copyViewLink() {
    const shareUrl = buildShareableViewUrl();
    copyTextToClipboard(shareUrl)
      .then(() => showToast('🔗 URL de cette vue copiée !'))
      .catch(() => {
        window.prompt('Copiez ce lien vers la vue exacte :', shareUrl);
      });
  }

  // Fallback auto-restore for standalone SuperSplat 3DGS pages (01..03_*.html) that don't register __MT_VIEW_STATE__
  function tryFallback3dgsRestore() {
    const camStr = new URLSearchParams(location.search).get('cam');
    if (!camStr || window.__MT_VIEW_STATE__) return;
    const parts = camStr.split(',').map(Number);
    if (parts.length < 6 || parts.some((n) => !Number.isFinite(n))) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      if (window.__MT_VIEW_STATE__ || tries > 60) { clearInterval(timer); return; }
      const h = window.__mtHandle;
      if (h && h.viewer && h.viewer.cameraManager && h.viewer.cameraManager.camera) {
        clearInterval(timer);
        setTimeout(() => {
          const cam = h.viewer.cameraManager.camera;
          cam.position.set(parts[0], parts[1], parts[2]);
          cam.angles.set(parts[3], parts[4], 0);
          cam.fov = parts[5];
          if (h.state) { h.state.cameraMode = 'fly'; h.state.animationPaused = true; }
          h.viewer.cameraManager.snap();
          if (h.app) h.app.renderNextFrame = true;
        }, 250);
      }
    }, 250);
  }

  function mountToolbar() {
    if (document.getElementById('mtHudQuickTools')) return;
    injectStyles();

    const wrap = document.createElement('div');
    wrap.id = 'mtHudQuickTools';

    const btnShot = document.createElement('button');
    btnShot.id = 'mtHudScreenshotBtn';
    btnShot.type = 'button';
    btnShot.className = 'mt-qbtn';
    btnShot.innerHTML = '📷<span class="mt-qbtn-lbl"> Capture</span>';
    btnShot.title = "Prendre une capture d'écran PNG sans les contrôles (P)";
    btnShot.addEventListener('click', (e) => {
      e.stopPropagation();
      wakeHud();
      takeScreenshot();
    });

    const btnLink = document.createElement('button');
    btnLink.id = 'mtHudCopyLinkBtn';
    btnLink.type = 'button';
    btnLink.className = 'mt-qbtn';
    btnLink.innerHTML = '🔗<span class="mt-qbtn-lbl"> Copier vue</span>';
    btnLink.title = 'Copier une URL qui rouvre exactement cette vue (angle, zoom, altitude) (L)';
    btnLink.addEventListener('click', (e) => {
      e.stopPropagation();
      wakeHud();
      copyViewLink();
    });

    const btnToggle = document.createElement('button');
    btnToggle.id = 'mtHudToggleBtn';
    btnToggle.type = 'button';
    btnToggle.className = 'mt-qbtn';
    btnToggle.innerHTML = '🙈<span class="mt-qbtn-lbl"> Masquer</span>';
    btnToggle.title = 'Cacher les boutons de contrôle (H)';
    btnToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setHudHidden(!hudHidden);
    });

    wrap.appendChild(btnShot);
    wrap.appendChild(btnLink);
    wrap.appendChild(btnToggle);
    wrap.addEventListener('pointerenter', wakeHud, { passive: true });
    wrap.addEventListener('pointerdown', wakeHud, { passive: true });
    wrap.addEventListener('touchstart', wakeHud, { passive: true });
    document.body.appendChild(wrap);

    // Keyboard shortcuts: H = hide/show controls, P = screenshot, L = copy view URL
    window.addEventListener('keydown', (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = (e.key || '').toLowerCase();
      if (k === 'h') {
        setHudHidden(!hudHidden);
      } else if (k === 'p') {
        takeScreenshot();
      } else if (k === 'l') {
        copyViewLink();
      }
    });

    tagControlPanels();
    // Observe dynamically mounted HUD bars (e.g. SuperSplat / initMaisonTour / async viewers)
    const mo = new MutationObserver(() => tagControlPanels());
    mo.observe(document.body, { childList: true, subtree: false });
    setTimeout(tagControlPanels, 800);
    setTimeout(tagControlPanels, 2500);
    tryFallback3dgsRestore();
    wakeHud();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountToolbar, { once: true });
  } else {
    mountToolbar();
  }
})();
