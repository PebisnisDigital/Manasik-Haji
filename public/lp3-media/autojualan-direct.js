(() => {
  const hero = document.querySelector('#hajji-brand-hero');
  const page = document.querySelector('.main-page.page-section');
  const faq = document.querySelector('#faq');
  const anchors = [...document.querySelectorAll('[data-aj-retired-step]')];
  if (hero && page && faq && anchors.length === 4) {
    let pending = false;
    const align = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const pr = page.getBoundingClientRect();
        const heroEnd = hero.getBoundingClientRect().bottom;
        const bodyOffset = Math.max(...anchors.map(el => el.getBoundingClientRect().bottom)) - pr.top;
        const margin = parseFloat(getComputedStyle(page).marginTop) || 0;
        const next = Math.round(heroEnd + 16 - bodyOffset - (pr.top - margin));
        page.style.setProperty('--hajji-brand-page-start', next + 'px');
        faq.style.marginTop = Math.max(0, Math.round(page.getBoundingClientRect().bottom - heroEnd)) + 'px';
      });
    };
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(align);
      observer.observe(hero);
      observer.observe(page);
    }
    addEventListener('resize', align, {passive:true});
    addEventListener('load', align, {once:true});
    document.fonts?.ready.then(align);
    align();
  }

  const demo = hero?.querySelector('.aj-motion-demo');
  const frames = [...(demo?.querySelectorAll('input[type=radio]') ?? [])];
  const play = demo?.querySelector('[data-aj-demo-play]');
  if (frames.length === 3 && play) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let run = !motion.matches, visible = false, i = 0, timer;
    const refresh = () => {
      clearTimeout(timer);
      play.hidden = motion.matches;
      const running = run && visible && !document.hidden && !motion.matches;
      demo.classList.toggle('is-playing', running);
      play.textContent = run ? 'Jeda' : i === frames.length - 1 ? 'Putar ulang' : 'Putar';
      if (running) timer = setTimeout(() => {
        if (i === frames.length - 1) run = false;
        else frames[++i].checked = true;
        refresh();
      }, 2800);
    };
    for (const f of frames) {
      f.addEventListener('focus', () => {run = false;refresh();});
      f.addEventListener('change', () => {i = frames.indexOf(f);run = false;refresh();});
    }
    play.addEventListener('click', () => {
      run = !run;
      if (run && i === frames.length - 1) frames[i = 0].checked = true;
      refresh();
    });
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    }, {threshold:.2}) : null;
    if (io) io.observe(demo);
    else visible = true;
    motion.addEventListener?.('change',refresh);
    document.addEventListener('visibilitychange',refresh);
    refresh();
  }

  const timers = [...document.querySelectorAll('.hajji-offer-timer[data-offer-deadline]')];
  if (timers.length) {
    const update = () => {
      let active = false;
      for (const time of timers) {
        const deadline = Date.parse(time.dataset.offerDeadline);
        const seconds = Number.isFinite(deadline) ? Math.max(0,Math.floor((deadline-Date.now())/1000)) : 0;
        if (seconds > 0) active = true;
        else {
          const label = document.getElementById(time.getAttribute('aria-labelledby'));
          if (label) label.textContent = 'Cek penawaran AUTOJUALAN yang berlaku di checkout.';
        }
        [Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60].forEach((v,i) => {
          const unit=time.querySelector('[data-count-unit="'+i+'"]');
          if (unit) unit.textContent=String(v).padStart(2,'0');
        });
      }
      return active;
    };
    if (update()) {const t=setInterval(()=>{if(!update())clearInterval(t)},1000);}
  }

  for (const direction of document.querySelectorAll('button[data-aj-gallery-dir]')) {
    const track = document.getElementById(direction.getAttribute('aria-controls'));
    if (!track) continue;
    const back = Number(direction.dataset.ajGalleryDir) < 0;
    const refresh = () => {
      const canScroll = track.scrollWidth > track.clientWidth+2;
      direction.parentElement.hidden = !canScroll;
      direction.disabled = !canScroll || (back ? track.scrollLeft < 2 : track.scrollLeft + track.clientWidth >= track.scrollWidth-2);
    };
    direction.addEventListener('click', () => track.scrollBy({left:(back?-1:1)*Math.max(150,track.clientWidth*.7),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
    track.addEventListener('scroll',refresh,{passive:true});
    addEventListener('resize',refresh,{passive:true});
    refresh();
  }
})();
