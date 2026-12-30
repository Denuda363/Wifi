import React, { useEffect, useRef } from 'react';

interface RippleItem {
  x: number;
  y: number;
  size: number;
  tone: 'light' | 'emerald' | 'rose';
}

const MAGNET_RADIUS = 92;
const MAX_PULL_PX = 4;

function isDarkOrSolidButton(el: HTMLElement): 'light' | 'emerald' | 'rose' {
  const cls = el.className || '';
  if (typeof cls === 'string') {
    if (cls.includes('bg-rose-600') || cls.includes('bg-rose-700')) return 'light';
    if (
      cls.includes('bg-emerald-600') ||
      cls.includes('bg-emerald-700') ||
      cls.includes('bg-emerald-800') ||
      cls.includes('bg-slate-900') ||
      cls.includes('bg-slate-800')
    ) {
      return 'light';
    }
    if (cls.includes('rose')) return 'rose';
  }
  return 'emerald';
}

function classifyButtonDepth(btn: HTMLButtonElement): 'solid-emerald' | 'solid-rose' | 'solid-dark' | 'outline' | 'ghost' {
  const cls = typeof btn.className === 'string' ? btn.className : '';
  if (cls.includes('bg-emerald-600') || cls.includes('bg-emerald-700') || cls.includes('bg-emerald-800')) {
    return 'solid-emerald';
  }
  if (cls.includes('bg-rose-600') || cls.includes('bg-rose-700')) {
    return 'solid-rose';
  }
  if (cls.includes('bg-slate-900') || cls.includes('bg-slate-800')) {
    return 'solid-dark';
  }
  if (cls.includes('border') && (cls.includes('bg-white') || cls.includes('bg-emerald-50') || cls.includes('bg-slate-50'))) {
    return 'outline';
  }
  return 'ghost';
}

function isMagneticEligible(btn: HTMLButtonElement): boolean {
  if (btn.disabled) return false;
  if (btn.dataset.nkNoMagnet === '1') return false;
  const role = btn.getAttribute('role');
  if (role === 'option') return false;
  const style = window.getComputedStyle(btn);
  if (style.position === 'absolute' || style.position === 'fixed') return false;
  const rect = btn.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  if (rect.height > 76 || rect.width > 520) return false;
  return true;
}

function isTilt3DCard(el: HTMLElement): boolean {
  const cls = el.className;
  if (typeof cls !== 'string') return false;
  if (el.dataset.nk3dCard === '1') return true;
  const isRounded = cls.includes('rounded-xl') || cls.includes('rounded-2xl');
  if (!isRounded || !cls.includes('border')) return false;
  if (el.getAttribute('role') === 'dialog') return false;
  // Don't tilt dark radar card or deeply nested solid alerts
  if (
    cls.includes('bg-slate-950') ||
    cls.includes('bg-slate-900') ||
    cls.includes('bg-slate-800') ||
    cls.includes('bg-emerald-600') ||
    cls.includes('bg-emerald-700') ||
    cls.includes('bg-emerald-900')
  ) {
    return false;
  }
  if (!cls.includes('bg-white') && !cls.includes('bg-emerald-50') && !cls.includes('bg-slate-50')) {
    return false;
  }
  // Avoid tilting modal sheets so form inputs inside modals feel rock solid
  if (cls.includes('print-receipt-sheet')) return false;
  const rect = el.getBoundingClientRect();
  return rect.width >= 110 && rect.height >= 64;
}

/**
 * NetKelola 3D Spatial Motion Engine
 * - Subtle 3D perspective architectural floor & parallax floating depth rings
 * - Realistic cursor-driven 3D tilt, directional elevation shadows & specular glare on cards
 * - Magnetic proximity pull & physical 3D keycap/glass bevels on buttons
 * - Crisp click ripple waves & ambient emerald cursor aura
 */
export function MotionController() {
  const haloRef = useRef<HTMLDivElement | null>(null);
  const rippleLayerRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const orb1Ref = useRef<HTMLDivElement | null>(null);
  const orb2Ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedQuery.matches) return;

    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    let rafId: number | null = null;
    let pointerX = window.innerWidth * 0.5;
    let pointerY = window.innerHeight * 0.45;
    let haloX = -999;
    let haloY = -999;
    let parallaxX = 0;
    let parallaxY = 0;
    let pointerActive = false;

    const activeMagnets = new Set<HTMLButtonElement>();
    let activeCard: HTMLElement | null = null;

    // Tag buttons with their physical 3D bevel tier via MutationObserver (fast & zero-React-overhead)
    function tagButton(btn: HTMLButtonElement) {
      const depth = classifyButtonDepth(btn);
      if (btn.dataset.nkDepth !== depth) {
        btn.dataset.nkDepth = depth;
      }
    }

    function tagAllButtons(root: ParentNode = document) {
      const btns = root.querySelectorAll('button');
      for (let i = 0; i < btns.length; i++) {
        tagButton(btns[i] as HTMLButtonElement);
      }
    }

    tagAllButtons();

    const observer = new MutationObserver((mutations) => {
      for (let m = 0; m < mutations.length; m++) {
        const added = mutations[m].addedNodes;
        for (let i = 0; i < added.length; i++) {
          const node = added[i];
          if (node.nodeType !== 1) continue;
          const el = node as HTMLElement;
          if (el.tagName === 'BUTTON') {
            tagButton(el as HTMLButtonElement);
          } else {
            tagAllButtons(el);
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    function resetCard() {
      if (activeCard) {
        activeCard.removeAttribute('data-nk-card-hot');
        activeCard.style.removeProperty('--nk-lx');
        activeCard.style.removeProperty('--nk-ly');
        activeCard.style.removeProperty('--nk-rx');
        activeCard.style.removeProperty('--nk-ry');
        activeCard.style.removeProperty('--nk-sx');
        activeCard.style.removeProperty('--nk-sy');
        activeCard.style.removeProperty('--nk-tz');
        activeCard = null;
      }
    }

    function resetAllMagnets() {
      for (const btn of activeMagnets) {
        btn.style.removeProperty('--nk-mx');
        btn.style.removeProperty('--nk-my');
        btn.style.removeProperty('--nk-brx');
        btn.style.removeProperty('--nk-bry');
        btn.style.removeProperty('--nk-glow');
        btn.removeAttribute('data-nk-near');
      }
      activeMagnets.clear();
    }

    function updateSpatial() {
      rafId = null;

      // Normalized cursor offset (-1..1) from viewport center for realistic 3D parallax
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const targetPx = pointerActive ? (pointerX / vw - 0.5) * 2 : 0;
      const targetPy = pointerActive ? (pointerY / vh - 0.5) * 2 : 0;
      parallaxX += (targetPx - parallaxX) * 0.1;
      parallaxY += (targetPy - parallaxY) * 0.1;

      // 1. 3D architectural perspective grid + floating translucent prisms parallax
      if (gridRef.current) {
        gridRef.current.style.transform = `perspective(720px) rotateX(${(62 - parallaxY * 3.5).toFixed(2)}deg) rotateZ(${(parallaxX * -1.8).toFixed(2)}deg) translate3d(${(parallaxX * -16).toFixed(1)}px, ${(parallaxY * -10).toFixed(1)}px, 0)`;
      }
      if (orb1Ref.current) {
        orb1Ref.current.style.transform = `translate3d(${(parallaxX * -28).toFixed(1)}px, ${(parallaxY * -22).toFixed(1)}px, 0) rotateX(${(18 + parallaxY * 14).toFixed(1)}deg) rotateY(${(-22 + parallaxX * 16).toFixed(1)}deg)`;
      }
      if (orb2Ref.current) {
        orb2Ref.current.style.transform = `translate3d(${(parallaxX * 32).toFixed(1)}px, ${(parallaxY * 24).toFixed(1)}px, 0) rotateX(${(-16 + parallaxY * -12).toFixed(1)}deg) rotateY(${(24 + parallaxX * -15).toFixed(1)}deg)`;
      }

      // 2. Smooth ambient cursor aura
      const halo = haloRef.current;
      if (halo && isFinePointer) {
        if (!pointerActive) {
          halo.style.opacity = '0';
        } else {
          if (haloX < -500) {
            haloX = pointerX;
            haloY = pointerY;
          } else {
            haloX += (pointerX - haloX) * 0.18;
            haloY += (pointerY - haloY) * 0.18;
          }
          halo.style.opacity = '1';
          halo.style.transform = `translate3d(${haloX - 170}px, ${haloY - 170}px, 0)`;
        }
      }

      const parallaxSettled =
        Math.abs(targetPx - parallaxX) < 0.008 &&
        Math.abs(targetPy - parallaxY) < 0.008 &&
        (!pointerActive || (Math.abs(pointerX - haloX) < 0.6 && Math.abs(pointerY - haloY) < 0.6));

      if (!parallaxSettled) {
        rafId = requestAnimationFrame(updateSpatial);
      }

      if (!pointerActive || !isFinePointer) return;

      // 3. Realistic cursor-driven 3D tilt + directional cast shadow + specular glare on cards
      const hitEl = document.elementFromPoint(pointerX, pointerY) as HTMLElement | null;
      let nextCard: HTMLElement | null = null;
      if (hitEl) {
        let cur: HTMLElement | null = hitEl;
        let depth = 0;
        while (cur && cur !== document.body && depth < 12) {
          if (isTilt3DCard(cur)) {
            nextCard = cur;
            break;
          }
          cur = cur.parentElement;
          depth++;
        }
      }

      if (activeCard && activeCard !== nextCard) {
        resetCard();
      }
      if (nextCard) {
        const rect = nextCard.getBoundingClientRect();
        const lx = pointerX - rect.left;
        const ly = pointerY - rect.top;
        const nx = (lx / Math.max(rect.width, 1)) * 2 - 1; // -1..1
        const ny = (ly / Math.max(rect.height, 1)) * 2 - 1; // -1..1

        // Scale max tilt inversely by surface area so small KPI cards tilt expressively
        // while wide tables stay rock-solid and razor legible
        const maxAreaFactor = rect.width <= 380 && rect.height <= 260 ? 6.5 : rect.width <= 680 ? 3.2 : 1.35;
        const rx = (-ny * maxAreaFactor).toFixed(2);
        const ry = (nx * maxAreaFactor).toFixed(2);
        const sx = (-nx * 14).toFixed(1);
        const sy = (14 - ny * 10).toFixed(1);
        const tz = rect.width <= 380 ? '14px' : rect.width <= 680 ? '8px' : '4px';

        // If user is actively typing inside this card, keep it completely flat for comfort
        const activeTag = document.activeElement?.tagName;
        const isEditingInside =
          (activeTag === 'INPUT' || activeTag === 'TEXTAREA') &&
          nextCard.contains(document.activeElement);

        nextCard.style.setProperty('--nk-lx', `${Math.round(lx)}px`);
        nextCard.style.setProperty('--nk-ly', `${Math.round(ly)}px`);
        nextCard.style.setProperty('--nk-rx', isEditingInside ? '0deg' : `${rx}deg`);
        nextCard.style.setProperty('--nk-ry', isEditingInside ? '0deg' : `${ry}deg`);
        nextCard.style.setProperty('--nk-sx', `${sx}px`);
        nextCard.style.setProperty('--nk-sy', `${sy}px`);
        nextCard.style.setProperty('--nk-tz', isEditingInside ? '0px' : tz);
        nextCard.setAttribute('data-nk-card-hot', '1');
        activeCard = nextCard;
      }

      // 4. Magnetic 3D button proximity tilt & glow
      const nextMagnets = new Set<HTMLButtonElement>();
      const buttons = document.querySelectorAll('button');
      for (let i = 0; i < buttons.length; i++) {
        const btn = buttons[i] as HTMLButtonElement;
        const rect = btn.getBoundingClientRect();
        if (
          rect.bottom < pointerY - MAGNET_RADIUS ||
          rect.top > pointerY + MAGNET_RADIUS ||
          rect.right < pointerX - MAGNET_RADIUS ||
          rect.left > pointerX + MAGNET_RADIUS
        ) {
          continue;
        }
        if (!isMagneticEligible(btn)) continue;

        tagButton(btn);
        const nearestX = Math.max(rect.left, Math.min(pointerX, rect.right));
        const nearestY = Math.max(rect.top, Math.min(pointerY, rect.bottom));
        const dist = Math.hypot(pointerX - nearestX, pointerY - nearestY);

        if (dist <= MAGNET_RADIUS) {
          const proximity = 1 - dist / MAGNET_RADIUS;
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;
          const dx = pointerX - centerX;
          const dy = pointerY - centerY;
          const len = Math.hypot(dx, dy) || 1;
          const pullStrength = Math.pow(proximity, 1.3) * MAX_PULL_PX;
          const mx = (dx / len) * Math.min(pullStrength, Math.abs(dx) * 0.14 + 0.01);
          const my = (dy / len) * Math.min(pullStrength, Math.abs(dy) * 0.14 + 0.01);
          const brx = Math.max(-7, Math.min(7, (-dy / Math.max(rect.height, 24)) * 6 * proximity));
          const bry = Math.max(-9, Math.min(9, (dx / Math.max(rect.width, 40)) * 6 * proximity));

          btn.style.setProperty('--nk-mx', `${mx.toFixed(2)}px`);
          btn.style.setProperty('--nk-my', `${my.toFixed(2)}px`);
          btn.style.setProperty('--nk-brx', `${brx.toFixed(2)}deg`);
          btn.style.setProperty('--nk-bry', `${bry.toFixed(2)}deg`);
          btn.style.setProperty('--nk-glow', proximity.toFixed(2));
          btn.setAttribute('data-nk-near', '1');
          nextMagnets.add(btn);
        }
      }

      for (const oldBtn of activeMagnets) {
        if (!nextMagnets.has(oldBtn)) {
          oldBtn.style.removeProperty('--nk-mx');
          oldBtn.style.removeProperty('--nk-my');
          oldBtn.style.removeProperty('--nk-brx');
          oldBtn.style.removeProperty('--nk-bry');
          oldBtn.style.removeProperty('--nk-glow');
          oldBtn.removeAttribute('data-nk-near');
        }
      }
      activeMagnets.clear();
      for (const b of nextMagnets) activeMagnets.add(b);
    }

    function scheduleUpdate() {
      if (rafId === null) {
        rafId = requestAnimationFrame(updateSpatial);
      }
    }

    function onPointerMove(e: PointerEvent) {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      pointerX = e.clientX;
      pointerY = e.clientY;
      pointerActive = true;
      scheduleUpdate();
    }

    function onPointerLeave() {
      pointerActive = false;
      resetCard();
      resetAllMagnets();
      scheduleUpdate();
    }

    function spawnRipple(item: RippleItem) {
      const layer = rippleLayerRef.current;
      if (!layer) return;
      const el = document.createElement('span');
      el.className = `nk-click-ripple nk-click-ripple-${item.tone}`;
      el.style.width = `${item.size}px`;
      el.style.height = `${item.size}px`;
      el.style.left = `${item.x - item.size / 2}px`;
      el.style.top = `${item.y - item.size / 2}px`;
      layer.appendChild(el);
      window.setTimeout(() => {
        el.remove();
      }, 560);
    }

    function onPointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest('button') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      const rect = btn.getBoundingClientRect();
      const size = Math.max(48, Math.min(180, Math.max(rect.width, rect.height) * 1.15));
      spawnRipple({
        x: e.clientX,
        y: e.clientY,
        size,
        tone: isDarkOrSolidButton(btn),
      });
    }

    function onScrollOrResize() {
      if (!pointerActive) return;
      scheduleUpdate();
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    // Initial gentle pose for the 3D background depth stage
    scheduleUpdate();

    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScrollOrResize, { capture: true });
      window.removeEventListener('resize', onScrollOrResize);
      resetCard();
      resetAllMagnets();
    };
  }, []);

  return (
    <>
      {/* Subtle 3D architectural perspective floor & floating prism depth layer */}
      <div
        aria-hidden="true"
        className="nk-3d-stage no-print pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div ref={gridRef} className="nk-3d-grid" />
        <div ref={orb1Ref} className="nk-3d-prism nk-3d-prism-a" />
        <div ref={orb2Ref} className="nk-3d-prism nk-3d-prism-b" />
      </div>

      {/* Cursor-following emerald ambient glow */}
      <div
        ref={haloRef}
        aria-hidden="true"
        className="nk-cursor-halo no-print pointer-events-none fixed left-0 top-0 z-[2] h-[340px] w-[340px] rounded-full opacity-0"
      />

      {/* Global tactile click ripple layer */}
      <div
        ref={rippleLayerRef}
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-0 z-[999] overflow-hidden"
      />
    </>
  );
}
