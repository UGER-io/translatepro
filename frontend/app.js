// Lokalde localhost, canlıda otomatik Koyeb URL'si kullanılır
const IS_LOCAL = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const API_BASE = IS_LOCAL
  ? 'http://localhost:8000'
  : 'https://KOYEB_APP_URL_BURAYA'; // Deploy sonrası Koyeb URL'si girilecek

const API_URL       = `${API_BASE}/translate`;
const OCR_URL       = `${API_BASE}/extract-text`;
const FETCH_IMG_URL = `${API_BASE}/fetch-image`;

// --- State ---
let selectedLang = 'english';
let selectedTone = 'casual';

// --- Toggle buttons ---
function initToggles() {
  document.querySelectorAll('.toggle-group').forEach(group => {
    group.addEventListener('click', e => {
      const btn = e.target.closest('.toggle-btn');
      if (!btn) return;
      group.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (group.id === 'lang-toggle') selectedLang = btn.dataset.value;
      if (group.id === 'tone-toggle') selectedTone = btn.dataset.value;
    });
  });
}

// --- Char counter ---
const inputEl = document.getElementById('input-text');
const charNum = document.getElementById('char-num');
inputEl.addEventListener('input', () => {
  charNum.textContent = inputEl.value.length;
});

// --- Elements ---
const translateBtn = document.getElementById('translate-btn');
const btnText = translateBtn.querySelector('.btn-text');
const btnSpinner = translateBtn.querySelector('.btn-spinner');
const outputSection = document.getElementById('output-section');
const outputLabel = document.getElementById('output-label');
const variantsRow = document.getElementById('variants-row');
const card1 = document.getElementById('variant-1');
const card2 = document.getElementById('variant-2');
const errorBox = document.getElementById('error-box');

// --- API call ---
async function callTranslate(tone, temperature) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: inputEl.value.trim(),
      target_language: selectedLang,
      tone,
      temperature,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || `Hata: ${res.status}`);
  return data.translated_text;
}

// --- Translate ---
translateBtn.addEventListener('click', async () => {
  const text = inputEl.value.trim();
  if (!text) { showError('Lütfen çevrilecek bir metin girin.'); return; }

  setLoading(true);
  hideError();
  outputSection.hidden = true;

  const langLabel = { english: 'İngilizce', german: 'Almanca', turkish: 'Türkçe' }[selectedLang] || selectedLang;
  const toneLabel = selectedTone === 'casual' ? 'Samimi' : 'Yarı Resmi';
  outputLabel.textContent = `${langLabel} · ${toneLabel}`;

  const t1 = document.getElementById('output-text-1');
  const t2 = document.getElementById('output-text-2');

  if (selectedTone === 'casual') {
    // Tek çıktı modu
    card2.hidden = true;
    card1.style.gridColumn = '1 / -1';
    setVariantLabel(1, 'Çeviri');

    t1.textContent = '';
    t1.classList.add('loading');
    outputSection.hidden = false;

    try {
      t1.textContent = await callTranslate('casual', 0.4);
    } catch (err) {
      outputSection.hidden = true;
      showError(err.message || 'Bağlantı hatası. Backend çalışıyor mu?');
    } finally {
      t1.classList.remove('loading');
    }

  } else {
    // Çift çıktı modu: yarı resmi + resmi
    card2.hidden = false;
    card1.style.gridColumn = '';
    setVariantLabel(1, 'Yarı Resmi');
    setVariantLabel(2, 'Resmi');

    t1.textContent = '';
    t2.textContent = '';
    t1.classList.add('loading');
    t2.classList.add('loading');
    outputSection.hidden = false;

    try {
      const [r1, r2] = await Promise.all([
        callTranslate('semi-formal', 0.4),
        callTranslate('formal', 0.3),
      ]);
      t1.textContent = r1;
      t2.textContent = r2;
      resetCopyBtn(1);
      resetCopyBtn(2);
    } catch (err) {
      outputSection.hidden = true;
      showError(err.message || 'Bağlantı hatası. Backend çalışıyor mu?');
    } finally {
      t1.classList.remove('loading');
      t2.classList.remove('loading');
    }
  }

  setLoading(false);
});

// Ctrl+Enter
inputEl.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') translateBtn.click();
});

// --- Copy buttons ---
document.querySelectorAll('.copy-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    const v = btn.dataset.variant;
    const text = document.getElementById(`output-text-${v}`).textContent;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      document.querySelectorAll('.variant-card').forEach(c => c.style.borderColor = '');
      document.getElementById(`variant-${v}`).style.borderColor = 'var(--success)';
      btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Kopyalandı!</span>`;
      btn.classList.add('copied');
      setTimeout(() => resetCopyBtn(v), 2500);
    } catch {
      btn.querySelector('span').textContent = 'Hata';
    }
  });
});

// --- Helpers ---
function setVariantLabel(v, label) {
  const badge = document.querySelector(`#variant-${v} .variant-badge`);
  if (badge) badge.textContent = label;
}

function resetCopyBtn(v) {
  const btn = document.querySelector(`.copy-btn[data-variant="${v}"]`);
  if (!btn) return;
  btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Kopyala</span>`;
  btn.classList.remove('copied');
  const card = document.getElementById(`variant-${v}`);
  if (card) card.style.borderColor = '';
}

function setLoading(loading) {
  translateBtn.disabled = loading;
  btnText.hidden = loading;
  btnSpinner.hidden = !loading;
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

function hideError() {
  errorBox.hidden = true;
}

// --- Image OCR ---
const imgInput       = document.getElementById('img-input');
const imgUploadLabel = document.getElementById('img-upload-label');
const imgBtnText     = document.getElementById('img-btn-text');
const imgPreviewWrap = document.getElementById('img-preview-wrap');
const imgPreview     = document.getElementById('img-preview');
const imgClearBtn    = document.getElementById('img-clear-btn');
const imgUrlBtn      = document.getElementById('img-url-btn');
const imgPasteBtn    = document.getElementById('img-paste-btn');
const urlInputRow    = document.getElementById('url-input-row');
const imgUrlInput    = document.getElementById('img-url-input');
const imgUrlGoBtn    = document.getElementById('img-url-go-btn');
const imgUrlCancel   = document.getElementById('img-url-cancel-btn');

// Merkezi OCR işleyici — base64 data URL alır, metni çıkarır
async function runOCR(base64DataUrl, previewSrc) {
  if (previewSrc) {
    imgPreview.src = previewSrc;
    imgPreviewWrap.hidden = false;
  }
  setImgLoading(true);
  hideError();
  try {
    const res = await fetch(OCR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_base64: base64DataUrl }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || `Hata: ${res.status}`);
    inputEl.value = data.extracted_text;
    charNum.textContent = inputEl.value.length;
    inputEl.focus();
  } catch (err) {
    showError('Görsel okunamadı: ' + (err.message || 'Bilinmeyen hata'));
    clearImage();
  } finally {
    setImgLoading(false);
  }
}

// --- 1. Dosyadan ---
imgInput.addEventListener('change', async () => {
  const file = imgInput.files[0];
  if (!file) return;
  const base64 = await fileToBase64(file);
  const preview = URL.createObjectURL(file);
  imgInput.value = '';
  await runOCR(base64, preview);
});

// --- 2. URL'den ---
imgUrlBtn.addEventListener('click', () => {
  urlInputRow.hidden = !urlInputRow.hidden;
  if (!urlInputRow.hidden) imgUrlInput.focus();
});

imgUrlCancel.addEventListener('click', () => {
  urlInputRow.hidden = true;
  imgUrlInput.value = '';
});

imgUrlGoBtn.addEventListener('click', fetchFromUrl);
imgUrlInput.addEventListener('keydown', e => { if (e.key === 'Enter') fetchFromUrl(); });

async function fetchFromUrl() {
  const url = imgUrlInput.value.trim();
  if (!url) return;
  imgUrlGoBtn.disabled = true;
  imgUrlGoBtn.textContent = 'Alınıyor...';
  hideError();
  try {
    const res = await fetch(FETCH_IMG_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || `Hata: ${res.status}`);
    urlInputRow.hidden = true;
    imgUrlInput.value = '';
    await runOCR(data.image_base64, data.image_base64);
  } catch (err) {
    showError('URL alınamadı: ' + (err.message || 'Bilinmeyen hata'));
  } finally {
    imgUrlGoBtn.disabled = false;
    imgUrlGoBtn.textContent = 'Yükle';
  }
}

// --- 3. Panodan (Ctrl+V veya buton) ---
imgPasteBtn.addEventListener('click', async () => {
  try {
    const items = await navigator.clipboard.read();
    let found = false;
    for (const item of items) {
      const imgType = item.types.find(t => t.startsWith('image/'));
      if (imgType) {
        const blob = await item.getType(imgType);
        const base64 = await blobToBase64(blob);
        const preview = URL.createObjectURL(blob);
        await runOCR(base64, preview);
        found = true;
        break;
      }
    }
    if (!found) showError('Panoda görsel bulunamadı. Önce bir görsel kopyalayın.');
  } catch {
    showError('Pano erişimi reddedildi. Ctrl+V ile yapıştırmayı deneyin.');
  }
});

// Sayfa genelinde Ctrl+V — görsel içeriyorsa otomatik yakala
document.addEventListener('paste', async (e) => {
  const items = Array.from(e.clipboardData?.items || []);
  const imgItem = items.find(i => i.type.startsWith('image/'));
  if (!imgItem) return;
  e.preventDefault();
  const blob = imgItem.getAsFile();
  const base64 = await blobToBase64(blob);
  const preview = URL.createObjectURL(blob);
  await runOCR(base64, preview);
});

// --- Temizle ---
imgClearBtn.addEventListener('click', clearImage);

function clearImage() {
  imgPreviewWrap.hidden = true;
  imgPreview.src = '';
  imgInput.value = '';
}

// --- Yardımcılar ---
function setImgLoading(on) {
  [imgUploadLabel, imgUrlBtn, imgPasteBtn].forEach(b => b.classList.toggle('loading', on));
  imgBtnText.textContent = on ? 'Okunuyor...' : 'Dosya';
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// --- PWA ---
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// --- Init ---
initToggles();
