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
      @media (max-width: 640px) {
        #mtHudQuickTools {
          right: 8px;
          bottom: max(108px, calc(env(safe-area-inset-bottom) + 106px));
        }
        .mt-qbtn {
          height: 34px;
          padding: 0 10px;
          font-size: 12px;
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
      btn.textContent = hudHidden ? '👁️ Contrôles' : '🙈 Masquer';
      btn.classList.toggle('mt-qbtn-active', hudHidden);
      btn.title = hudHidden
        ? 'Réafficher les boutons de contrôle (H)'
        : 'Cacher les boutons de contrôle (H)';
    }
    wakeHud();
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
    btnShot.textContent = '📷 Capture';
    btnShot.title = "Prendre une capture d'écran PNG sans les contrôles (P)";
    btnShot.addEventListener('click', (e) => {
      e.stopPropagation();
      wakeHud();
      takeScreenshot();
    });

    const btnToggle = document.createElement('button');
    btnToggle.id = 'mtHudToggleBtn';
    btnToggle.type = 'button';
    btnToggle.className = 'mt-qbtn';
    btnToggle.textContent = '🙈 Masquer';
    btnToggle.title = 'Cacher les boutons de contrôle (H)';
    btnToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setHudHidden(!hudHidden);
    });

    wrap.appendChild(btnShot);
    wrap.appendChild(btnToggle);
    wrap.addEventListener('pointerenter', wakeHud, { passive: true });
    wrap.addEventListener('pointerdown', wakeHud, { passive: true });
    wrap.addEventListener('touchstart', wakeHud, { passive: true });
    document.body.appendChild(wrap);

    // Keyboard shortcuts: H = hide/show controls, P = screenshot (ignore when typing in inputs)
    window.addEventListener('keydown', (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = (e.key || '').toLowerCase();
      if (k === 'h') {
        setHudHidden(!hudHidden);
      } else if (k === 'p') {
        takeScreenshot();
      }
    });

    tagControlPanels();
    // Observe dynamically mounted HUD bars (e.g. SuperSplat / initMaisonTour / async viewers)
    const mo = new MutationObserver(() => tagControlPanels());
    mo.observe(document.body, { childList: true, subtree: false });
    setTimeout(tagControlPanels, 800);
    setTimeout(tagControlPanels, 2500);
    wakeHud();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountToolbar, { once: true });
  } else {
    mountToolbar();
  }
})();
