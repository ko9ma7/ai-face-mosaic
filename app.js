import {
  FilesetResolver,
  FaceDetector,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

const WASM_ROOT =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

// State
const state = {
  detector: null,
  detectorReady: false,
  items: [], // { id, name, img, faces: [{x,y,w,h,score,masked}], manualBoxes: [{x,y,w,h}], inferMs }
  activeIndex: -1,
  effectStyle: "mosaic", // 'mosaic' | 'blur' | 'emoji'
  emoji: "😎",
  intensity: 16,
  paddingPct: 18,
  minConfidence: 0.35,
  roundMask: true,
  interactionMode: "toggle", // 'toggle' | 'draw'
  compareOriginal: false,
  hoveredFaceIdx: -1,
  drawing: null, // { startX, startY, curX, curY } in image coordinates
};

// DOM Elements
const $ = (id) => document.getElementById(id);
const modelStatus = $("modelStatus");
const dropZone = $("dropZone");
const fileInput = $("fileInput");
const btnSample = $("btnSample");
const queueBar = $("queueBar");
const queueCount = $("queueCount");
const queueList = $("queueList");
const btnDownloadAll = $("btnDownloadAll");
const workspace = $("workspace");
const canvas = $("previewCanvas");
const ctx = canvas.getContext("2d");
const canvasOverlayTip = $("canvasOverlayTip");

const btnModeToggle = $("btnModeToggle");
const btnModeDraw = $("btnModeDraw");
const btnCompare = $("btnCompare");
const btnClearManual = $("btnClearManual");

const statDetected = $("statDetected");
const statMasked = $("statMasked");
const statTime = $("statTime");
const statRes = $("statRes");

const styleBtns = document.querySelectorAll(".style-btn");
const emojiPicker = $("emojiPicker");
const emojiBtns = document.querySelectorAll(".emoji-btn");
const intensityRange = $("intensityRange");
const intensityLabel = $("intensityLabel");
const intensityVal = $("intensityVal");
const paddingRange = $("paddingRange");
const paddingVal = $("paddingVal");
const confidenceRange = $("confidenceRange");
const confidenceVal = $("confidenceVal");
const chkRound = $("chkRound");

const faceChipList = $("faceChipList");
const btnMaskAll = $("btnMaskAll");
const btnUnmaskAll = $("btnUnmaskAll");
const btnDownloadPng = $("btnDownloadPng");
const btnDownloadJpg = $("btnDownloadJpg");

// 1. Initialize MediaPipe FaceDetector (GPU -> CPU fallback)
async function initDetector() {
  setStatus("loading", "MediaPipe AI 모델 불러오는 중...");
  try {
    const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);
    try {
      state.detector = await FaceDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
        runningMode: "IMAGE",
        minDetectionConfidence: state.minConfidence,
      });
    } catch {
      state.detector = await FaceDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
        runningMode: "IMAGE",
        minDetectionConfidence: state.minConfidence,
      });
    }
    state.detectorReady = true;
    setStatus("ready", "로컬 AI 준비 완료 (WASM)");
  } catch (err) {
    console.error("MediaPipe init error:", err);
    setStatus("error", "AI 모델 로드 실패 (새로고침 필요)");
  }
}

function setStatus(kind, text) {
  modelStatus.className = `status-pill ${kind}`;
  modelStatus.querySelector(".status-text").textContent = text;
}

// 2. Run Face Detection on an HTMLImageElement
async function detectFaces(item) {
  if (!state.detectorReady) {
    await initDetector();
  }
  await state.detector.setOptions({
    minDetectionConfidence: state.minConfidence,
  });

  const t0 = performance.now();
  const result = state.detector.detect(item.img);
  const t1 = performance.now();

  item.inferMs = Math.max(1, Math.round(t1 - t0));
  item.faces = (result.detections || []).map((det) => {
    const b = det.boundingBox;
    const score = det.categories?.[0]?.score ?? 0;
    return {
      x: b.originX,
      y: b.originY,
      w: b.width,
      h: b.height,
      score,
      masked: true,
    };
  });
}

// 3. Load image from File or URL
function loadImageFromSrc(src, name) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve({ img, name });
    img.onerror = reject;
    img.src = src;
  });
}

async function handleFiles(fileList) {
  const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;

  for (const file of files) {
    const url = URL.createObjectURL(file);
    const { img } = await loadImageFromSrc(url, file.name);
    const item = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      img,
      faces: [],
      manualBoxes: [],
      inferMs: 0,
    };
    await detectFaces(item);
    state.items.push(item);
  }

  state.activeIndex = state.items.length - 1;
  workspace.classList.remove("hidden");
  renderQueue();
  renderAll();
  workspace.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function loadSamplePhoto() {
  btnSample.disabled = true;
  btnSample.textContent = "⏳ AI 얼굴 분석 중...";
  try {
    const { img } = await loadImageFromSrc("./sample-group.jpg", "sample-group.jpg");
    const item = {
      id: `sample_${Date.now()}`,
      name: "sample-cafe-friends.jpg",
      img,
      faces: [],
      manualBoxes: [],
      inferMs: 0,
    };
    await detectFaces(item);
    state.items.push(item);
    state.activeIndex = state.items.length - 1;
    workspace.classList.remove("hidden");
    renderQueue();
    renderAll();
    workspace.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    alert("샘플 이미지를 불러오는 중 오류가 발생했습니다.");
    console.error(err);
  } finally {
    btnSample.disabled = false;
    btnSample.textContent = "✨ 샘플 사진으로 1초 체험";
  }
}

// 4. Compute padded box
function getExpandedBox(box, imgW, imgH) {
  const padRatio = state.paddingPct / 100;
  const padX = box.w * padRatio;
  const padY = box.h * padRatio;
  const x = Math.max(0, box.x - padX);
  const y = Math.max(0, box.y - padY);
  const w = Math.min(imgW - x, box.w + padX * 2);
  const h = Math.min(imgH - y, box.h + padY * 2);
  return { x, y, w, h };
}

// 5. Render Masked Image onto a target 2D Canvas Context
function drawMaskedImage(targetCtx, item, includeGuides = false) {
  const { img } = item;
  const W = img.naturalWidth;
  const H = img.naturalHeight;

  targetCtx.clearRect(0, 0, W, H);
  targetCtx.drawImage(img, 0, 0, W, H);

  if (state.compareOriginal) return;

  const activeBoxes = [
    ...item.faces.filter((f) => f.masked).map((f) => getExpandedBox(f, W, H)),
    ...item.manualBoxes,
  ];

  // Offscreen canvas for pixelation/blur
  const off = document.createElement("canvas");
  const offCtx = off.getContext("2d");

  for (const box of activeBoxes) {
    const bx = Math.round(box.x);
    const by = Math.round(box.y);
    const bw = Math.max(2, Math.round(box.w));
    const bh = Math.max(2, Math.round(box.h));

    targetCtx.save();
    if (state.effectStyle !== "emoji") {
      targetCtx.beginPath();
      if (state.roundMask) {
        targetCtx.ellipse(
          bx + bw / 2,
          by + bh / 2,
          bw / 2,
          bh / 2,
          0,
          0,
          Math.PI * 2
        );
      } else {
        targetCtx.rect(bx, by, bw, bh);
      }
      targetCtx.clip();
    }

    if (state.effectStyle === "mosaic") {
      // Scale block size relative to image width so high-res photos still look crisp
      const scaleFactor = Math.max(1, W / 900);
      const blockSize = Math.max(4, Math.round(state.intensity * scaleFactor));
      const sw = Math.max(2, Math.ceil(bw / blockSize));
      const sh = Math.max(2, Math.ceil(bh / blockSize));
      off.width = sw;
      off.height = sh;
      offCtx.imageSmoothingEnabled = true;
      offCtx.clearRect(0, 0, sw, sh);
      offCtx.drawImage(img, bx, by, bw, bh, 0, 0, sw, sh);

      targetCtx.imageSmoothingEnabled = false;
      targetCtx.drawImage(off, 0, 0, sw, sh, bx, by, bw, bh);
      targetCtx.imageSmoothingEnabled = true;
    } else if (state.effectStyle === "blur") {
      const blurPx = Math.max(6, Math.round(state.intensity * (W / 700)));
      targetCtx.filter = `blur(${blurPx}px)`;
      targetCtx.drawImage(
        img,
        Math.max(0, bx - blurPx),
        Math.max(0, by - blurPx),
        Math.min(W - Math.max(0, bx - blurPx), bw + blurPx * 2),
        Math.min(H - Math.max(0, by - blurPx), bh + blurPx * 2),
        Math.max(0, bx - blurPx),
        Math.max(0, by - blurPx),
        Math.min(W - Math.max(0, bx - blurPx), bw + blurPx * 2),
        Math.min(H - Math.max(0, by - blurPx), bh + blurPx * 2)
      );
      targetCtx.filter = "none";
    } else if (state.effectStyle === "emoji") {
      const size = Math.max(bw, bh) * 1.08;
      targetCtx.font = `${Math.round(size)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.fillText(state.emoji, bx + bw / 2, by + bh / 2 + size * 0.05);
    }

    targetCtx.restore();
  }

  // Interactive guides only on preview canvas
  if (includeGuides) {
    const lw = Math.max(2, W / 380);
    item.faces.forEach((f, idx) => {
      const box = getExpandedBox(f, W, H);
      const isHover = idx === state.hoveredFaceIdx;
      targetCtx.save();
      targetCtx.lineWidth = isHover ? lw * 1.6 : lw;
      targetCtx.setLineDash(f.masked ? [lw * 3, lw * 2] : [lw * 2, lw * 2]);
      targetCtx.strokeStyle = f.masked
        ? isHover
          ? "#38bdf8"
          : "rgba(255, 255, 255, 0.72)"
        : "#22c55e";
      targetCtx.strokeRect(box.x, box.y, box.w, box.h);

      // Small label badge
      const fontSize = Math.max(13, Math.round(W / 62));
      const label = `#${idx + 1} ${f.masked ? "가림" : "해제"} (${Math.round(f.score * 100)}%)`;
      targetCtx.font = `700 ${fontSize}px Pretendard, sans-serif`;
      const tw = targetCtx.measureText(label).width;
      const pad = fontSize * 0.4;
      const ly = Math.max(0, box.y - fontSize - pad * 1.4);
      targetCtx.fillStyle = f.masked ? "rgba(15, 23, 42, 0.8)" : "rgba(22, 163, 74, 0.9)";
      targetCtx.fillRect(box.x, ly, tw + pad * 2, fontSize + pad * 1.1);
      targetCtx.fillStyle = "#ffffff";
      targetCtx.textBaseline = "top";
      targetCtx.fillText(label, box.x + pad, ly + pad * 0.55);
      targetCtx.restore();
    });

    // Manual boxes border
    item.manualBoxes.forEach((box) => {
      targetCtx.save();
      targetCtx.lineWidth = lw;
      targetCtx.strokeStyle = "#f59e0b";
      targetCtx.strokeRect(box.x, box.y, box.w, box.h);
      targetCtx.restore();
    });

    // Active drag box
    if (state.drawing) {
      const x = Math.min(state.drawing.startX, state.drawing.curX);
      const y = Math.min(state.drawing.startY, state.drawing.curY);
      const w = Math.abs(state.drawing.curX - state.drawing.startX);
      const h = Math.abs(state.drawing.curY - state.drawing.startY);
      targetCtx.save();
      targetCtx.lineWidth = lw * 1.4;
      targetCtx.strokeStyle = "#f59e0b";
      targetCtx.fillStyle = "rgba(245, 158, 11, 0.2)";
      targetCtx.fillRect(x, y, w, h);
      targetCtx.strokeRect(x, y, w, h);
      targetCtx.restore();
    }
  }
}

function getActiveItem() {
  return state.items[state.activeIndex] || null;
}

function renderAll() {
  const item = getActiveItem();
  if (!item) return;

  canvas.width = item.img.naturalWidth;
  canvas.height = item.img.naturalHeight;
  drawMaskedImage(ctx, item, true);

  // Telemetry
  const maskedFaces = item.faces.filter((f) => f.masked).length;
  statDetected.textContent = `${item.faces.length}명`;
  statMasked.textContent = `${maskedFaces + item.manualBoxes.length}개`;
  statTime.textContent = `${item.inferMs}ms`;
  statRes.textContent = `${item.img.naturalWidth} × ${item.img.naturalHeight}`;

  btnClearManual.classList.toggle("hidden", item.manualBoxes.length === 0);

  // Face Chips
  faceChipList.innerHTML = "";
  if (!item.faces.length) {
    faceChipList.innerHTML =
      '<span class="empty-note">감지된 얼굴이 없습니다. 민감도를 낮추거나 수동 영역 추가를 이용해 보세요.</span>';
  } else {
    item.faces.forEach((f, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `face-chip ${f.masked ? "masked" : ""}`;
      btn.textContent = `얼굴 #${idx + 1} ${f.masked ? "✓ 가림" : "○ 해제"}`;
      btn.addEventListener("click", () => {
        f.masked = !f.masked;
        renderAll();
      });
      faceChipList.appendChild(btn);
    });
  }
}

function renderQueue() {
  if (state.items.length <= 1) {
    queueBar.classList.add("hidden");
    return;
  }
  queueBar.classList.remove("hidden");
  queueCount.textContent = state.items.length;
  queueList.innerHTML = "";
  state.items.forEach((item, idx) => {
    const div = document.createElement("div");
    div.className = `queue-thumb ${idx === state.activeIndex ? "active" : ""}`;
    div.innerHTML = `<img src="${item.img.src}" alt="" /><span class="q-badge">${item.faces.length}명</span>`;
    div.addEventListener("click", () => {
      state.activeIndex = idx;
      renderQueue();
      renderAll();
    });
    queueList.appendChild(div);
  });
}

// 6. Canvas coordinate conversion
function getCanvasCoords(evt) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (evt.clientX - rect.left) * scaleX,
    y: (evt.clientY - rect.top) * scaleY,
  };
}

function findFaceAt(item, x, y) {
  const W = item.img.naturalWidth;
  const H = item.img.naturalHeight;
  for (let i = item.faces.length - 1; i >= 0; i--) {
    const box = getExpandedBox(item.faces[i], W, H);
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
      return i;
    }
  }
  return -1;
}

// Pointer Events on Canvas
canvas.addEventListener("pointerdown", (e) => {
  const item = getActiveItem();
  if (!item) return;
  const pt = getCanvasCoords(e);

  if (state.interactionMode === "toggle") {
    const idx = findFaceAt(item, pt.x, pt.y);
    if (idx !== -1) {
      item.faces[idx].masked = !item.faces[idx].masked;
      renderAll();
    }
  } else {
    canvas.setPointerCapture(e.pointerId);
    state.drawing = { startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y };
    renderAll();
  }
});

canvas.addEventListener("pointermove", (e) => {
  const item = getActiveItem();
  if (!item) return;
  const pt = getCanvasCoords(e);

  if (state.interactionMode === "toggle") {
    const idx = findFaceAt(item, pt.x, pt.y);
    if (idx !== state.hoveredFaceIdx) {
      state.hoveredFaceIdx = idx;
      renderAll();
    }
  } else if (state.drawing) {
    state.drawing.curX = pt.x;
    state.drawing.curY = pt.y;
    renderAll();
  }
});

canvas.addEventListener("pointerup", () => {
  const item = getActiveItem();
  if (!item || !state.drawing) return;
  const x = Math.min(state.drawing.startX, state.drawing.curX);
  const y = Math.min(state.drawing.startY, state.drawing.curY);
  const w = Math.abs(state.drawing.curX - state.drawing.startX);
  const h = Math.abs(state.drawing.curY - state.drawing.startY);
  if (w > 12 && h > 12) {
    item.manualBoxes.push({ x, y, w, h });
  }
  state.drawing = null;
  renderAll();
});

// 7. Export clean full-resolution image (no guides, no EXIF)
function exportItem(item, mime = "image/png") {
  const out = document.createElement("canvas");
  out.width = item.img.naturalWidth;
  out.height = item.img.naturalHeight;
  const outCtx = out.getContext("2d");
  drawMaskedImage(outCtx, item, false);

  const ext = mime === "image/jpeg" ? "jpg" : "png";
  const base = item.name.replace(/\.[^.]+$/, "");
  const link = document.createElement("a");
  link.download = `${base}_faceshield.${ext}`;
  link.href = out.toDataURL(mime, 0.92);
  link.click();
}

// 8. Wire UI Controls
fileInput.addEventListener("change", (e) => handleFiles(e.target.files));
btnSample.addEventListener("click", loadSamplePhoto);

["dragenter", "dragover"].forEach((ev) => {
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });
});
["dragleave", "drop"].forEach((ev) => {
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
  });
});
dropZone.addEventListener("drop", (e) => handleFiles(e.dataTransfer.files));

btnModeToggle.addEventListener("click", () => {
  state.interactionMode = "toggle";
  btnModeToggle.classList.add("active");
  btnModeDraw.classList.remove("active");
  canvas.classList.remove("draw-mode");
  canvasOverlayTip.textContent = "얼굴을 클릭하면 모자이크를 개별 해제/적용할 수 있어요";
});

btnModeDraw.addEventListener("click", () => {
  state.interactionMode = "draw";
  btnModeDraw.classList.add("active");
  btnModeToggle.classList.remove("active");
  canvas.classList.add("draw-mode");
  canvasOverlayTip.textContent = "차량 번호판·택배 송장·뒷모습 위를 드래그해 추가 가림하세요";
});

const startCompare = () => {
  state.compareOriginal = true;
  renderAll();
};
const endCompare = () => {
  state.compareOriginal = false;
  renderAll();
};
btnCompare.addEventListener("pointerdown", startCompare);
btnCompare.addEventListener("pointerup", endCompare);
btnCompare.addEventListener("pointerleave", endCompare);

btnClearManual.addEventListener("click", () => {
  const item = getActiveItem();
  if (!item) return;
  item.manualBoxes = [];
  renderAll();
});

styleBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    styleBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.effectStyle = btn.dataset.style;
    emojiPicker.classList.toggle("hidden", state.effectStyle !== "emoji");
    intensityLabel.textContent =
      state.effectStyle === "blur"
        ? "블러 강도"
        : state.effectStyle === "mosaic"
          ? "모자이크 블록 크기"
          : "모자이크 강도 (스티커 모드 미사용)";
    renderAll();
  });
});

emojiBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    emojiBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.emoji = btn.dataset.emoji;
    renderAll();
  });
});

intensityRange.addEventListener("input", () => {
  state.intensity = Number(intensityRange.value);
  intensityVal.textContent = state.intensity;
  renderAll();
});

paddingRange.addEventListener("input", () => {
  state.paddingPct = Number(paddingRange.value);
  paddingVal.textContent = `+${state.paddingPct}%`;
  renderAll();
});

confidenceRange.addEventListener("change", async () => {
  state.minConfidence = Number(confidenceRange.value) / 100;
  confidenceVal.textContent = state.minConfidence.toFixed(2);
  const item = getActiveItem();
  if (item) {
    await detectFaces(item);
    renderQueue();
    renderAll();
  }
});

confidenceRange.addEventListener("input", () => {
  confidenceVal.textContent = (Number(confidenceRange.value) / 100).toFixed(2);
});

chkRound.addEventListener("change", () => {
  state.roundMask = chkRound.checked;
  renderAll();
});

btnMaskAll.addEventListener("click", () => {
  const item = getActiveItem();
  if (!item) return;
  item.faces.forEach((f) => (f.masked = true));
  renderAll();
});

btnUnmaskAll.addEventListener("click", () => {
  const item = getActiveItem();
  if (!item) return;
  item.faces.forEach((f) => (f.masked = false));
  renderAll();
});

btnDownloadPng.addEventListener("click", () => {
  const item = getActiveItem();
  if (item) exportItem(item, "image/png");
});

btnDownloadJpg.addEventListener("click", () => {
  const item = getActiveItem();
  if (item) exportItem(item, "image/jpeg");
});

btnDownloadAll.addEventListener("click", () => {
  state.items.forEach((item, idx) => {
    setTimeout(() => exportItem(item, "image/png"), idx * 250);
  });
});

// Boot
initDetector();
