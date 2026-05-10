/**
 * Movix TizenBrew — inject.js v3
 * Basé sur le HTML réel du player Movix
 *
 * Stratégie :
 *  - Navigation D-pad    → algorithme directionnel sur éléments focusables
 *  - Player play/pause   → video.play() / video.pause() directement (plus fiable que les boutons)
 *  - Player seek         → video.currentTime += / -= 10
 *  - Retour player       → bouton "← Retour" (button.absolute.top-4.left-4)
 *  - Touches couleurs    → raccourcis Recherche / Accueil / À voir / Favoris
 */

(function () {
  "use strict";

  // ── Keycodes Samsung Tizen ─────────────────────────────────────────────────
  const KEY = {
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40,
    ENTER: 13,
    BACK: 10009, RETURN: 10182,
    PLAY_PAUSE: 10252, PLAY: 415, PAUSE: 19,
    FF: 417, RW: 412, STOP: 413,
    RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
    SPACE: 32,
  };

  // ── Sélecteurs focusables pour la navigation hors player ──────────────────
  const FOCUSABLE = [
    "nav a", "header a",
    "input[type='search']", "input[placeholder]",
    "button:not([disabled])",
    "[role='button']", "[role='tab']",
    "a[href]",
  ].join(", ");

  let currentFocus = null;
  let initialized  = false;
  let lastPath     = location.pathname;

  // ── Utilitaires ────────────────────────────────────────────────────────────

  function isVisible(el) {
    const r = el.getBoundingClientRect();
    const s = window.getComputedStyle(el);
    return r.width > 0 && r.height > 0
      && s.visibility !== "hidden"
      && s.display    !== "none"
      && s.opacity    !== "0"
      && !el.hasAttribute("disabled");
  }

  function getFocusable() {
    return Array.from(document.querySelectorAll(FOCUSABLE)).filter(isVisible);
  }

  function center(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  // ── Navigation directionnelle ──────────────────────────────────────────────

  function findNext(dir) {
    const els = getFocusable();
    if (!els.length) return null;
    if (!currentFocus || !document.contains(currentFocus)) return els[0];

    const cc = center(currentFocus);
    let best = null, bestScore = Infinity;

    for (const el of els) {
      if (el === currentFocus) continue;
      const ec = center(el);
      const dx = ec.x - cc.x, dy = ec.y - cc.y;
      let ok = false, primary = 0, secondary = 0;

      switch (dir) {
        case "left":  ok = dx < -5; primary = -dx; secondary = Math.abs(dy); break;
        case "right": ok = dx >  5; primary =  dx; secondary = Math.abs(dy); break;
        case "up":    ok = dy < -5; primary = -dy; secondary = Math.abs(dx); break;
        case "down":  ok = dy >  5; primary =  dy; secondary = Math.abs(dx); break;
      }
      if (!ok) continue;
      const score = primary + secondary * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    return best;
  }

  function setFocus(el) {
    if (!el) return;
    if (currentFocus) {
      currentFocus.classList.remove("tz-focus");
      currentFocus.removeAttribute("data-tz");
    }
    currentFocus = el;
    el.classList.add("tz-focus");
    el.setAttribute("data-tz", "1");
    el.focus({ preventScroll: true });
    el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }

  function navigate(dir) {
    const n = findNext(dir);
    if (n) setFocus(n);
  }

  // ── Détection page ─────────────────────────────────────────────────────────

  function detectPage() {
    const p = location.pathname;
    if (p.includes("/watch") || p.includes("/player") || p.includes("/lecture")) return "player";
    if (p.includes("/search") || p.includes("/recherche")) return "search";
    if (p.includes("/movie") || p.includes("/film") || p.includes("/serie") || p.includes("/show") || p.includes("/anime")) return "detail";
    return "home";
  }

  // ── Player : manipulation directe de la balise <video> ────────────────────
  //
  // D'après le HTML : <video class="w-full h-full object-contain ...">
  // Directement dans le DOM, pas dans un shadow DOM ni iframe.
  // Beaucoup plus fiable que de cliquer sur des boutons aux classes Tailwind instables.

  function getVideo() {
    return document.querySelector("video");
  }

  function togglePlayPause() {
    const v = getVideo();
    if (!v) return false;
    if (v.paused) v.play();
    else          v.pause();
    return true;
  }

  function seek(sec) {
    const v = getVideo();
    if (!v) return false;
    v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + sec));
    return true;
  }

  // Bouton "← Retour" du player : button.absolute.top-4.left-4
  // C'est le seul bouton avec aria-hidden="false" et la classe "absolute top-4 left-4"
  function clickRetour() {
    // Cherche le bouton Retour par son contenu texte ou ses classes de position
    const btns = document.querySelectorAll("button");
    for (const b of btns) {
      if (b.textContent.trim().includes("Retour") || b.querySelector("path[d*='M10 19l-7-7']")) {
        b.click();
        return true;
      }
    }
    window.history.back();
    return true;
  }

  function handlePlayerKeys(kc) {
    switch (kc) {
      case KEY.SPACE:
      case KEY.PLAY_PAUSE:
        return togglePlayPause();

      case KEY.PLAY:
        return (getVideo()?.play(), true);

      case KEY.PAUSE:
        return (getVideo()?.pause(), true);

      case KEY.RIGHT:
      case KEY.FF:
        return seek(+10);

      case KEY.LEFT:
      case KEY.RW:
        return seek(-10);

      case KEY.UP:
        // Volume +
        const v = getVideo();
        if (v) { v.volume = Math.min(1, v.volume + 0.1); return true; }
        return false;

      case KEY.DOWN:
        // Volume -
        const v2 = getVideo();
        if (v2) { v2.volume = Math.max(0, v2.volume - 0.1); return true; }
        return false;

      case KEY.STOP:
        const v3 = getVideo();
        if (v3) { v3.pause(); v3.currentTime = 0; return true; }
        return false;

      case KEY.BACK:
      case KEY.RETURN:
        return clickRetour();

      case KEY.ENTER:
        return togglePlayPause();
    }
    return false;
  }

  // ── Raccourcis touches couleurs ────────────────────────────────────────────

  function handleColorKeys(kc) {
    switch (kc) {
      case KEY.RED:
        const inp = document.querySelector("input[type='search'], input[placeholder*='film'], input[placeholder*='Rechercher']");
        if (inp) { setFocus(inp); inp.click(); return true; }
        const sl = document.querySelector("a[href*='search'], a[href*='recherche']");
        if (sl) { sl.click(); return true; }
        return false;

      case KEY.GREEN:
        const hl = document.querySelector("a[href='/'], [class*='logo'] a, .logo a");
        if (hl) { hl.click(); return true; }
        return false;

      case KEY.YELLOW:
        // Bouton "À voir" page film
        const btns = Array.from(document.querySelectorAll("button"));
        const aVoir = btns.find(b => b.textContent.trim().includes("À voir") || b.textContent.trim().includes("voir"));
        if (aVoir) { aVoir.click(); return true; }
        return false;

      case KEY.BLUE:
        // Bouton "Favoris" page film
        const btns2 = Array.from(document.querySelectorAll("button"));
        const fav = btns2.find(b => b.textContent.trim().includes("Favoris"));
        if (fav) { fav.click(); return true; }
        return false;
    }
    return false;
  }

  // ── Handler principal ──────────────────────────────────────────────────────

  function onKeyDown(e) {
    const kc   = e.keyCode;
    const page = detectPage();

    // Dans le player : tout est géré par handlePlayerKeys
    if (page === "player") {
      if (handlePlayerKeys(kc)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      return; // Laisse passer les touches non gérées (ex: touches système)
    }

    // Touches couleurs sur toutes les pages hors player
    if ([KEY.RED, KEY.GREEN, KEY.YELLOW, KEY.BLUE].includes(kc)) {
      if (handleColorKeys(kc)) { e.preventDefault(); return; }
    }

    // Navigation D-pad
    switch (kc) {
      case KEY.LEFT:  navigate("left");  e.preventDefault(); break;
      case KEY.RIGHT: navigate("right"); e.preventDefault(); break;
      case KEY.UP:    navigate("up");    e.preventDefault(); break;
      case KEY.DOWN:  navigate("down");  e.preventDefault(); break;

      case KEY.ENTER:
      case KEY.SPACE:
        if (currentFocus) {
          const tag = currentFocus.tagName.toLowerCase();
          if (tag === "input") { currentFocus.focus(); currentFocus.click(); }
          else currentFocus.click();
          e.preventDefault();
        }
        break;

      case KEY.BACK:
      case KEY.RETURN:
        window.history.back();
        e.preventDefault();
        break;
    }
  }

  // ── Focus initial selon la page ────────────────────────────────────────────

  function initFocus() {
    setTimeout(() => {
      const page = detectPage();
      let target = null;

      if (page === "player") {
        // Dans le player, on ne met pas de focus visuel —
        // les touches sont gérées directement sur la vidéo
        return;
      } else if (page === "detail") {
        // Bouton "Regarder" (rouge, premier gros bouton)
        const btns = Array.from(document.querySelectorAll("button"));
        target = btns.find(b => b.textContent.trim().includes("Regarder"));
      } else if (page === "search") {
        target = document.querySelector("input[type='search'], input[placeholder]");
      } else {
        // Accueil : bouton "Lecture" du hero
        const btns = Array.from(document.querySelectorAll("button"));
        target = btns.find(b => b.textContent.trim().includes("Lecture"));
      }

      const els = getFocusable();
      if (target && isVisible(target)) setFocus(target);
      else if (els.length) setFocus(els[0]);
    }, 700);
  }

  // ── Observer SPA React Router ──────────────────────────────────────────────

  function setupObserver() {
    setInterval(() => {
      if (location.pathname !== lastPath) {
        lastPath = location.pathname;
        currentFocus = null;
        initFocus();
      }
    }, 250);

    new MutationObserver((ms) => {
      if (ms.some(m => m.addedNodes.length > 3)
          && (!currentFocus || !document.contains(currentFocus))
          && detectPage() !== "player") {
        initFocus();
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  // ── Enregistrement touches Tizen ──────────────────────────────────────────

  function registerKeys() {
    try {
      if (window.tizen?.inputdevice) {
        ["ColorF0Red","ColorF1Green","ColorF2Yellow","ColorF3Blue",
         "MediaPlay","MediaPause","MediaStop","MediaFastForward","MediaRewind","MediaPlayPause"]
        .forEach(k => { try { window.tizen.inputdevice.registerKey(k); } catch(e){} });
      }
    } catch(e) {}
  }

  // ── Init ──────────────────────────────────────────────────────────────────

  function init() {
    if (initialized) return;
    initialized = true;
    registerKeys();
    document.addEventListener("keydown", onKeyDown, true);
    setupObserver();
    initFocus();
    console.log("[Movix TizenBrew v3] ✓ page:", detectPage());
  }

  document.readyState === "loading"
    ? document.addEventListener("DOMContentLoaded", init)
    : init();

})();
