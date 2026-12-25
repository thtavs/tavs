// tavs. · Recap — motor de vídeo. Tudo roda no aparelho da pessoa: as fotos nunca saem do navegador.
'use strict';
{
const $ = id => document.getElementById(id);
const rnd = (i,j) => { const x = Math.sin(i*12.9898 + j*78.233)*43758.5453; return x - Math.floor(x); };
const fps = () => 30;

// =============== MODELO 1: ZOOM ===============
const FONTS = [
  {id:'giz',     fam:'Covered By Your Grace', name:'Giz',        scale:1.35},
  {id:'maquina', fam:'Special Elite',         name:'Máquina',    scale:1.0},
  {id:'fina',    fam:'Share Tech Mono',       name:'Condensada', scale:1.08},
  {id:'albert',  fam:'Albert Sans',           name:'Albert Sans', scale:1.0},
  {id:'corben',  fam:'Corben',                name:'Corben', scale:1.0},
];
const FORMATS = {
  story:{w:1080,h:1920,name:'9:16',sub:'Reels'},
  post: {w:1080,h:1350,name:'4:5', sub:'Feed'},
  wide: {w:1350,h:1080,name:'5:4', sub:'Horizontal'},
};
const SPEEDS = {rapido:{d:1.45,name:'Rápido'},normal:{d:1.95,name:'Normal'},calmo:{d:2.5,name:'Calmo'}};
// Tempos medidos no vídeo de referência: a foto fica parada ~0,27 s e encolhe em ~1,68 s (normal = 1,95 s por foto)
const Z = {intro:.18, outro:1.4, hold:.137};

// Curva do movimento copiada da referência, quadro a quadro: [tempo, progresso] (progresso em escala de zoom).
// É quase linear, com uma rampa curta no começo e no fim (não é um ease-in-out forte).
const CURVE = [[0,0],[.03,.004],[.089,.045],[.149,.112],[.189,.153],[.248,.249],[.287,.343],[.366,.427],[.406,.471],
  [.465,.512],[.525,.566],[.584,.624],[.624,.683],[.683,.723],[.743,.762],[.783,.84],[.843,.898],[.882,.954],[.962,.966],[1,1]];
function curve(u){
  if (u <= 0) return 0; if (u >= 1) return 1;
  let j = 1; while (CURVE[j][0] < u) j++;
  const [t0, p0] = CURVE[j-1], [t1, p1] = CURVE[j];
  return p0 + (p1 - p0)*(u - t0)/(t1 - t0);
}
// Cadência "craquelada" da referência: cada passo segura 3,3,2,3,2,4,2 quadros (a 30 qps), ~11 passos por segundo
const CAD = [0,3,6,8,11,13,17], CAD_LEN = 19;
function zQuant(t){
  const f = Math.floor(t*30 + 1e-6), base = f - f % CAD_LEN, w = f % CAD_LEN;
  let o = 0; for (const c of CAD) if (c <= w) o = c;
  return (base + o)/30;
}

// Onde a foto i fica dentro da foto i+1: cantos e laterais, longe do centro (onde costumam estar os rostos)
// e fora da faixa do meio, onde ficam os textos.
// Sequência orgânica: blocos de 1 ou 2 fotos no mesmo lugar, nunca o mesmo lugar em blocos seguidos,
// cantos de cima mais frequentes e nunca dois blocos seguidos embaixo.
// 0 = sup. esq., 1 = sup. dir., 2 = inf. esq., 3 = inf. dir., 4 = lateral esq., 5 = lateral dir.
let RUNS = 0;
const SPOTS = [];
const SPOT_W = [[0,.24],[1,.24],[4,.16],[5,.16],[2,.1],[3,.1]];
const isLow = c => c === 2 || c === 3;
function spot(i){
  while (SPOTS.length <= i){
    const prev = SPOTS[SPOTS.length - 1];
    let c, tries = 0;
    if (!SPOTS.length) c = 1;                  // a primeira sempre vai pro canto superior direito, como na referência
    else do {
      let x = rnd(RUNS*7 + tries*31 + 3, 40);
      for (const [k, w] of SPOT_W){ c = k; if ((x -= w) < 0) break; }
      tries++;
    } while ((c === prev || (isLow(prev) && isLow(c))) && tries < 30);
    const len = isLow(c) || rnd(RUNS, 41) < .45 ? 1 : 2;
    for (let k = 0; k < len; k++) SPOTS.push(c);
    RUNS++;
  }
  return SPOTS[i];
}
function zRect(i){
  if (i < 0) i = 0;
  const s = .085 + .03*rnd(i,1), c = spot(i);
  const mx = s/2 + .045 + .07*rnd(i,4);
  const right = c === 1 || c === 3 || c === 5;
  let cy;
  if (c <= 1) cy = s/2 + .045 + .04*rnd(i,5);
  else if (isLow(c)) cy = 1 - (s/2 + .1 + .04*rnd(i,5));
  else cy = rnd(i,6) < .5 ? .26 + .1*rnd(i,5) : .64 + .08*rnd(i,5);   // lateral: acima ou abaixo dos textos
  return {s, cx: right ? 1 - mx : mx, cy};
}
function inside(R, r){ const w = R.w*r.s, h = R.h*r.s; return {x:R.x + R.w*r.cx - w/2, y:R.y + R.h*r.cy - h/2, w, h}; }
const zDur = n => n ? Z.intro + (n-1)*SPEEDS[S.speed].d + Z.outro : 0;
function zState(t, n){
  const D = SPEEDS[S.speed].d;
  if (n < 2 || t < Z.intro) return {k:0, e:0};
  const u = t - Z.intro, k = Math.floor(u/D);
  if (k >= n-1) return {k:n-1, e:0};
  const p = (u - k*D)/D;
  return {k, e: p < Z.hold ? 0 : curve((p - Z.hold)/(1 - Z.hold))};
}
// Câmera: vai da foto k (tela cheia) até a foto k+1 (tela cheia). Como na referência, a foto que encolhe fica
// centralizada enquanto é grande e só desliza pro seu lugar quando a de trás já preenche a tela.
function zChain(t, W, H){
  const n = S.photos.length;
  const {k, e} = zState(zQuant(t), n);
  let i = k, R = {x:0, y:0, w:W, h:H};
  if (e > 0 && k+1 < n){
    const r = zRect(k), w = r.s**(1-e);
    const cx = Math.min(1 - w/2, Math.max(w/2, r.cx)), cy = Math.min(1 - w/2, Math.max(w/2, r.cy));
    i = k+1; R = {x:-(cx - w/2)/w*W, y:-(cy - w/2)/w*H, w:W/w, h:H/w};
  }
  const list = [];
  while (i >= 0 && R.w > 2){ list.push([i, R]); R = inside(R, zRect(i-1)); i--; }
  return list;
}
function renderZoom(ctx, W, H, t, get){
  ctx.fillStyle = '#000'; ctx.fillRect(0,0,W,H);
  if (S.photos.length){
    for (const [i, R] of zChain(t, W, H)){
      const b = get(i);
      if (!b){ ctx.fillStyle = '#111'; ctx.fillRect(R.x,R.y,R.w,R.h); continue; }
      const a = R.w/R.h, ba = b.width/b.height;
      let sw = b.width, sh = b.height;
      if (ba > a) sw = sh*a; else sh = sw/a;
      ctx.drawImage(b, (b.width-sw)/2, (b.height-sh)/2, sw, sh, R.x, R.y, R.w, R.h);
    }
  }
  const f = FONTS.find(x => x.id === S.font);
  const size = Math.round(Math.min(W,H)*.048*f.scale);
  ctx.font = `${size}px "${f.fam}"`;
  ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = size*.35;
  const pad = W*.035;
  ctx.textAlign = 'left';  ctx.fillText(txt('tl'), pad, H*.5);
  ctx.textAlign = 'right'; ctx.fillText(txt('tr'), W-pad, H*.5);
  ctx.shadowBlur = 0;
}

// =============== MODELO 2: COLAGEM ===============
// tempos tirados quadro a quadro do vídeo de referência (30 qps), casados com a música
const C = {
  W:1080, H:1920, dur:9.147,
  appear:[3,5,7,10,13,15,18,21,24,26,29,32,35,37,40,43,48,51,54,56,59,62,65,67,70,73,76,80,85,89,95,101,107,114,123].map(f => f/30),
  vanish:[125,127,130,133,135,138,141,144,146,149,150,152,153,155,157,160,162,168,171,174,176,182,185,187,193,196,200,205,211,234,239,244].map(f => f/30),
  lines:[.30,.41,.56,.67], color:'#f0aa00',
};
C.slots = C.appear.length;
function cSlot(i, aspect, W, H){
  const a = Math.min(1.8, Math.max(.6, aspect));
  const w = Math.sqrt(.135*a)*W, h = w/a;
  const cy = (.19 + .58*(i/(C.slots-1)) + (rnd(i,21)-.5)*.07)*H;
  const cx = Math.min(W*.93 - w/2, Math.max(W*.07 + w/2, (.5 + (rnd(i,22)-.5)*.5)*W));
  return {x:cx - w/2, y:cy - h/2, w, h};
}
function cRemoved(t){
  let j = 0; while (j < C.vanish.length && C.vanish[j] <= t) j++;
  return Math.round(j*C.slots/C.vanish.length);
}
function cVisible(t){
  const n = S.photos.length, out = [];
  if (!n) return out;
  const gone = cRemoved(t);
  for (let i = gone; i < C.slots; i++) if (C.appear[i] <= t) out.push(i);
  return out;
}
const cPhoto = i => i % S.photos.length;
let cCal = null;
// textura de papel: base off-white, granulado fino e manchas bem suaves (gerada uma vez por tamanho)
const papers = {};
function paper(W, H){
  const key = W + 'x' + H;
  if (papers[key]) return papers[key];
  let seed = 7;
  const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; };
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#f6f3ec'; x.fillRect(0,0,W,H);
  for (let i = 0; i < 14; i++){              // manchas grandes e suaves
    const r = (.25 + rand()*.45)*Math.max(W,H), px = rand()*W, py = rand()*H;
    const g = x.createRadialGradient(px,py,0,px,py,r), dark = rand() < .5;
    g.addColorStop(0, dark ? 'rgba(120,100,70,.035)' : 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0,0,W,H);
  }
  const T = 256, tile = document.createElement('canvas'); tile.width = tile.height = T;
  const tx = tile.getContext('2d'), img = tx.createImageData(T, T);
  for (let i = 0; i < T*T; i++){            // granulado fino
    const v = rand(), o = i*4;
    img.data[o] = img.data[o+1] = img.data[o+2] = v < .5 ? 0 : 255;
    img.data[o+3] = Math.abs(v - .5)*2*16;
  }
  tx.putImageData(img, 0, 0);
  const k = Math.max(1, W/1080);
  x.save(); x.scale(k, k); x.fillStyle = x.createPattern(tile, 'repeat'); x.fillRect(0,0,W/k,H/k); x.restore();
  x.strokeStyle = 'rgba(110,95,70,.05)'; x.lineWidth = Math.max(1, W/1080);
  for (let i = 0; i < 160; i++){             // fibrinhas
    const px = rand()*W, py = rand()*H, a = rand()*Math.PI, l = (6 + rand()*18)*W/1080;
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a+.6)*l*.5, py + Math.sin(a+.6)*l*.5, px + Math.cos(a)*l, py + Math.sin(a)*l); x.stroke();
  }
  return papers[key] = c;
}
function renderCol(ctx, W, H, t, get){
  ctx.drawImage(paper(W, H), 0, 0);
  for (const i of cVisible(t)){
    const p = S.photos[cPhoto(i)], b = get(cPhoto(i));
    const R = cSlot(i, p.aspect || 1, W, H);
    if (b) ctx.drawImage(b, R.x, R.y, R.w, R.h); else { ctx.fillStyle = '#ddd'; ctx.fillRect(R.x,R.y,R.w,R.h); }
  }
  // texto: altura e largura calibradas pelo vídeo de referência
  ctx.font = '100px Anton';
  if (!cCal || cCal.ok !== document.fonts.check('100px Anton')){
    const m = ctx.measureText('WORK');
    cCal = {ok:document.fonts.check('100px Anton'), cap:m.actualBoundingBoxAscent || 73, wk:m.width};
  }
  const size = 100*(.074*H)/cCal.cap;
  const sx = (.222*W)/(cCal.wk*size/100);
  const words = txt('t2').trim().toUpperCase().split(/\s+/).filter(Boolean).slice(0,6);
  const ys = words.length === 4 ? C.lines : words.map((_, i) => words.length < 2 ? .485 : .30 + .37*i/(words.length-1));
  ctx.font = `${size}px Anton`; ctx.fillStyle = C.color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  words.forEach((w, i) => {
    ctx.save(); ctx.translate(W/2, ys[i]*H + .037*H); ctx.scale(sx, 1); ctx.fillText(w, 0, 0); ctx.restore();
  });
}

// =============== MODELO 3: RICO ===============
// tempos medidos quadro a quadro no vídeo de referência; cada corte cai num toque da música
const RC = {
  W:1080, H:1920, dur:9.98,
  cuts:[0, 1.967, 3.867, 4.833, 5.9, 6.867, 7.733, 8.767],   // 0 = abertura · 1 = tela preta · 2..7 = "rico em …"
  inAt:3.0,                                                   // "em" aparece aqui, ainda na tela preta
  words:['MEMÓRIAS', 'TEMPO', 'DIVERSÃO', 'RISADAS', 'AMIGOS', 'SAÚDE'],
  small:'"TikTok Sans", Geist, sans-serif', big:'"EB Garamond", Georgia, serif',
};
RC.slots = 7;
const rYear = () => { const d = new Date(); return d.getFullYear() + (d.getMonth() >= 6 ? 1 : 0); };
const rWord = () => S.gender === 'a' ? 'rica' : 'rico';
function rSlot(t){ let k = 0; while (k + 1 < RC.cuts.length && RC.cuts[k + 1] <= t) k++; return k; }
const rMedia = k => (k === 0 ? 0 : k - 1) % S.photos.length;   // a tela preta (k = 1) não usa foto
const rStart = k => RC.cuts[k];
let rCal = null;
function rFonts(ctx, W){
  const ok = document.fonts.check(`600 50px ${RC.small}`) + document.fonts.check(`500 50px ${RC.big}`);
  if (rCal && rCal.ok === ok && rCal.W === W) return rCal;
  ctx.font = `600 100px ${RC.small}`;
  const sm = 100*(.364*W)/ctx.measureText('I want to be rich').width;    // mesma largura da frase original
  ctx.font = `500 100px ${RC.big}`;
  const cap = ctx.measureText('M').actualBoundingBoxAscent || 66;
  return rCal = {ok, W, sm, bg:100*(.0556*W)/cap};                        // mesma altura das maiúsculas
}
function rDrawable(i, get){
  const p = S.photos[i]; if (!p) return null;
  if (p.video){ const el = vidEl(p); if (el.readyState >= 2 && el.videoWidth) return el; }
  return get(i);
}
function renderRico(ctx, W, H, t, get){
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const k = rSlot(t), F = rFonts(ctx, W);
  if (k !== 1 && S.photos.length){
    const i = rMedia(k), b = rDrawable(i, get);
    if (b){
      const bw = b.videoWidth || b.width, bh = b.videoHeight || b.height, a = W/H;
      let sw = bw, sh = bh; if (bw/bh > a) sw = bh*a; else sh = bw/a;
      const end = RC.cuts[k + 1] ?? RC.dur, z = S.photos[i].video ? 1 : 1 + .04*(t - rStart(k))/(end - rStart(k));   // foto: zoom bem lento
      ctx.save(); ctx.translate(W/2, H/2); ctx.scale(z, z);
      ctx.drawImage(b, (bw - sw)/2, (bh - sh)/2, sw, sh, -W/2, -H/2, W, H); ctx.restore();
    }
  }
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = F.sm*.25;
  const small = (txt, x, y, align = 'center') => { ctx.font = `600 ${F.sm}px ${RC.small}`; ctx.textAlign = align; ctx.fillText(txt, x, y); };
  if (k === 0){
    let s = F.sm, phrase = `em ${rYear()} eu quero ser ${rWord()}`;
    ctx.font = `600 ${s}px ${RC.small}`; const w = ctx.measureText(phrase).width;
    if (w > W*.86){ s *= W*.86/w; }
    ctx.font = `600 ${s}px ${RC.small}`; ctx.textAlign = 'center'; ctx.fillText(phrase, W/2, H*.406);
  } else if (k === 1){
    ctx.shadowBlur = 0;
    ctx.font = `600 ${F.sm}px ${RC.small}`;
    const full = `${rWord()} em`, x0 = W/2 - ctx.measureText(full).width/2;
    small(t >= RC.inAt ? full : rWord(), x0, H*.383, 'left');
  } else {
    small(`${rWord()} em`, W/2, H*.385);
    ctx.font = `500 ${F.bg}px ${RC.big}`; ctx.textAlign = 'center';
    const word = RC.words[k - 2], ww = ctx.measureText(word).width;
    if (ww > W*.9){ ctx.save(); ctx.translate(W/2, H*.436); ctx.scale(W*.9/ww, 1); ctx.fillText(word, 0, 0); ctx.restore(); }
    else ctx.fillText(word, W/2, H*.436);
  }
  ctx.shadowBlur = 0;
}

// vídeos enviados pela pessoa: um <video> por arquivo, sem som (a trilha é a música do modelo)
function vidEl(p){
  if (p.el) return p.el;
  const el = document.createElement('video');
  el.muted = true; el.defaultMuted = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.setAttribute('muted', '');
  el.preload = 'auto'; el.loop = true; el.src = p.vurl;
  return p.el = el;
}
let rCur = -1;
function ricoSync(t, run){                 // prévia: o vídeo da cena atual toca do começo
  const k = rSlot(t), i = k === 1 ? -1 : rMedia(k);
  S.photos.forEach((p, j) => { if (p.el && j !== i && !p.el.paused) p.el.pause(); });
  const p = S.photos[i]; if (!p?.video) { rCur = k; return; }
  const el = vidEl(p);
  if (rCur !== k){ rCur = k; try { el.currentTime = 0; } catch {} }
  if (run && el.paused) el.play().catch(() => {}); else if (!run && !el.paused) el.pause();
}
const once = (el, ev, ms) => new Promise(r => { const f = () => { el.removeEventListener(ev, f); r(); }; el.addEventListener(ev, f); setTimeout(f, ms); });
async function ricoSeek(t){                // exportação: posiciona o vídeo no quadro exato
  const k = rSlot(t); if (k === 1) return;
  const p = S.photos[rMedia(k)]; if (!p?.video) return;
  const el = vidEl(p);
  if (!el._primed){ el._primed = true; await el.play().catch(() => {}); el.pause(); }
  if (el.readyState < 2) await once(el, 'loadeddata', 4000);
  const d = el.duration || 1, target = Math.min((t - rStart(k)) % d, d - .04);
  if (!el.paused) el.pause();
  if (Math.abs(el.currentTime - target) > .01){ const w = once(el, 'seeked', 1500); el.currentTime = target; await w; }
}

// =============== estado ===============
const S = {photos:[], model:'zoom', font:'maquina', fmt:'story', speed:'normal', music:'vintage', gender:'o', demo:true};
let uid = 0;
const MAX = 50;                         // fotos por vídeo (Zoom e Colagem)
const maxN = () => S.model === 'rico' ? RC.slots : MAX;   // o Rico usa exatamente 7
const IMG_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif', VID_ACCEPT = ',video/mp4,video/quicktime,video/webm';
const MAX_BYTES = 30*1024*1024;         // 30 MB por foto
const MAX_VIDEO = 300*1024*1024;        // 300 MB por vídeo
const dims = () => S.model === 'colagem' ? {w:C.W, h:C.H} : S.model === 'rico' ? {w:RC.W, h:RC.H} : FORMATS[S.fmt];
const dur = () => S.model === 'colagem' ? C.dur : S.model === 'rico' ? RC.dur : zDur(S.photos.length);
const render = (ctx, W, H, t, get) => (S.model === 'colagem' ? renderCol : S.model === 'rico' ? renderRico : renderZoom)(ctx, W, H, t, get);
function needed(t){
  if (S.model === 'colagem') return [...new Set(cVisible(t).map(cPhoto))];
  if (S.model === 'rico'){ if (!S.photos.length) return []; const k = rSlot(t); return k === 1 ? [] : [rMedia(k)]; }
  const {w, h} = dims();
  return zChain(t, w, h).map(x => x[0]);
}
// texto digitado: sem caracteres de controle e com tamanho limitado (vai só pro canvas, nunca vira HTML)
function txt(id){ return ($(id).value || '').replace(/[\u0000-\u001F\u007F-\u009F]/g, '').slice(0, 32); }

// =============== fotos ===============
// cada foto vira duas versões: "big" (zoom, até 1440 px) e "small" (colagem, até 640 px)
const caches = {big:new Map(), small:new Map()}, LIM = {big:10, small:40}, pending = new Map();
let exporting = false;   // enquanto gera o vídeo, a prévia para (ela disputava as fotos na memória e causava o "piscar")
const kind = () => S.model === 'colagem' ? 'small' : 'big';
function getSync(i){
  const p = S.photos[i], k = kind(); if (!p || !p[k]) return null;
  const c = caches[k], b = c.get(p.id);
  if (b){ c.delete(p.id); c.set(p.id, b); return b; }
  load(p); return null;
}
function load(p){
  const k = kind(), c = caches[k], key = k + p.id;
  if (c.has(p.id)) return Promise.resolve(c.get(p.id));
  if (!p[k]) return Promise.resolve(null);
  if (pending.has(key)) return pending.get(key);
  const pr = createImageBitmap(p[k]).then(b => {
    pending.delete(key); c.set(p.id, b);
    while (c.size > LIM[k]){ const [id, old] = c.entries().next().value; c.delete(id); setTimeout(() => old.close?.(), 3000); }
    return b;
  });
  pending.set(key, pr); return pr;
}
function clearCache(){ for (const c of Object.values(caches)){ for (const b of c.values()) b.close?.(); c.clear(); } pending.clear(); }

// confere o conteúdo do arquivo (não só o nome): JPEG, PNG, WEBP, GIF, HEIC/HEIF · vídeos MP4, MOV, WEBM
async function mediaKind(f){
  if (!f || f.size < 12) return null;
  const b = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const s = (a, z) => String.fromCharCode(...b.slice(a, z));
  const img = (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF)
    || (b[0] === 0x89 && s(1,4) === 'PNG')
    || (s(0,4) === 'RIFF' && s(8,12) === 'WEBP')
    || s(0,3) === 'GIF'
    || (s(4,8) === 'ftyp' && /^(heic|heix|hevc|heim|heis|mif1|msf1|avif)$/.test(s(8,12)));
  if (img) return f.size <= MAX_BYTES ? 'image' : null;
  const vid = (s(4,8) === 'ftyp') || (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3);
  if (vid) return f.size <= MAX_VIDEO ? 'video' : null;
  return null;
}
// 1º quadro do vídeo (vira a "foto" dele nos modelos Zoom e Colagem e na miniatura)
async function videoFrame(p){
  const el = document.createElement('video');
  el.muted = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.preload = 'auto'; el.src = p.vurl;
  await Promise.race([once(el, 'loadeddata', 8000), el.play().then(() => el.pause()).catch(() => {})]);
  if (el.readyState < 2) await once(el, 'loadeddata', 6000);
  if (!el.videoWidth) throw new Error('vídeo');
  p.vdur = el.duration || 0;
  const w = once(el, 'seeked', 3000); el.currentTime = Math.min(.15, (el.duration || 1)/2); await w;
  const c = document.createElement('canvas'); c.width = el.videoWidth; c.height = el.videoHeight;
  c.getContext('2d').drawImage(el, 0, 0); el.removeAttribute('src'); el.load();
  return c;
}
async function decode(file){
  try { return await createImageBitmap(file, {imageOrientation:'from-image'}); }
  catch {
    const url = URL.createObjectURL(file), img = new Image(); img.src = url;
    try { await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
}
const work = document.createElement('canvas');
function toBlob(src, W, H, crop, q=.88){
  work.width = W; work.height = H;
  const c = work.getContext('2d'); c.imageSmoothingQuality = 'high';
  let sx = 0, sy = 0, sw = src.width, sh = src.height;
  if (crop){ const a = W/H; if (sw/sh > a){ sx = (sw - sh*a)/2; sw = sh*a; } else { sy = (sh - sw/a)/2; sh = sw/a; } }
  c.drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
  return new Promise(r => work.toBlob(r, 'image/jpeg', q));
}
const fit = (src, M) => { const k = Math.min(1, M/Math.max(src.width, src.height)); return [Math.round(src.width*k), Math.round(src.height*k)]; };
let prepRun = 0, notice = '';   // aviso que deve aparecer quando as fotos terminarem de carregar
async function prepareAll(){
  const run = ++prepRun, todo = S.photos.filter(p => !p.big);
  let done = 0, bad = 0;
  for (const p of todo){
    if (run !== prepRun) return;
    ++done; refresh();
    try {
      const src = p.src || (p.video ? await videoFrame(p) : await decode(p.file));
      if (!src.width || !src.height) throw 0;
      p.aspect = src.width/src.height;
      p.thumb = URL.createObjectURL(await toBlob(src, 200, 200, true, .8));
      p.small = await toBlob(src, ...fit(src, 640));
      p.big = await toBlob(src, ...fit(src, 1440));
      p.file = null;                        // não guarda o original na memória
      if (!p.demo) src.close?.();
      renderThumbs();
    } catch {
      bad++;
      if (p.vurl) URL.revokeObjectURL(p.vurl);
      S.photos = S.photos.filter(x => x !== p);
      renderThumbs();
    }
  }
  if (run === prepRun){
    const msg = [notice, bad ? `${bad} arquivo${bad>1?'s':''} não pôde${bad>1?'ram':''} ser aberto${bad>1?'s':''} neste navegador.` : ''].filter(Boolean).join(' ');
    notice = '';
    if (msg) flash(msg); else setStatus('');
    if (!S.photos.length){ loadDemo(); prepareAll(); renderThumbs(); }
    refresh();
  }
}

function demoPhoto(i){
  const land = i % 3 === 1, c = document.createElement('canvas');
  c.width = land ? 1200 : 900; c.height = land ? 900 : 1200;
  const W = c.width, H = c.height, x = c.getContext('2d');
  const pal = [['#ffd2b8','#ff5b2e','#1b2a6b'],['#b8c6ff','#3355ff','#121a3d'],['#f3e3c3','#c9a27e','#5b4636'],['#ffd1a6','#ff7a59','#3a2a4a'],['#c8e6b8','#6fa86a','#24402e'],['#dfe4ff','#6d83ff','#1c2350'],['#ffe9a8','#f0a64b','#4a3020']][i%7];
  const g = x.createLinearGradient(0,0,0,H); g.addColorStop(0,pal[0]); g.addColorStop(.62,pal[1]); g.addColorStop(.62,pal[2]); g.addColorStop(1,'#111');
  x.fillStyle = g; x.fillRect(0,0,W,H);
  x.fillStyle = '#fff8'; x.beginPath(); x.arc(W*(.28 + rnd(i,5)*.44), H*(.32 + rnd(i,6)*.16), W*(.1 + rnd(i,7)*.07), 0, 7); x.fill();
  x.fillStyle = pal[2]; x.beginPath(); x.moveTo(0,H*.62);
  for (let k=0;k<=9;k++) x.lineTo(k*W/9, H*(.58 - rnd(i,k+10)*.13));
  x.lineTo(W,H*.62); x.fill();
  return c;
}
function loadDemo(){ S.photos = Array.from({length:8}, (_, i) => ({id:'d'+i, demo:true, src:demoPhoto(i)})); S.demo = true; }

async function addFiles(files){
  const list = [...files];
  if (!list.length) return;
  const ok = [], rico = S.model === 'rico'; let vids = 0;
  for (const f of list){ const k = await mediaKind(f); if (k === 'video' && !rico) vids++; else if (k) ok.push([f, k]); }
  const refused = list.length - ok.length - vids;
  if (!ok.length){
    flash(vids && !refused ? 'Vídeos só funcionam no modelo Rico. Aqui, escolha fotos.'
      : rico ? 'Esses arquivos não são fotos ou vídeos válidos (foto até 30 MB, vídeo até 300 MB).' : 'Esses arquivos não são fotos válidas (até 30 MB cada).');
    return;
  }
  if (S.demo){ S.photos = []; S.demo = false; clearCache(); }
  const room = Math.max(0, maxN() - S.photos.length);
  const msgs = [];
  if (vids) msgs.push(`${vids} vídeo${vids>1?'s':''} ignorado${vids>1?'s':''}: vídeos só funcionam no modelo Rico.`);
  if (refused) msgs.push(`${refused} arquivo${refused>1?'s':''} ignorado${refused>1?'s':''} (formato não aceito ou grande demais).`);
  if (ok.length > room) msgs.push(rico ? (room ? `O modelo Rico usa ${RC.slots} arquivos: ${ok.length - room} ficaram de fora.` : `O modelo Rico já tem os ${RC.slots} arquivos. Apague algum pra trocar.`)
    : `Limite de ${MAX} fotos: ${ok.length - room} ficaram de fora.`);
  notice = msgs.join(' '); if (notice) flash(notice);
  for (const [f, k] of ok.slice(0, Math.max(0, room)))
    S.photos.push(k === 'video' ? {id: ++uid, file:f, video:true, vurl:URL.createObjectURL(f)} : {id: ++uid, file:f});
  renderThumbs(); prepareAll(); restart();
}

function dropMedia(p){
  if (p.thumb?.startsWith('blob:')) URL.revokeObjectURL(p.thumb);
  if (p.el){ p.el.pause(); p.el.removeAttribute('src'); p.el.load(); }
  if (p.vurl) URL.revokeObjectURL(p.vurl);
}

// =============== interface ===============
function renderThumbs(){
  const real = S.demo ? [] : S.photos;
  $('thumbs').innerHTML = real.map((p, i) =>
    `<div class="th${(S.model==='colagem' && i >= C.slots) || (S.model==='rico' && i >= RC.slots) ? ' off' : ''}${p.video ? ' vd' : ''}${!p.big && !p.demo ? ' ld' : ''}" data-id="${p.id}"${p.thumb && p.thumb.startsWith('blob:') ? ` style="background-image:url('${p.thumb}')"` : ''}><span>${i+1}</span><button type="button" aria-label="Remover foto ${i+1}" data-rm="${p.id}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg></button></div>`).join('');
  const h = [];
  if (real.length > 1) h.push('Segure e arraste pra mudar a ordem.');
  if (S.model === 'colagem' && real.length > C.slots) h.push(`A colagem usa as ${C.slots} primeiras.`);
  if (S.model === 'colagem' && real.length && real.length < 12) h.push('Com menos de 12 fotos, elas se repetem.');
  if (S.model === 'rico' && real.length > RC.slots) h.push(`Este modelo usa só ${RC.slots}: apague ${real.length - RC.slots} pra ficar do jeito que quiser (senão, entram as ${RC.slots} primeiras).`);
  if (S.model === 'rico' && real.length && real.length < RC.slots) h.push(`Com menos de ${RC.slots}, elas se repetem.`);
  $('hint').textContent = h.join(' '); $('hint').hidden = !h.length;
  $('count').textContent = real.length ? `${real.length}/${maxN()}` : '';
  $('demoTag').hidden = !S.demo;
  refresh();
}
function pendingInfo(){
  const pend = S.demo ? [] : S.photos.filter(p => !p.big);
  if (!pend.length) return null;
  const vids = pend.filter(p => p.video).length, total = S.photos.filter(p => !p.demo).length, ready = total - pend.length;
  const what = vids === pend.length ? (vids > 1 ? 'vídeos' : 'vídeo') : vids ? 'fotos e vídeos' : (pend.length > 1 ? 'fotos' : 'foto');
  return {txt:`Carregando ${what}…`, short:what === 'fotos e vídeos' ? 'Carregando…' : `Carregando ${what}…`, sub:`${ready} de ${total} prontos`};
}
function refresh(){
  const n = S.photos.length, pend = pendingInfo();
  $('info').textContent = S.demo ? 'Prévia com fotos de exemplo'
    : S.model === 'colagem' ? `${n} foto${n===1?'':'s'} · 9 s com áudio`
    : S.model === 'rico' ? `${n} arquivo${n===1?'':'s'} · 10 s com áudio`
    : `${n} foto${n===1?'':'s'} · ${dur().toFixed(1).replace('.',',')} s`;
  // enquanto fotos/vídeos carregam: aviso no meio da prévia + botão travado com ícone girando
  $('ldTag').hidden = !pend; if (pend){ $('ldTxt').textContent = pend.short; $('ldSub').textContent = pend.sub; }
  $('go').classList.toggle('busy', !!pend);
  const ready = !S.demo && n >= 2 && !pend;
  $('go').disabled = !ready;
  $('goLabel').textContent = pend ? pend.txt : S.demo ? 'Adicione fotos' : n === 1 ? 'Mínimo 2 fotos' : 'Exportar vídeo';
}
function setStatus(t){ $('status').textContent = t; }
let flashT; function flash(t){ setStatus(t); clearTimeout(flashT); flashT = setTimeout(() => setStatus(''), 6000); }

function setModel(m){
  S.model = m;
  $('models').querySelectorAll('.mo').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === m));
  const col = m === 'colagem', rico = m === 'rico', fixed = col || rico;
  $('txtZoom').hidden = fixed; $('txtCol').hidden = !col; $('txtRico').hidden = !rico;
  $('stFmt').hidden = fixed; $('stSpd').hidden = fixed; $('stMus').hidden = fixed;
  S.photos.forEach(p => p.el && !p.el.paused && p.el.pause()); rCur = -1;
  $('file').accept = rico ? IMG_ACCEPT + VID_ACCEPT : IMG_ACCEPT;
  $('dzT').textContent = rico ? 'Adicionar fotos ou vídeos' : 'Adicionar fotos';
  $('dzS').textContent = rico ? `Toque ou arraste aqui · ${RC.slots} fotos ou vídeos. Eles ficam só no seu aparelho.` : `Toque ou arraste aqui · até ${MAX} fotos. Elas ficam só no seu aparelho.`;
  $('h-fot').textContent = rico ? 'Fotos e vídeos' : 'Fotos';
  if (!rico && !S.demo && S.photos.some(p => p.video)){      // vídeos só no Rico
    const vs = S.photos.filter(p => p.video);
    vs.forEach(dropMedia); S.photos = S.photos.filter(p => !p.video); clearCache();
    flash(`${vs.length} vídeo${vs.length>1?'s':''} tirado${vs.length>1?'s':''}: vídeos só funcionam no modelo Rico.`);
    if (!S.photos.length){ loadDemo(); prepareAll(); }
  }
  soundOff(); syncAudio(fixed);
  sizePreview(); renderThumbs(); restart();
}
$('models').onclick = e => { const b = e.target.closest('.mo'); if (b && b.dataset.k !== S.model) setModel(b.dataset.k); };
$('gender').onclick = e => {
  const b = e.target.closest('button'); if (!b || S.gender === b.dataset.k) return;
  S.gender = b.dataset.k;
  $('gender').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
};

function seg(el, obj, key, label, after){
  el.innerHTML = Object.entries(obj).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="${S[key]===k}">${label(v)}</button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b || S[key] === b.dataset.k) return;
    S[key] = b.dataset.k;
    el.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    if (key === 'fmt') sizePreview();
    refresh(); restart(); after?.();
  };
}
function renderFonts(){
  const sample = `${txt('tl')} ${txt('tr')}`.trim() || 'meu 2026 em fotos';
  $('fonts').innerHTML = FONTS.map(f =>
    `<button type="button" class="fo" data-k="${f.id}" aria-pressed="${S.font===f.id}"><span class="s" style="font-family:'${f.fam}';font-size:${Math.round(22*f.scale)}px"></span><span class="n">${f.name}</span></button>`).join('');
  $('fonts').querySelectorAll('.s').forEach(s => s.textContent = sample);
}
$('fonts').onclick = e => { const b = e.target.closest('.fo'); if (!b) return; S.font = b.dataset.k; renderFonts(); loadFonts(); };
function loadFonts(){
  const f = FONTS.find(x => x.id === S.font);
  return Promise.all([document.fonts.load(`48px "${f.fam}"`, 'meu 2026 em fotos ãçé'), document.fonts.load('100px Anton', 'ESSE FOI MEU 2026 WORK'),
    document.fonts.load(`600 50px ${RC.small}`, 'I want to be rich em 2027 eu quero ser rica'), document.fonts.load(`500 50px ${RC.big}`, 'MEMÓRIAS DIVERSÃO SAÚDE')]).catch(() => {});
}
['tl','tr'].forEach(id => $(id).addEventListener('input', renderFonts));

const file = $('file');
file.onchange = () => { addFiles(file.files); file.value = ''; };
const drop = $('drop');
['dragenter','dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave','drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
$('thumbs').addEventListener('click', e => {
  const id = e.target.closest('[data-rm]')?.dataset.rm; if (!id) return;
  const p = S.photos.find(x => String(x.id) === id);
  if (p) dropMedia(p);
  S.photos = S.photos.filter(x => x !== p);
  clearCache();
  if (!S.photos.length){ loadDemo(); prepareAll(); }
  renderThumbs(); restart();
});
if (window.Sortable) Sortable.create($('thumbs'), {
  animation:150, ghostClass:'ghost', delay:120, delayOnTouchOnly:true, filter:'button', preventOnFilter:false,
  onEnd(){ const ids = [...$('thumbs').children].map(c => c.dataset.id);
    S.photos.sort((a, b) => ids.indexOf(String(a.id)) - ids.indexOf(String(b.id))); renderThumbs(); restart(); }
});

// =============== áudio (carrega só quando a pessoa escolhe) ===============
function parseADTS(u8){
  const rates = [96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350];
  const frames = []; let i = 0, prof = 2, sfi = 4, ch = 2;
  while (i + 7 <= u8.length){
    if (u8[i] !== 0xFF || (u8[i+1] & 0xF0) !== 0xF0){ i++; continue; }
    const crc = !(u8[i+1] & 1);
    prof = (u8[i+2] >> 6) + 1; sfi = (u8[i+2] >> 2) & 15; ch = ((u8[i+2] & 1) << 2) | (u8[i+3] >> 6);
    const len = ((u8[i+3] & 3) << 11) | (u8[i+4] << 3) | (u8[i+5] >> 5);
    if (len < 8) break;
    frames.push(u8.subarray(i + (crc ? 9 : 7), i + len)); i += len;
  }
  return {frames, sampleRate:rates[sfi], channels:ch, asc:new Uint8Array([(prof << 3) | (sfi >> 1), ((sfi & 1) << 7) | (ch << 3)])};
}
const AUDIO_FILES = {
  colagem:'audio/colagem.aac',
  rico:'audio/rico.aac',
  vintage:'audio/vintage-vuitton.aac',
  familia:'audio/a-grande-familia.aac',
};
const MUSICS = {
  none:{name:'Sem música'},
  vintage:{name:'Vintage Vuitton', by:'earfzilla', len:85, tip:'para o recap do seu ano'},
  familia:{name:'A Grande Família', by:'Dudu Nobre', len:168, tip:'para o recap do seu trabalho'},
};
const audioCache = {};
function getAudio(id){
  if (!AUDIO_FILES[id]) return Promise.resolve(null);
  // .aac no site; se o servidor não servir .aac (ex.: prévia), usa a cópia em .json (base64)
  const bin = () => fetch(AUDIO_FILES[id], {credentials:'same-origin'}).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); });
  const alt = () => fetch(AUDIO_FILES[id].replace(/\.aac$/, '.json'), {credentials:'same-origin'})
    .then(r => { if (!r.ok) throw new Error('áudio'); return r.json(); })
    .then(j => Uint8Array.from(atob(j.aac), c => c.charCodeAt(0)).buffer);
  if (!audioCache[id]) audioCache[id] = bin().catch(alt)
    .then(buf => {
      const u8 = new Uint8Array(buf);
      const a = {id, u8, exact:id === 'colagem' || id === 'rico', url:URL.createObjectURL(new Blob([u8], {type:'audio/aac'})), ...parseADTS(u8)};
      if (!a.frames.length) throw new Error('áudio');
      a.dur = a.frames.length*1024/a.sampleRate;
      return a;
    })
    .catch(e => { delete audioCache[id]; throw e; });
  return audioCache[id];
}
const trackId = () => S.model === 'colagem' ? 'colagem' : S.model === 'rico' ? 'rico' : (S.music !== 'none' ? S.music : null);

const aud = new Audio(); aud.loop = true; aud.preload = 'auto';
let soundOn = false, audioReady = null;
// fetchNow = false: só prepara o botão de som; o arquivo baixa quando a pessoa escolhe, ouve ou exporta
async function syncAudio(fetchNow){
  const id = trackId();
  $('snd').hidden = !id;
  if (audioReady?.id !== id){ audioReady = null; aud.removeAttribute('src'); }
  if (!id || !fetchNow || audioReady) return;
  $('snd').classList.add('loading');
  try {
    const a = await getAudio(id);
    if (trackId() !== id) return;
    if (aud.src !== a.url) aud.src = a.url;
    audioReady = a;
  } catch { flash('Não consegui carregar a música. Confira sua internet.'); }
  finally { $('snd').classList.remove('loading'); }
}
function soundOff(){ soundOn = false; aud.pause(); $('snd').setAttribute('aria-pressed', 'false'); }
$('snd').onclick = async () => {
  if (soundOn){ soundOff(); return; }
  try {
    if (!audioReady) await syncAudio(true);
    if (!audioReady) return;
    aud.currentTime = 0; aud.volume = 1; await aud.play(); soundOn = true; $('snd').setAttribute('aria-pressed', 'true');
    if (S.model === 'zoom') restart();
    if (!playing) $('play').click();
  } catch { flash('Não consegui tocar o som neste navegador.'); }
};

// Monta a trilha do tamanho exato do vídeo: repete a música só se precisar e termina com fade-out.
// 1º tenta codificar em AAC no próprio navegador (fade suave); se não der, emenda os trechos já codificados.
const FADE = 1.6;
// só repete a música se o vídeo passar dela por mais de 4 s (senão ela recomeçaria só por uns segundos no final)
const loops = (a, D) => D > a.dur + 4;
async function buildAudioChunks(a, D){
  if (a.exact) return null;   // colagem: usa o áudio original, quadro a quadro
  try {
    if (!('AudioEncoder' in window)) throw 0;
    const cfg = {codec:'mp4a.40.2', sampleRate:a.sampleRate, numberOfChannels:a.channels, bitrate:128000};
    if (!(await AudioEncoder.isConfigSupported(cfg)).supported) throw 0;
    const tmp = new OfflineAudioContext(a.channels, 1, a.sampleRate);
    const src = await tmp.decodeAudioData(a.u8.slice().buffer);
    const len = Math.ceil(D*a.sampleRate);
    const off = new OfflineAudioContext(a.channels, len, a.sampleRate);
    const node = off.createBufferSource(); node.buffer = src; node.loop = loops(a, D);
    const g = off.createGain();
    g.gain.setValueAtTime(1, Math.max(0, D - FADE)); g.gain.linearRampToValueAtTime(0, D);
    node.connect(g).connect(off.destination); node.start(0);
    const pcm = await off.startRendering();
    const out = []; let err = null;
    const enc = new AudioEncoder({output:(c, m) => out.push([c, m]), error:e => err = e});
    enc.configure(cfg);
    const N = 1024*8, ch = pcm.numberOfChannels;
    for (let i = 0; i < len; i += N){
      const n = Math.min(N, len - i), data = new Float32Array(n*ch);
      for (let c = 0; c < ch; c++) data.set(pcm.getChannelData(c).subarray(i, i + n), c*n);
      const ad = new AudioData({format:'f32-planar', sampleRate:a.sampleRate, numberOfFrames:n, numberOfChannels:ch, timestamp:Math.round(i/a.sampleRate*1e6), data});
      enc.encode(ad); ad.close();
    }
    await enc.flush(); enc.close();
    if (err || !out.length) throw 0;
    // o iPhone devolve o "cabeçalho" do áudio num formato diferente; aqui só aproveitamos os quadros
    const fd = 1024/a.sampleRate*1e6;
    if (out[0][0].duration && Math.abs(out[0][0].duration - fd) > 3000) throw 0;   // não é AAC-LC comum
    const raw = out.map(([c]) => {
      let d = new Uint8Array(c.byteLength); c.copyTo(d);
      if (d[0] === 0xFF && (d[1] & 0xF0) === 0xF0) d = d.subarray(d[1] & 1 ? 7 : 9);   // tira cabeçalho ADTS se vier
      return d;
    });
    return {raw};
  } catch {
    const fd = 1024/a.sampleRate, total = Math.ceil(D/fd), raw = [], lp = loops(a, D);
    for (let j = 0; j < total; j++){ if (!lp && j >= a.frames.length) break; raw.push(a.frames[j % a.frames.length]); }
    return {raw};
  }
}

// =============== prévia ===============
const pv = $('pv'), pctx = pv.getContext('2d');
function sizePreview(){
  const {w, h} = dims();
  pv.width = w/2; pv.height = h/2;
  const sc = $('screen'), box = $('stageBox');
  const wide = matchMedia('(min-width: 960px)').matches;
  const maxH = wide ? Math.min(innerHeight - 220, 760) : Math.min(innerHeight*.56, 620);
  const maxW = Math.min(box.clientWidth - (wide ? 48 : 0), 640);
  const k = Math.min(maxH/h, maxW/w);
  sc.style.width = Math.round(w*k) + 'px'; sc.style.height = Math.round(h*k) + 'px';
}
addEventListener('resize', sizePreview);
let t0 = performance.now(), playing = true, pausedAt = 0;
function restart(){ t0 = performance.now(); pausedAt = 0; if (soundOn){ aud.currentTime = 0; aud.volume = 1; } }
function tick(now){
  if (exporting){ requestAnimationFrame(tick); return; }
  const D = dur();
  let t;
  if (soundOn && (S.model === 'colagem' || S.model === 'rico')) t = aud.currentTime;
  else {
    t = playing ? (now - t0)/1000 : pausedAt;
    if (D && t > D + .7){ t0 = now; t = 0; if (soundOn){ aud.currentTime = 0; aud.volume = 1; } }
    if (soundOn) try { aud.volume = Math.max(0, Math.min(1, (D - t)/FADE)); } catch {}
  }
  t = Math.min(t, D);
  $('bar').style.width = D ? (t/D*100).toFixed(2) + '%' : '0';
  const ahead = needed(t);
  if (S.model === 'zoom'){ const s = zState(t, S.photos.length); for (let i = s.k-3; i <= Math.min(S.photos.length-1, s.k+2); i++) if (i >= 0) getSync(i); }
  else for (const i of needed(Math.min(D, t + .4))) getSync(i);
  if (S.model === 'rico') ricoSync(t, playing || soundOn);
  ahead.forEach(getSync);
  render(pctx, pv.width, pv.height, t, getSync);
  requestAnimationFrame(tick);
// tira a tela de abertura quando tudo carregou (fica no mínimo 0,6 s, pra não piscar)
{
  const el = $('splash');
  const hide = () => setTimeout(() => el?.classList.add('out'), Math.max(0, 600 - performance.now()));
  if (document.readyState === 'complete') hide(); else addEventListener('load', hide);
}
}
const ICON_PAUSE = '<rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/>';
const ICON_PLAY = '<path d="M4.5 2.8v10.4a.8.8 0 0 0 1.2.7l8.4-5.2a.8.8 0 0 0 0-1.4L5.7 2.1a.8.8 0 0 0-1.2.7z"/>';
$('play').onclick = () => {
  playing = !playing;
  if (playing) t0 = performance.now() - pausedAt*1000; else { pausedAt = (performance.now() - t0)/1000; soundOff(); }
  rCur = -1;
  $('play').setAttribute('aria-label', playing ? 'Pausar prévia' : 'Tocar prévia');
  $('playIco').innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
};

// =============== gerar vídeo ===============
let cancel = false, outBlob = null, outUrl = null, wake = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cacheGet = i => caches[kind()].get(S.photos[i]?.id) || null;

async function encodeWebCodecs(W, H, A, onp){
  const FPS = fps();
  // Baseline primeiro: não usa quadros B, então os quadros nunca saem fora de ordem
  const codecs = ['avc1.42e028','avc1.42e032','avc1.42e033','avc1.4d0028','avc1.640028'];
  let cfg = null;
  for (const codec of codecs){
    const c = {codec, width:W, height:H, bitrate:12_000_000, framerate:FPS, avc:{format:'avc'}};
    try { if ((await VideoEncoder.isConfigSupported(c)).supported){ cfg = c; break; } } catch {}
  }
  if (!cfg || !window.Mp4Muxer) return null;
  const D = dur();
  const ach = A ? await buildAudioChunks(A, D) : null;
  const muxer = new Mp4Muxer.Muxer({
    target:new Mp4Muxer.ArrayBufferTarget(),
    video:{codec:'avc', width:W, height:H, frameRate:FPS},
    ...(A ? {audio:{codec:'aac', numberOfChannels:A.channels, sampleRate:A.sampleRate}} : {}),
    fastStart:'in-memory'});
  let err = null;
  const enc = new VideoEncoder({output:(ch, meta) => muxer.addVideoChunk(ch, meta), error:e => err = e});
  enc.configure(cfg);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const total = Math.ceil(D*FPS);
  for (let i = 0; i < total; i++){
    if (cancel){ try { enc.close(); } catch {} return 'cancel'; }
    if (err) throw err;
    const t = i/FPS;
    // desenha só depois que as fotos deste quadro estão carregadas (evita o "piscar")
    if (S.model === 'rico') await ricoSeek(t);
    const idx = needed(t), bms = await Promise.all(idx.map(j => load(S.photos[j])));
    const got = new Map(idx.map((j, n) => [j, bms[n]]));
    render(ctx, W, H, t, j => got.get(j) || cacheGet(j));
    const snap = await createImageBitmap(c);   // cópia congelada do quadro, antes de desenhar o próximo
    const fr = new VideoFrame(snap, {timestamp:Math.round(i*1e6/FPS), duration:Math.round(1e6/FPS)});
    enc.encode(fr, {keyFrame: i % FPS === 0}); fr.close(); snap.close();
    while (enc.encodeQueueSize > 4) await sleep(4);
    if (i % 5 === 0){ onp(i/total); await sleep(0); }
  }
  await enc.flush(); enc.close();
  if (err) throw err;
  if (A){
    const sr = A.sampleRate, fd = 1024/sr*1e6;
    // cabeçalho de áudio montado aqui (o do iPhone vinha num formato que deixava o vídeo mudo)
    const cfg0 = {decoderConfig:{codec:'mp4a.40.2', numberOfChannels:A.channels, sampleRate:sr, description:A.asc}};
    (ach?.raw || A.frames).forEach((f, j) => {
      if (j*fd > D*1e6) return;
      muxer.addAudioChunkRaw(f, 'key', Math.round(j*fd), Math.round(fd), j ? undefined : cfg0);
    });
  }
  muxer.finalize();
  return new Blob([muxer.target.buffer], {type:'video/mp4'});
}

async function encodeRecorder(W, H, A, onp){
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const mime = ['video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(m => window.MediaRecorder?.isTypeSupported(m));
  if (!mime || !c.captureStream) throw new Error('sem suporte');
  const D = dur();
  await Promise.all(needed(0).map(j => load(S.photos[j])));
  const stream = c.captureStream(fps());
  let a2 = null, ac = null, fadeG = null;
  if (A){
    a2 = new Audio(A.url); a2.loop = !A.exact && loops(A, D); ac = new AudioContext();
    const dest = ac.createMediaStreamDestination();
    fadeG = ac.createGain();
    ac.createMediaElementSource(a2).connect(fadeG).connect(dest);
    dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
  }
  const rec = new MediaRecorder(stream, {mimeType:mime, videoBitsPerSecond:10_000_000});
  const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(r => rec.onstop = r);
  render(ctx, W, H, 0, getSync);
  rec.start(250);
  if (a2){ await ac.resume(); await a2.play(); }
  const start = performance.now();
  if (fadeG && !A.exact){ const n = ac.currentTime; fadeG.gain.setValueAtTime(1, n + Math.max(0, D - FADE)); fadeG.gain.linearRampToValueAtTime(0, n + D); }
  await new Promise(res => {
    const step = now => {
      const t = a2 && A.exact ? a2.currentTime : (now - start)/1000;
      if (cancel || t >= D - .02 || (a2 && a2.ended)){ res(); return; }
      for (const i of needed(Math.min(D, t + .4))) getSync(i);
      if (S.model === 'rico') ricoSync(t, true);
      render(ctx, W, H, t, getSync); onp(t/D);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  rec.stop(); await done; a2?.pause(); ac?.close();
  if (cancel) return 'cancel';
  return new Blob(chunks, {type:mime.split(';')[0]});
}

const modalEl = $('modal');
function modal(on){
  modalEl.classList.toggle('on', on);
  document.body.classList.toggle('locked', on);
  if (on) $('close').focus();
}
addEventListener('keydown', e => { if (e.key === 'Escape' && modalEl.classList.contains('on')) $('close').click(); });
function setPhase(phase, info){
  modalEl.dataset.phase = phase;
  const T = {work:['Exportando…', 'Deixe esta tela aberta até terminar.'], done:['Pronto!', info], fail:['Não deu pra exportar', 'Seu navegador não conseguiu criar o vídeo. Tente no Safari ou Chrome atualizados.']}[phase];
  $('mt').textContent = T[0]; $('mp').textContent = T[1];
  $('progWrap').hidden = phase !== 'work'; $('pct').hidden = phase !== 'work';
  $('out').hidden = phase !== 'done'; $('save').hidden = phase !== 'done';
  $('follow').hidden = phase !== 'done';
  $('close').textContent = phase === 'work' ? 'Cancelar' : phase === 'done' ? 'Voltar e editar' : 'Fechar';
}
$('go').onclick = async () => {
  if (S.photos.some(p => !p.big)){ flash('Espere as fotos terminarem de carregar.'); return; }
  cancel = false; outBlob = null; soundOff();
  $('prog').style.width = '0'; $('pct').textContent = '0%';
  setPhase('work'); modal(true);
  try { wake = await navigator.wakeLock?.request('screen'); } catch {}   // tela não apaga no meio
  await loadFonts(); cCal = null; rCal = null;
  const {w, h} = dims();
  const onp = p => { const v = Math.min(1, p)*100; $('prog').style.width = v.toFixed(1) + '%'; $('pct').textContent = Math.floor(v) + '%'; };
  try {
    const id = trackId();
    const A = id ? await getAudio(id) : null;     // garante a música carregada antes de começar
    exporting = true;
    let blob = 'VideoEncoder' in window ? await encodeWebCodecs(w, h, A, onp).catch(() => null) : null;
    if (!blob && !cancel){ $('mp').textContent = 'Gravando em tempo real. Deixe esta tela aberta.'; blob = await encodeRecorder(w, h, A, onp); }
    exporting = false;
    if (blob === 'cancel' || cancel){ modal(false); return; }
    if (!blob || blob.size < 1000) throw new Error('vazio');
    outBlob = blob;
    if (outUrl) URL.revokeObjectURL(outUrl);
    outUrl = URL.createObjectURL(blob);
    const v = $('out'); v.src = outUrl; v.play().catch(() => {});
    setPhase('done', `${(blob.size/1048576).toFixed(1).replace('.',',')} MB · ${dur().toFixed(1).replace('.',',')} s`);
  } catch {
    exporting = false;
    setPhase('fail');
  } finally {
    try { await wake?.release(); } catch {} wake = null;
  }
};
$('close').onclick = () => { cancel = true; exporting = false; $('out').pause(); modal(false); };

let dl = null;
try { window.claude?.use?.('downloads').then(d => dl = d).catch(() => {}); } catch {}
$('save').onclick = async () => {
  if (!outBlob) return;
  const ext = outBlob.type.includes('mp4') ? 'mp4' : 'webm';
  const name = `tavs-recap-${new Date().getFullYear()}.${ext}`;
  const f = new File([outBlob], name, {type:outBlob.type});
  // celular: abre a tela de compartilhar (dá pra "Salvar vídeo" direto na galeria)
  if (!dl && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({files:[f]})){
    try { await navigator.share({files:[f]}); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  if (dl){
    try { await dl.save({filename:name, data:outBlob}); return; }
    catch (e) {
      if (e?.name === 'TypeError'){ try { await dl.save({filename:name, data:new Uint8Array(await outBlob.arrayBuffer())}); return; } catch {} }
      else return;
    }
  }
  const a = document.createElement('a'); a.href = outUrl; a.download = name;
  document.body.append(a); a.click(); a.remove();
};

// =============== início ===============
seg($('fmts'), FORMATS, 'fmt', v => `${v.name}<small>${v.sub}</small>`);
seg($('speeds'), SPEEDS, 'speed', v => `${v.name}<small>${v.d.toFixed(2).replace('.',',').replace(/0$/,'')} s/foto</small>`);
$('musics').innerHTML = Object.entries(MUSICS).map(([k, m]) =>
  `<button type="button" class="mu" data-k="${k}" aria-pressed="${S.music===k}"><span class="ic" aria-hidden="true">${k === 'none'
    ? '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>'
    : '<svg viewBox="0 0 20 20"><path d="M8 14.5V4.5l8-1.8v10"/><circle cx="6" cy="14.5" r="2"/><circle cx="14" cy="12.7" r="2"/></svg>'}</span><span class="tx"><b>${m.name}</b>${m.by ? `<small>${m.by}</small>` : ''}${m.tip ? `<em class="tip">${m.tip}</em>` : ''}</span>${m.len ? `<span class="len">${Math.floor(m.len/60)}:${String(m.len%60).padStart(2,'0')}</span>` : ''}<span class="ck" aria-hidden="true"></span></button>`).join('');
$('musics').onclick = e => {
  const b = e.target.closest('.mu'); if (!b || S.music === b.dataset.k) return;
  S.music = b.dataset.k;
  $('musics').querySelectorAll('.mu').forEach(x => x.setAttribute('aria-pressed', x === b));
  soundOff(); syncAudio(true);
};
renderFonts(); loadFonts().then(() => { cCal = null; rCal = null; });
loadDemo(); setModel('zoom'); prepareAll();
requestAnimationFrame(tick);

}

// =============== devolve o que foi digitado se a página recarregar (só na prévia do Claude) ===============
{const h=self.claude?.hot,$=i=>document.getElementById(i),v=e=>/checkbox|radio/.test(e.type)?e.checked:e.value,was={},t={},L=new Promise(r=>addEventListener('DOMContentLoaded',r)).then(()=>document.querySelectorAll('input,textarea,select').forEach(e=>{if(/^[cr]|-o/.test(e.type)||!/[^a-z](file|select-m.*|pass(wd|words?|code|phrase|port)?|pwd|[a-z]*(secret|token)|(api|private)[\W_]*keys?|cc(n.*)?|(credit|debit)?card(n.*)?|cv[vc]|security[\W_]*(code|num.*)|ssn|iban|pin(code)?|t?otp|(account|routing)[\W_]*n(um(ber)?|o)|one-time)[^a-z]/i.test(['',e.type,e.id,e.name,e.autocomplete,e.ariaLabel,e.placeholder,e.labels?.[0]?.textContent,''].join().replace(/[A-Z]+/g,c=>' '+c)))was[e.id]=v(e)}));let n=0;for(const x of['keydown','pointerdown'])addEventListener(x,e=>e.isTrusted&&(n=0),true);addEventListener('input',e=>{t[e.target.id]=1;h?.snapshot(()=>({_:Object.keys(t).filter(i=>i in was&&$(i)).map(i=>[i,was[i],v($(i))]),n:n+1}))},true);h?.ready(async d=>{await L;if((n=d.n|0)<9)d._?.forEach(([i,a,b])=>{const e=$(i),c=e&&v(e);if(e&&was[i]===a&&c!==b)if(b===!!b)e.click();else if(e.value=b,e.value!==b)e.value=c;else for(const x of['input','change'])e.dispatchEvent(new Event(x,{bubbles:true}))})})}
