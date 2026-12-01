import { CATALOG, totalWidth, sizeLabel, loadCatalog, GENDER_LABEL, genderOf } from './catalog.js';
import { drawFrameOnFace, frameThumb } from './frames.js';
import { measure, summarize, SHAPES, SHAPE_INFO } from './faceShape.js';
import { rankFrames, STYLE_LABEL } from './recommend.js';
import * as store from './storage.js';
import { shoppingGuide } from './guide.js';
import { parseSizes, inferStyle, inferType, inferColor, inferMaterial, inferGender, parsePrice, estimateLensHeight } from './feed/normalize.js';

const VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const SCAN_SAMPLES = 40;
// Set by scripts/build-artifact.mjs when the app is published as a hosted
// page: the scanner's wasm and model are served next to the page.
const HOSTED = window.FRAMEFINDER_HOSTED || null;
const localUrl = (f) => new URL(f, location.href).href;

const $ = (id) => document.getElementById(id);
const el = {
  video: $('video'), canvas: $('canvas'), stageEmpty: $('stageEmpty'), stageMsg: $('stageMsg'),
  scanProgress: $('scanProgress'), btnCamera: $('btnCamera'), fileInput: $('fileInput'), btnScan: $('btnScan'),
  selfieInput: $('selfieInput'), btnSelfie: $('btnSelfie'), uploadLabel: $('uploadLabel'),
  tryonBar: $('tryonBar'), tryonName: $('tryonName'), btnClearTry: $('btnClearTry'), btnSnap: $('btnSnap'),
  btnPrevTry: $('btnPrevTry'), btnNextTry: $('btnNextTry'),
  profileEmpty: $('profileEmpty'), profileResult: $('profileResult'), shapeName: $('shapeName'),
  shapeConfidence: $('shapeConfidence'), shapeDesc: $('shapeDesc'), shapeBars: $('shapeBars'),
  mWidth: $('mWidth'), mPd: $('mPd'), mFrame: $('mFrame'),
  manualShape: $('manualShape'), manualWidth: $('manualWidth'),
  budget: $('budget'), budgetLabel: $('budgetLabel'), budgetChips: $('budgetChips'),
  prefType: $('prefType'), prefMaterial: $('prefMaterial'), prefSort: $('prefSort'), prefHideAvoid: $('prefHideAvoid'),
  results: $('results'), matchCount: $('matchCount'), favCount: $('favCount'),
  tabMatches: $('tabMatches'), tabFavorites: $('tabFavorites'), cardTpl: $('cardTpl'),
  disclaimer: $('disclaimer'), prefShowSamples: $('prefShowSamples'), tabAdd: $('tabAdd'),
  guideCard: $('guideCard'), guideGreat: $('guideGreat'), guideAvoid: $('guideAvoid'), guideAvoidRow: $('guideAvoidRow'),
  guideSizeRow: $('guideSizeRow'), guideSizes: $('guideSizes'), guideSizeNote: $('guideSizeNote'), guideSearches: $('guideSearches'),
  addForm: $('addForm'), addPaste: $('addPaste'), addParse: $('addParse'), addName: $('addName'), addBrand: $('addBrand'),
  addPrice: $('addPrice'), addStyle: $('addStyle'), addSize: $('addSize'), addHeight: $('addHeight'), addColor: $('addColor'),
  addType: $('addType'), addUrl: $('addUrl'), addStatus: $('addStatus'), addGender: $('addGender'), prefGender: $('prefGender'),
};
const ctx = el.canvas.getContext('2d');

const state = {
  landmarker: null,
  landmarkerMode: null,
  mode: null,            // 'camera' | 'photo' | null
  stream: null,
  photo: null,
  lastLm: null,
  scanning: false,
  samples: [],
  scanAttempts: 0,
  pose: null,            // smoothed try-on pose
  tryOnId: null,
  tab: 'matches',
  favorites: store.loadFavorites(),
  profile: store.loadProfile(),   // { shape, faceWidthMm, pdMm, shapeScores, source }
  prefs: { budgetMax: null, type: 'all', gender: 'all', material: 'all', sort: 'match', hideAvoid: false, showSamples: true, ...store.loadPrefs() },
  customFrames: store.loadCustomFrames(),
  lastRanked: [],
  catalog: CATALOG,
  catalogMeta: { isSample: true, sources: [] },
};

// Frames you added yourself always come first; example frames are optional.
function allFrames() {
  const base = state.catalogMeta.isSample && !state.prefs.showSamples ? [] : state.catalog;
  return [...state.customFrames, ...base];
}
const findFrame = (id) => state.customFrames.find((f) => f.id === id) || state.catalog.find((f) => f.id === id);

// ---------- Face landmarker ----------

async function fetchBase64(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}: HTTP ${res.status}`);
  const bin = atob((await res.text()).trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

let loadingPromise = null;
async function getLandmarker(runningMode) {
  if (!loadingPromise) {
    loadingPromise = (async () => {
      showMsg('Loading face scanner…');
      const { FaceLandmarker, FilesetResolver } = await import(VISION_URL);
      const fileset = HOSTED
        ? { wasmLoaderPath: `${VISION_URL}/wasm/vision_wasm_internal.js`, wasmBinaryPath: localUrl(HOSTED.wasm) }
        : await FilesetResolver.forVisionTasks(`${VISION_URL}/wasm`);
      // Hosted pages can't serve binary files, so the model ships as base64 text.
      const model = HOSTED
        ? { modelAssetBuffer: await fetchBase64(localUrl(HOSTED.modelBase64)) }
        : { modelAssetPath: MODEL_URL };
      const opts = (delegate) => ({
        baseOptions: { ...model, delegate },
        runningMode,
        numFaces: 1,
        outputFaceBlendshapes: false,
      });
      let lm;
      try { lm = await FaceLandmarker.createFromOptions(fileset, opts('GPU')); }
      catch { lm = await FaceLandmarker.createFromOptions(fileset, opts('CPU')); }
      state.landmarker = lm;
      state.landmarkerMode = runningMode;
      hideMsg();
      return lm;
    })().catch((err) => {
      loadingPromise = null;
      throw err;
    });
  }
  const lm = await loadingPromise;
  if (state.landmarkerMode !== runningMode) {
    await lm.setOptions({ runningMode });
    state.landmarkerMode = runningMode;
  }
  return lm;
}

const mirror = (lms) => lms.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));

// ---------- Camera ----------

async function startCamera() {
  if (state.mode === 'camera') return stopCamera();
  try {
    el.btnCamera.disabled = true;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false,
    });
    state.stream = stream;
    el.video.srcObject = stream;
    await el.video.play();
    state.mode = 'camera';
    state.photo = null;
    el.stageEmpty.hidden = true;
    el.btnCamera.textContent = 'Stop camera';
    sizeCanvas(el.video.videoWidth, el.video.videoHeight);
    await getLandmarker('VIDEO');
    el.btnScan.disabled = false;
    requestAnimationFrame(cameraLoop);
  } catch (err) {
    console.error(err);
    stopCamera();
    showMsg(err?.name === 'NotAllowedError'
      ? 'Camera permission was blocked. Allow it in your browser, or upload a photo.'
      : 'Could not start the camera or scanner. Try uploading a photo, or set your face shape manually.', 6000);
  } finally {
    el.btnCamera.disabled = false;
  }
}

function stopCamera() {
  state.stream?.getTracks().forEach((t) => t.stop());
  state.stream = null;
  if (state.mode === 'camera') {
    state.mode = null;
    state.lastLm = null;
    el.stageEmpty.hidden = false;
    ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    el.btnScan.disabled = true;
  }
  el.btnCamera.textContent = 'Start camera';
}

let lastVideoTime = -1;
function cameraLoop() {
  if (state.mode !== 'camera') return;
  const v = el.video;
  if (v.readyState >= 2 && state.landmarker) {
    if (v.videoWidth && (v.videoWidth !== el.canvas.width || v.videoHeight !== el.canvas.height)) {
      sizeCanvas(v.videoWidth, v.videoHeight);
    }
    if (v.currentTime !== lastVideoTime) {
      lastVideoTime = v.currentTime;
      const res = state.landmarker.detectForVideo(v, performance.now());
      state.lastLm = res.faceLandmarks?.[0] ? mirror(res.faceLandmarks[0]) : null;
      if (state.scanning) collectSample();
    }
    render();
  }
  requestAnimationFrame(cameraLoop);
}

// ---------- Photo ----------

async function loadPhoto(file) {
  if (!file) return;
  stopCamera();
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try { await img.decode(); } catch { return showMsg('That file could not be opened as an image.', 4000); }
  state.mode = 'photo';
  state.photo = img;
  state.pose = null;
  el.stageEmpty.hidden = true;
  sizeCanvas(img.naturalWidth, img.naturalHeight);
  render();
  try {
    const lm = await getLandmarker('IMAGE');
    const res = lm.detect(img);
    state.lastLm = res.faceLandmarks?.[0] ?? null;
    render();
    if (!state.lastLm) return showMsg('No face found. Try a brighter, straight-on photo.', 5000);
    el.btnScan.disabled = false;
    finishScan([measure(state.lastLm, el.canvas.width, el.canvas.height)], 'photo');
  } catch (err) {
    console.error(err);
    showMsg('The face scanner could not load. You can still set your face shape manually.', 6000);
  }
}

// ---------- Scanning ----------

function startScan() {
  if (state.mode === 'photo') {
    if (state.lastLm) finishScan([measure(state.lastLm, el.canvas.width, el.canvas.height)], 'photo');
    return;
  }
  if (state.mode !== 'camera') return;
  state.scanning = true;
  state.samples = [];
  state.scanAttempts = 0;
  el.btnScan.disabled = true;
  el.scanProgress.hidden = false;
  showMsg('Hold still and look straight at the camera…');
}

function collectSample() {
  state.scanAttempts++;
  const m = state.lastLm && measure(state.lastLm, el.canvas.width, el.canvas.height);
  if (!m) showMsg('Looking for your face…');
  else if (!m.frontal) showMsg('Turn to face the camera straight on');
  else {
    state.samples.push(m);
    showMsg('Hold still…');
  }
  el.scanProgress.firstElementChild.style.width = `${(state.samples.length / SCAN_SAMPLES) * 100}%`;

  if (state.samples.length >= SCAN_SAMPLES) {
    finishScan(state.samples, 'camera');
  } else if (state.scanAttempts > SCAN_SAMPLES * 8) {
    stopScan();
    showMsg('Could not get a clear scan. Try better lighting and face the camera.', 5000);
  }
}

function stopScan() {
  state.scanning = false;
  el.scanProgress.hidden = true;
  el.scanProgress.firstElementChild.style.width = '0';
  el.btnScan.disabled = state.mode == null;
}

function finishScan(samples, source) {
  stopScan();
  const summary = summarize(samples);
  if (!summary) return showMsg('Scan failed. Please try again.', 4000);
  if (source === 'photo' && samples[0] && !samples[0].frontal) {
    showMsg('Photo is a bit angled, so results may be off. A straight-on photo works best.', 5000);
  } else {
    showMsg('Scan complete', 1800);
  }
  setProfile({ ...summary, source });
}

// ---------- Rendering the stage ----------

function sizeCanvas(w, h) {
  el.canvas.width = w;
  el.canvas.height = h;
}

function render() {
  const { width: W, height: H } = el.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (state.mode === 'camera') {
    ctx.setTransform(-1, 0, 0, 1, W, 0);   // selfie mirror
    ctx.drawImage(el.video, 0, 0, W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else if (state.mode === 'photo' && state.photo) {
    ctx.drawImage(state.photo, 0, 0, W, H);
  } else {
    return;
  }

  const lm = state.lastLm;
  if (!lm) return;

  if (state.scanning) drawScanDots(lm, W, H);

  const frame = state.tryOnId && findFrame(state.tryOnId);
  if (frame) {
    const m = measure(lm, W, H);
    if (!m) return;
    const target = {
      x: (m.pupilLeft.x + m.pupilRight.x) / 2,
      y: (m.pupilLeft.y + m.pupilRight.y) / 2,
      angle: m.roll,
      pxPerMm: m.irisPx / 11.7,
    };
    // Smooth jitter on live video; snap for photos.
    const p = state.pose;
    const k = state.mode === 'camera' && p ? 0.35 : 1;
    state.pose = p ? {
      x: p.x + (target.x - p.x) * k,
      y: p.y + (target.y - p.y) * k,
      angle: p.angle + (target.angle - p.angle) * k,
      pxPerMm: p.pxPerMm + (target.pxPerMm - p.pxPerMm) * (k * 0.5),
    } : target;
    drawFrameOnFace(ctx, frame, state.pose);
  }
}

const OUTLINE = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
function drawScanDots(lm, W, H) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 468; i += 3) {
    ctx.fillRect(lm[i].x * W - 1, lm[i].y * H - 1, 2, 2);
  }
  ctx.strokeStyle = '#f08a58';
  ctx.lineWidth = Math.max(2, W / 400);
  ctx.beginPath();
  OUTLINE.forEach((i, n) => (n ? ctx.lineTo(lm[i].x * W, lm[i].y * H) : ctx.moveTo(lm[i].x * W, lm[i].y * H)));
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

let msgTimer = null;
function showMsg(text, ms) {
  el.stageMsg.textContent = text;
  el.stageMsg.hidden = false;
  clearTimeout(msgTimer);
  if (ms) msgTimer = setTimeout(hideMsg, ms);
}
function hideMsg() { el.stageMsg.hidden = true; }

// ---------- Profile ----------

function setProfile(p) {
  state.profile = p;
  store.saveProfile(p);
  renderProfile();
  renderGuide();
  renderResults();
}

function renderProfile() {
  const p = state.profile;
  const has = p && (p.shape || p.faceWidthMm);
  el.profileEmpty.hidden = !!has;
  el.profileResult.hidden = !has;
  el.manualShape.value = p?.shape ?? '';
  el.manualWidth.value = p?.faceWidthMm ?? '';
  if (!has) return;

  el.shapeName.textContent = p.shape ?? 'Not set';
  el.shapeDesc.textContent = p.shape ? SHAPE_INFO[p.shape] : '';
  const scanned = p.shapeScores && p.source !== 'manual';
  el.shapeConfidence.textContent = scanned
    ? `${Math.round((p.shapeScores[p.shape] ?? 0) * 100)}% match`
    : p.source === 'manual' ? 'Set manually' : '';

  el.shapeBars.innerHTML = '';
  if (scanned) {
    for (const s of [...SHAPES].sort((a, b) => p.shapeScores[b] - p.shapeScores[a])) {
      const pct = Math.round(p.shapeScores[s] * 100);
      el.shapeBars.insertAdjacentHTML('beforeend',
        `<span>${s}</span><div class="b"><div style="width:${pct}%"></div></div><span class="v">${pct}%</span>`);
    }
  }
  el.shapeBars.hidden = !scanned;

  el.mWidth.textContent = p.faceWidthMm ? `${p.faceWidthMm} mm` : '–';
  el.mPd.textContent = p.pdMm ? `${p.pdMm} mm` : '–';
  el.mFrame.textContent = p.faceWidthMm ? `${p.faceWidthMm - 9}–${p.faceWidthMm + 1} mm` : '–';
}

function renderGuide() {
  const p = state.profile;
  const g = shoppingGuide(p, state.prefs);
  el.guideCard.hidden = !(g.shape || g.size);
  if (el.guideCard.hidden) return;
  const pills = (styles) => styles.map((s) => `<span>${STYLE_LABEL[s]}</span>`).join('');
  el.guideGreat.innerHTML = g.great.length ? pills(g.great) : '<span>Set your face shape to see styles</span>';
  el.guideAvoid.innerHTML = pills(g.avoid);
  el.guideAvoidRow.hidden = !g.avoid.length;
  el.guideSizeRow.hidden = !g.size;
  if (g.size) {
    el.guideSizes.innerHTML = g.size.sizes.map((x) => `<code>${x.label}</code>`).join(' ');
    el.guideSizeNote.textContent = `Those are lens width and bridge in mm (the third number, temple length, matters less). Within ±2mm of these is fine. If a site lists "frame width", look for ${g.size.widthMin}–${g.size.widthMax} mm.`;
  }
  el.guideSearches.innerHTML = '';
  for (const s of g.searches) {
    const a = document.createElement('a');
    a.className = 'btn small';
    a.target = '_blank';
    a.rel = 'noopener';
    a.href = s.url;
    a.textContent = s.store === 'Google Shopping' ? `${s.label} ↗` : `${s.store} ↗`;
    el.guideSearches.append(a);
  }
}

function onManualChange() {
  const shape = el.manualShape.value || null;
  const w = parseInt(el.manualWidth.value, 10);
  const faceWidthMm = Number.isFinite(w) && w >= 100 && w <= 180 ? w : null;
  const prev = state.profile ?? {};
  const shapeChanged = shape !== (prev.shape ?? null);
  setProfile({
    ...prev,
    shape,
    faceWidthMm,
    source: shapeChanged ? 'manual' : prev.source ?? 'manual',
  });
}

// ---------- Preferences ----------

function renderPrefs() {
  const b = state.prefs.budgetMax;
  el.budget.value = b ?? 300;
  el.budgetLabel.textContent = b == null ? 'Any' : `$${b}`;
  el.budgetChips.querySelectorAll('button').forEach((btn) => {
    const v = Number(btn.dataset.b);
    btn.classList.toggle('on', (b == null && v === 300) || v === b);
  });
  el.prefType.value = state.prefs.type;
  el.prefGender.value = state.prefs.gender ?? 'all';
  el.prefMaterial.value = state.prefs.material;
  el.prefSort.value = state.prefs.sort;
  el.prefHideAvoid.checked = !!state.prefs.hideAvoid;
  el.prefShowSamples.checked = state.prefs.showSamples !== false;
}

function updatePrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  store.savePrefs(state.prefs);
  renderPrefs();
  renderGuide();
  renderResults();
}

// ---------- Results ----------

function similarUrl(f) {
  const parts = [STYLE_LABEL[f.style], f.colorName, f.material === 'mixed' ? '' : f.material,
    f.type === 'sunglasses' ? 'sunglasses' : 'eyeglasses frames', f.sizeKnown === false ? '' : `${f.lensWidth}-${f.bridge}`];
  if (state.prefs.budgetMax != null) parts.push(`under $${state.prefs.budgetMax}`);
  const q = parts.filter(Boolean).join(' ');
  return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}`;
}

function renderResults() {
  const adding = state.tab === 'add';
  el.addForm.hidden = !adding;
  el.results.hidden = adding;
  const ranked = rankFrames(allFrames(), state.profile, state.prefs);
  state.lastRanked = ranked;
  const favSet = new Set(state.favorites);
  el.matchCount.textContent = `(${ranked.length})`;
  el.favCount.textContent = state.favorites.length ? `(${state.favorites.length})` : '';

  const list = state.tab === 'favorites'
    ? rankFrames([...state.customFrames, ...state.catalog], state.profile, { sort: state.prefs.sort }).filter((r) => favSet.has(r.frame.id))
    : ranked;

  el.results.innerHTML = '';
  if (adding) return;
  if (!list.length) {
    el.results.innerHTML = state.tab === 'favorites'
      ? '<div class="empty">Nothing saved yet. Tap ♡ on any frame to save it here.</div>'
      : state.prefs.showSamples === false && !state.customFrames.length
        ? '<div class="empty">No frames yet. Use <strong>＋ Add a frame</strong> to add ones you find on store websites, or turn example frames back on.</div>'
        : '<div class="empty">No frames match these filters. Try raising your budget.</div>';
    return;
  }

  const hasProfile = !!(state.profile?.shape || state.profile?.faceWidthMm);
  const frag = document.createDocumentFragment();
  for (const r of list) {
    const f = r.frame;
    const node = el.cardTpl.content.firstElementChild.cloneNode(true);
    node.dataset.id = f.id;
    node.classList.toggle('active', f.id === state.tryOnId);
    const img = node.querySelector('.thumb');
    img.alt = `${f.name} ${STYLE_LABEL[f.style]} frame in ${f.colorName}`;
    if (f.image) {
      img.classList.add('photo');
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.src = f.image;
      img.addEventListener('error', () => { img.classList.remove('photo'); img.src = frameThumb(f); }, { once: true });
    } else {
      img.src = frameThumb(f);
    }
    node.querySelector('.fc-name').textContent = f.name;
    node.querySelector('.fc-brand').textContent = f.brand;
    if (f.custom) {
      const tag = document.createElement('span');
      tag.className = 'tag-mine';
      tag.textContent = 'Added by you';
      node.querySelector('.fc-brand').append(' ', tag);
      node.querySelector('.del').hidden = false;
      node.querySelector('.del').setAttribute('aria-label', `Delete ${f.name}`);
    }
    const price = node.querySelector('.fc-price');
    price.textContent = money(f.price, f.currency);
    if (f.regularPrice > f.price) {
      const was = document.createElement('s');
      was.className = 'was';
      was.textContent = money(f.regularPrice, f.currency);
      price.prepend(was, ' ');
    }
    const width = totalWidth(f);
    const sizeText = f.sizeKnown === false
      ? (width ? `${width}mm wide` : 'Size not listed')
      : `${f.lensWidth}-${f.bridge}${f.temple ? `-${f.temple}` : ''} · ${sizeLabel(f)} (${width}mm)`;
    node.querySelector('.fc-meta').textContent = `${GENDER_LABEL[genderOf(f)]} · ${STYLE_LABEL[f.style]} · ${f.colorName} · ${sizeText}`;

    const score = node.querySelector('.fc-score');
    if (hasProfile) {
      score.querySelector('.bar div').style.width = `${r.score}%`;
      score.querySelector('span').textContent = `${r.score}% match`;
    } else {
      score.hidden = true;
    }
    const ul = node.querySelector('.fc-reasons');
    for (const reason of r.reasons) {
      const li = document.createElement('li');
      li.textContent = reason.text;
      if (!reason.good) li.className = 'bad';
      ul.append(li);
    }

    const fav = node.querySelector('.fav');
    const on = favSet.has(f.id);
    fav.classList.toggle('on', on);
    fav.textContent = on ? '♥' : '♡';
    fav.setAttribute('aria-label', on ? `Remove ${f.name} from saved` : `Save ${f.name}`);

    const link = node.querySelector('.similar');
    if (f.url) {
      link.href = f.url;
      link.textContent = f.custom ? 'Open listing ↗' : 'View at store ↗';
      link.rel = 'noopener sponsored';
    } else {
      link.href = similarUrl(f);
    }
    frag.append(node);
  }
  el.results.append(frag);
}

const moneyFmt = {};
function money(amount, currency = 'USD') {
  try {
    const key = `${currency}:${amount % 1 ? 2 : 0}`;
    moneyFmt[key] ??= new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: amount % 1 ? 2 : 0 });
    return moneyFmt[key].format(amount);
  } catch {
    return `$${amount}`;
  }
}

function renderDisclaimer() {
  const m = state.catalogMeta;
  if (m.isSample) {
    el.disclaimer.textContent = 'Example frames use made-up brands and prices, to give you ideas. "Find similar" searches real stores for the same style, size and budget. Frames you add yourself are saved in this browser.';
  } else {
    const when = m.generatedAt ? new Date(m.generatedAt).toLocaleDateString() : 'recently';
    const names = [...new Set(m.sources.map((s) => s.label))].join(', ');
    el.disclaimer.textContent = `${state.catalog.length} real frames from ${names || 'retailer feeds'}. Prices and sizes as listed on ${when}; prices include basic single-vision prescription lenses. Prices change, so check the store before you buy. Try-on draws each frame's shape and size, not the exact product.`;
  }
}

function setTryOn(id) {
  state.tryOnId = id;
  state.pose = null;
  const f = id && findFrame(id);
  el.tryonBar.hidden = !f;
  if (f) el.tryonName.textContent = `${f.brand} ${f.name} · ${money(f.price, f.currency)}`;
  el.results.querySelectorAll('.frame-card').forEach((c) => c.classList.toggle('active', c.dataset.id === id));
  if (f && !state.mode) showMsg('Start your camera or upload a photo to see these on your face.', 4000);
  if (state.mode === 'photo') render();
}

function stepTryOn(dir) {
  const ids = (state.tab === 'favorites'
    ? state.favorites.filter((id) => findFrame(id))
    : state.lastRanked.map((r) => r.frame.id));
  if (!ids.length) return;
  const i = ids.indexOf(state.tryOnId);
  const next = ids[(i + dir + ids.length) % ids.length];
  setTryOn(next);
  el.results.querySelector(`[data-id="${next}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

let downloadsApi;
async function snapshot() {
  const f = findFrame(state.tryOnId);
  const filename = `tryon-${f ? f.id : 'frame'}.png`;
  if (HOSTED) {
    downloadsApi ??= (await window.claude?.use?.('downloads')) ?? null;
    if (!downloadsApi) return showMsg('Saving isn\'t available here. Take a screenshot instead.', 4000);
    const blob = await new Promise((r) => el.canvas.toBlob(r, 'image/png'));
    try { await downloadsApi.save({ filename, data: blob }); }
    catch (err) { if (err?.code !== 'declined') showMsg('Couldn\'t save the photo. Take a screenshot instead.', 4000); }
    return;
  }
  const a = document.createElement('a');
  a.download = filename;
  a.href = el.canvas.toDataURL('image/png');
  a.click();
}

// ---------- Events ----------

el.btnCamera.addEventListener('click', startCamera);
for (const input of [el.fileInput, el.selfieInput]) {
  input.addEventListener('change', (e) => { loadPhoto(e.target.files?.[0]); e.target.value = ''; });
}
el.btnScan.addEventListener('click', startScan);
el.btnClearTry.addEventListener('click', () => setTryOn(null));
el.btnPrevTry.addEventListener('click', () => stepTryOn(-1));
el.btnNextTry.addEventListener('click', () => stepTryOn(1));
el.btnSnap.addEventListener('click', snapshot);

el.manualShape.addEventListener('change', onManualChange);
el.manualWidth.addEventListener('change', onManualChange);

el.budget.addEventListener('input', () => {
  const v = Number(el.budget.value);
  updatePrefs({ budgetMax: v >= 300 ? null : v });
});
el.budgetChips.addEventListener('click', (e) => {
  const v = Number(e.target.dataset?.b);
  if (v) updatePrefs({ budgetMax: v >= 300 ? null : v });
});
el.prefType.addEventListener('change', () => updatePrefs({ type: el.prefType.value }));
el.prefGender.addEventListener('change', () => updatePrefs({ gender: el.prefGender.value }));
el.prefMaterial.addEventListener('change', () => updatePrefs({ material: el.prefMaterial.value }));
el.prefSort.addEventListener('change', () => updatePrefs({ sort: el.prefSort.value }));
el.prefHideAvoid.addEventListener('change', () => updatePrefs({ hideAvoid: el.prefHideAvoid.checked }));
el.prefShowSamples.addEventListener('change', () => updatePrefs({ showSamples: el.prefShowSamples.checked }));

function setTab(name) {
  state.tab = name;
  el.tabMatches.classList.toggle('active', name === 'matches');
  el.tabFavorites.classList.toggle('active', name === 'favorites');
  el.tabAdd.classList.toggle('active', name === 'add');
  renderResults();
}
for (const tab of [el.tabMatches, el.tabFavorites, el.tabAdd]) {
  tab.addEventListener('click', () => setTab(tab.dataset.tab));
}

// ---------- Add your own frame ----------

function fillFromText() {
  const text = el.addPaste.value.trim();
  if (!text) return;
  const url = (text.match(/https?:\/\/[^\s"'<>]+/) || [])[0];
  const rest = url ? text.replace(url, ' ') : text;
  const sizes = parseSizes(rest);
  const style = inferStyle(rest);
  const price = parsePrice((rest.match(/[$£€]\s?\d[\d,]*(?:\.\d{2})?|\d[\d,]*(?:\.\d{2})?\s?(?:USD|GBP|EUR|CAD|AUD)/) || [])[0]);
  const firstLine = rest.split('\n').map((l) => l.trim()).find(Boolean) || '';
  const name = firstLine.replace(/[$£€]\s?\d.*$/, '').replace(/\b\d{2}\s*[-□/]\s*\d{2}.*$/, '').replace(/\s+[-–|]\s*$/, '').trim().slice(0, 60);
  const color = inferColor(rest);
  const filled = [];
  const set = (input, value, label) => { if (value != null && value !== '' && !Number.isNaN(value)) { input.value = value; filled.push(label); } };

  set(el.addName, name, 'name');
  if (url) {
    set(el.addUrl, url, 'link');
    try {
      const host = new URL(url).hostname.replace(/^www\./, '').split('.')[0];
      if (!el.addBrand.value) set(el.addBrand, host.charAt(0).toUpperCase() + host.slice(1), 'store');
    } catch { /* ignore bad URL */ }
  }
  set(el.addPrice, Number.isFinite(price.amount) ? price.amount : null, 'price');
  set(el.addStyle, style, 'style');
  if (sizes.lensWidth && sizes.bridge) set(el.addSize, [sizes.lensWidth, sizes.bridge, sizes.temple].filter(Boolean).join('-'), 'size');
  set(el.addHeight, sizes.lensHeight, 'lens height');
  if (color.label !== 'Unknown') set(el.addColor, color.label, 'colour');
  el.addType.value = inferType(rest);
  el.addGender.value = inferGender(null, rest);

  const missing = [!el.addStyle.value && 'style', !el.addSize.value && 'size', !el.addPrice.value && 'price'].filter(Boolean);
  el.addStatus.textContent = (filled.length ? `Filled in ${filled.join(', ')}.` : 'Couldn\'t find details in that text.')
    + (missing.length ? ` Please add the ${missing.join(' and ')} yourself.` : ' Check it looks right, then save.');
}

function saveCustomFrame(e) {
  e.preventDefault();
  const sizes = parseSizes(el.addSize.value);
  const style = el.addStyle.value;
  const sizeKnown = !!(sizes.lensWidth && sizes.bridge);
  if (el.addSize.value.trim() && !sizeKnown) {
    el.addStatus.textContent = 'Size should look like 52-18-145 (lens-bridge-temple). Leave it blank if you don\'t know it.';
    el.addSize.focus();
    return;
  }
  const lensWidth = sizes.lensWidth ?? 52;
  const height = parseFloat(el.addHeight.value);
  const colorText = el.addColor.value.trim();
  const color = inferColor(colorText);
  const frame = {
    id: `my-${Date.now().toString(36)}`,
    custom: true,
    name: el.addName.value.trim(),
    brand: el.addBrand.value.trim() || 'My find',
    price: Math.round(parseFloat(el.addPrice.value) * 100) / 100,
    currency: 'USD',
    style,
    type: el.addType.value,
    gender: el.addGender.value,
    material: inferMaterial(`${el.addPaste.value} ${el.addName.value}`),
    color: color.hex,
    colorName: colorText || 'Unknown',
    lensWidth,
    bridge: sizes.bridge ?? 18,
    temple: sizes.temple ?? null,
    lensHeight: Number.isFinite(height) ? height : estimateLensHeight(style, lensWidth),
    sizeKnown,
    url: el.addUrl.value.trim() || null,
  };
  state.customFrames = [frame, ...state.customFrames];
  store.saveCustomFrames(state.customFrames);
  if (!state.favorites.includes(frame.id)) state.favorites = store.toggleFavorite(frame.id);
  el.addForm.reset();
  el.addStatus.textContent = '';
  setTab('favorites');
  setTryOn(frame.id);
}

function deleteCustomFrame(id, btn) {
  const f = findFrame(id);
  if (!f?.custom) return;
  if (btn.dataset.armed !== '1') {
    btn.dataset.armed = '1';
    btn.textContent = 'Delete?';
    setTimeout(() => { if (btn.isConnected) { btn.dataset.armed = ''; btn.textContent = '🗑'; } }, 3000);
    return;
  }
  state.customFrames = state.customFrames.filter((x) => x.id !== id);
  store.saveCustomFrames(state.customFrames);
  if (state.favorites.includes(id)) state.favorites = store.toggleFavorite(id);
  if (state.tryOnId === id) setTryOn(null);
  renderResults();
}

el.addParse.addEventListener('click', fillFromText);
el.addPaste.addEventListener('paste', () => setTimeout(fillFromText, 0));
el.addForm.addEventListener('submit', saveCustomFrame);

el.results.addEventListener('click', (e) => {
  const card = e.target.closest('.frame-card');
  if (!card) return;
  const id = card.dataset.id;
  if (e.target.closest('.fav')) {
    state.favorites = store.toggleFavorite(id);
    renderResults();
  } else if (e.target.closest('.try')) {
    setTryOn(state.tryOnId === id ? null : id);
    // On phones the photo is far above the cards; bring it into view.
    if (state.tryOnId && state.mode && window.matchMedia('(max-width: 900px)').matches) {
      $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } else if (e.target.closest('.del')) {
    deleteCustomFrame(id, e.target.closest('.del'));
  }
});

// ---------- Init ----------

renderProfile();
renderGuide();
renderPrefs();
renderResults();
renderDisclaimer();

loadCatalog().then((c) => {
  if (c.isSample) return;
  state.catalog = c.frames;
  state.catalogMeta = c;
  el.prefShowSamples.closest('label').hidden = true; // real frames loaded; no example toggle needed
  renderDisclaimer();
  renderResults();
});

if (HOSTED) {
  // Hosted pages can't use the live camera; a selfie from the phone's camera works instead.
  el.btnCamera.hidden = true;
  el.btnSelfie.hidden = false;
  el.uploadLabel.firstChild.textContent = 'Choose photo';
  el.stageEmpty.querySelector('p').firstChild.textContent = 'Take a selfie or choose a straight-on photo.';
} else if (window.matchMedia('(pointer: coarse)').matches) {
  // Phones: offer a selfie too, in case camera permission is denied.
  el.btnSelfie.hidden = false;
  el.btnSelfie.classList.remove('primary');
}
if (!HOSTED && !navigator.mediaDevices?.getUserMedia) {
  el.btnCamera.disabled = true;
  el.btnCamera.title = 'Camera needs HTTPS (or localhost) and a supported browser';
}
