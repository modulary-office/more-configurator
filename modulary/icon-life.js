/* MODULARY / MORE · icon life
   Every line icon in the brand's drawing language answers the pointer the same way: when its link or card is hovered or focused,
   the lines are drawn again and the yellow parts settle back in, with a small lift. On touch screens, where nothing hovers,
   each icon redraws itself once in a while instead. Icons that already carry their own animation (.mr-cat) are left alone.
   Honours prefers-reduced-motion and the sites' "stop animations" accessibility switch. */
(() => {
  if (window.__iconLife) return; window.__iconLife = 1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; if (calm) return;
  const css = `
.icl-host .icl{transition:transform .35s cubic-bezier(.2,.7,.2,1)}
@media (hover:hover){
.icl-host:hover .icl,.icl-host:focus-visible .icl,.icl-host:focus-within .icl{transform:translateY(-4px)}
.icl-host:hover .icl-ln,.icl-host:focus-visible .icl-ln,.icl-host:focus-within .icl-ln{animation:iclDraw .85s cubic-bezier(.3,.6,.2,1) both;animation-delay:calc(var(--j,0) * 45ms)}
.icl-host:hover .icl-fl,.icl-host:focus-visible .icl-fl,.icl-host:focus-within .icl-fl{animation:iclPop .6s cubic-bezier(.2,.7,.2,1) both;animation-delay:calc(var(--j,0) * 45ms + 260ms)}
}
@media (hover:none){
.icl.icl-on .icl-ln{animation:iclWave 9s cubic-bezier(.3,.6,.2,1) infinite;animation-delay:calc(var(--w,2s) + var(--j,0) * 45ms)}
}
@keyframes iclDraw{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}
@keyframes iclWave{0%{stroke-dasharray:1;stroke-dashoffset:1}9%,100%{stroke-dasharray:1;stroke-dashoffset:0}}
@keyframes iclPop{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:none}}
.icl-fl{transform-box:fill-box;transform-origin:center}
html.a11y-still .icl,html.a11y-still .icl *,html.mra-still .icl,html.mra-still .icl *{animation:none!important;transition:none!important;transform:none!important}
@media (prefers-reduced-motion: reduce){.icl,.icl *{animation:none!important;transition:none!important;transform:none!important}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const SKIP = '.mcs-ic,header,footer,button,[role=button],#wpadminbar,.main-navigation,.elementor-nav-menu,.mshr,.mrcfg,#mrcfg,#mb3d,.mb3d-art,.mr-plan,.mbf,.mbv,.mra,.pojo-a11y-toolbar-toggle,.elementor-social-icon,.elementor-icon-list-icon,.elementor-accordion-icon,.cart,.star-rating,.onsale,.elementor-shape,.swiper,.mc-sis,.mx-sis';
  const SHAPES = 'path,line,polyline,polygon,rect,circle,ellipse';
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('icl-on', e.isIntersecting)), { threshold: .4 }) : null;
  let n = 0;
  const painted = (el, prop) => { const v = getComputedStyle(el)[prop]; return v && v !== 'none' && v !== 'rgba(0, 0, 0, 0)' && v !== 'transparent'; };
  function adopt(svg) {
    if (svg.classList.contains('icl') || svg.dataset.icl) return; svg.dataset.icl = 1;
    const cl = svg.getAttribute('class') || '';
    if (/\bmr-cat\b|e-font-icon|ast-|dashicon|wp-/.test(cl) || svg.closest(SKIP)) return;
    const r = svg.getBoundingClientRect(); if (r.width < 28 || r.width > 280 || r.height < 24 || r.height > 280) return;
    const shapes = [...svg.querySelectorAll(SHAPES)]; if (shapes.length < 2 || shapes.length > 80) return;
    if ([svg, ...svg.querySelectorAll('*')].some(e => getComputedStyle(e).animationName !== 'none')) return;   /* it already moves by itself */
    const lines = shapes.filter(s => painted(s, 'stroke')); if (lines.length < 2) return;
    shapes.forEach((s, j) => { s.style.setProperty('--j', j);
      if (painted(s, 'stroke')) { if (!s.hasAttribute('pathLength')) s.setAttribute('pathLength', '1'); s.classList.add('icl-ln'); }
      if (painted(s, 'fill')) s.classList.add('icl-fl'); });
    svg.classList.add('icl'); svg.style.setProperty('--w', (2 + (n++ % 8) * .45).toFixed(2) + 's'); svg.style.overflow = 'visible';
    const up = svg.parentElement, host = (up && up.closest('a,.elementor-icon-box-wrapper,.elementor-image-box-wrapper,li,[class*="card"],[class*="-ic"]')) || up; host.classList.add('icl-host');
    if (io) io.observe(svg);
  }
  const scan = () => document.querySelectorAll('main svg, .elementor svg, .entry-content svg, .site-content svg').forEach(adopt);
  const go = () => { scan(); setTimeout(scan, 1500); setTimeout(scan, 4000); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
