(() => {
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!document.fonts || motion.matches || !root.hasAttribute('data-reveal-pending')) return;
  const revealType = new URLSearchParams(location.search).get('type');
  const quiet = revealType === 'quiet';
  const batches = revealType !== 'quiet' && revealType !== 'optical';
  const home = new URLSearchParams(location.search).get('view') === 'home';
  const fade = (el, frames, opt) => el.animate(frames, { fill: 'none', ...opt });
  const crossEase = 'cubic-bezier(.32,0,.48,1)';
  const title = document.querySelector('#welcome-title');
  const word = document.querySelector('.reveal-wordmark');
  function queue(el, specs, font, fallback, kind) {
    if (!el) return;
    let state = 'pending', timer;
    if(kind==='title') el.style.opacity='0';
    else {el.style.opacity=quiet ? '.4' : '.35'; el.style.fontFamily=fallback;}
    const animate = () => {
      const titleFrames=quiet ? [{opacity:0},{opacity:1}] : [{opacity:0,filter:'blur(5px)'},{opacity:1,filter:'blur(0px)'}];
      const headerFrames=[{opacity:quiet?.4:.35},{opacity:1}];
      const opt=kind==='title' ? {delay:quiet?80:60,duration:quiet?1250:1050,easing:quiet?'cubic-bezier(.38,0,.52,1)':'cubic-bezier(.28,0,.38,1)'} : {delay:quiet?0:140,duration:quiet?1350:1100,easing:quiet?'cubic-bezier(.38,.30,.62,.70)':'cubic-bezier(.35,0,.55,1)'};
      fade(el,kind==='title'?titleFrames:headerFrames,{...opt,fill:'backwards'});
    };
    const showFallback=()=>{if(state!=='pending')return; state='fallback'; el.style.fontFamily=fallback;el.style.opacity='';if(!motion.matches && (kind==='header'||root.hasAttribute('data-welcome')))animate();};
    timer=setTimeout(showFallback,350);
    Promise.all(specs.map(s=>document.fonts.load(s,el.textContent))).then(faces=>{
      if(!faces.every(a=>a.length>0&&a.every(f=>f.status==='loaded')))return;
      clearTimeout(timer); const late=state==='fallback';state='ready';
      const onScreen=kind==='header'||root.hasAttribute('data-welcome');
      if(late && onScreen && !motion.matches && !el.parentElement.matches(':focus-visible')) {
        const copy=document.createElement('span');copy.className='reveal-fallback';copy.setAttribute('aria-hidden','true');copy.inert=true;
        const nodes=[...el.childNodes];for(const node of nodes)copy.append(node.cloneNode(true));
        const actual=document.createElement('span');for(const node of nodes)actual.append(node);el.append(actual,copy);
        el.style.fontFamily=font;el.style.opacity='';
        for(const animation of el.getAnimations()) animation.cancel();
        if(kind==='title') actual.style.display='block';
        fade(actual,[{opacity:0},{opacity:1}],{duration:500,easing:crossEase});
        fade(copy,[{opacity:1},{opacity:0}],{duration:500,easing:crossEase}).finished.catch(()=>{}).then(()=>{copy.remove();actual.replaceWith(...actual.childNodes)});
      } else {el.style.fontFamily=font;el.style.opacity='';if(!late&&onScreen&&!motion.matches&&!el.parentElement.matches(':focus-visible'))animate();}
    }).catch(showFallback);
    if(kind==='header')el.parentElement.addEventListener('focus',()=>{el.style.opacity='';for(const a of el.getAnimations({subtree:true})) a.finish();});
  }
  const BATCH_DELAYS = [0, 150, 300, 450, 600, 750];
  const BATCH_DURATION = 750;
  const BATCH_EASE = 'cubic-bezier(.33333,0,.66667,1)';
  function splitBatches(el) {
    const wrapText = node => { const s = document.createElement('span'); s.className = 'rb'; node.before(s); s.append(node); return s; };
    const small = el.querySelector('small'), last = el.querySelector('.title-last-line');
    const b1 = wrapText(small.firstChild);
    const b2 = small.querySelector('em'); b2.classList.add('rb');
    const mid = [...el.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    const words = mid.textContent.split(' ');
    const b3 = document.createElement('span'); b3.className = 'rb';
    const b4 = document.createElement('span'); b4.className = 'rb';
    b3.textContent = words.slice(0, 2).join(' ');
    b4.textContent = ' ' + words.slice(2).join(' ');
    mid.before(b3, b4); mid.remove();
    const b5 = last.querySelector('em'); b5.classList.add('rb');
    const b6 = wrapText(last.lastChild);
    return [b1, b2, b3, b4, b5, b6];
  }
  function queueBatches(el, specs, font, fallback) {
    const parts = splitBatches(el);
    let state = 'pending', timer, t0;
    const arm = (p, i, elapsed) => {
      const a = fade(p, [{ opacity: 0, filter: 'blur(4px)' }, { opacity: 1, filter: 'blur(0px)' }],
        { delay: BATCH_DELAYS[i], duration: BATCH_DURATION, easing: BATCH_EASE, fill: 'backwards' });
      if (elapsed != null) a.currentTime = elapsed;
    };
    const run = () => {
      t0 = performance.now();
      for (const p of parts) p.style.opacity = '';
      parts.forEach((p, i) => arm(p, i));
    };
    for (const p of parts) p.style.opacity = '0';
    const showFallback = () => {
      if (state !== 'pending') return;
      state = 'fallback'; el.style.fontFamily = fallback;
      if (!motion.matches && root.hasAttribute('data-welcome')) run();
      else for (const p of parts) p.style.opacity = '';
    };
    timer = setTimeout(showFallback, 350);
    Promise.all(specs.map(s => document.fonts.load(s, el.textContent))).then(faces => {
      if (!faces.every(a => a.length > 0 && a.every(f => f.status === 'loaded'))) return;
      clearTimeout(timer); const late = state === 'fallback'; state = 'ready';
      const onScreen = root.hasAttribute('data-welcome');
      if (late && onScreen && !motion.matches && !el.parentElement.matches(':focus-visible')) {
        const elapsed = performance.now() - t0;
        const copy = document.createElement('span'); copy.className = 'reveal-fallback'; copy.setAttribute('aria-hidden', 'true'); copy.inert = true;
        const nodes = [...el.childNodes]; for (const node of nodes) copy.append(node.cloneNode(true));
        const actual = document.createElement('span'); for (const node of nodes) actual.append(node); el.append(actual, copy);
        el.style.fontFamily = font;
        for (const animation of el.getAnimations({ subtree: true })) animation.cancel();
        for (const p of parts) p.style.opacity = '';
        actual.style.display = 'block';
        [...actual.querySelectorAll('.rb')].forEach((p, i) => arm(p, i, elapsed));
        [...copy.querySelectorAll('.rb')].forEach((p, i) => arm(p, i, elapsed));
        fade(actual, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: crossEase });
        fade(copy, [{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: crossEase }).finished.catch(() => {}).then(() => { copy.remove(); actual.replaceWith(...actual.childNodes); });
      } else {
        el.style.fontFamily = font;
        if (!late && onScreen && !motion.matches && !el.parentElement.matches(':focus-visible')) run();
        else for (const p of parts) p.style.opacity = '';
      }
    }).catch(showFallback);
  }
  if(home) {
    const startTitle=()=>{
      if (!title?.closest('#welcome')?.hidden) {
        if (batches) { title.style.opacity=''; queueBatches(title,['400 48px "Averia Serif Libre"','italic 300 48px "Averia Serif Libre"'],'var(--heading-font)','Georgia, serif'); }
        else queue(title,['400 48px "Averia Serif Libre"','italic 300 48px "Averia Serif Libre"'],'var(--heading-font)','Georgia, serif','title');
      } else if (root.hasAttribute('data-welcome')) requestAnimationFrame(startTitle);
      else title.style.opacity='';
    };
    title.style.opacity='0';
    setTimeout(()=>{ if(title.closest('#welcome').hidden) title.style.opacity=''; },4000);
    requestAnimationFrame(startTitle);
  }
  queue(word,['730 20px "Nunito Sans"'],'var(--body-font)','system-ui, sans-serif','header');
  delete root.dataset.revealPending;
})();
