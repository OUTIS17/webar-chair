const modes = {
  hiro: { title: 'اختبار Hiro', pattern: 'hiro.patt' },
  custom: { title: 'اختبار العلامة المخصّصة', pattern: 'marker01.patt' },
  chair: { title: 'معاينة الكرسي', pattern: 'marker01.patt' },
};
const home = document.querySelector('#home');
const cameraUI = document.querySelector('#camera-ui');
const status = document.querySelector('#status');
const scaleInput = document.querySelector('#scale');
const calibration = document.querySelector('#calibration');
let chair;
let cameraReady = false;
let markerFound = false;
let modelReady = false;
let failed = false;
let currentMode;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

function entity(tag, attributes = {}) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  return element;
}

function updateStatus() {
  if (failed) return;
  if (!cameraReady) {
    status.textContent = 'جاري تشغيل الكاميرا. اسمح باستخدامها لو ظهر طلب الإذن.';
  } else if (!markerFound) {
    status.textContent = 'وجّه الكاميرا نحو الإطار الأسود بالكامل.';
  } else if (currentMode === 'chair' && !modelReady) {
    status.textContent = 'تم التعرّف على العلامة. جاري تحميل الكرسي.';
  } else {
    status.textContent = 'تم التعرّف على العلامة.';
  }
}

function showError(message) {
  failed = true;
  status.textContent = message;
}

function updateScale() {
  if (!chair || !scaleInput.validity.valid || scaleInput.value === '') return;
  const scale = scaleInput.valueAsNumber;
  chair.setAttribute('scale', { x: scale, y: scale, z: scale });
}

async function startCamera(mode) {
  currentMode = mode;
  home.hidden = true;
  cameraUI.hidden = false;
  calibration.hidden = mode !== 'chair';
  document.body.classList.add('camera-active');
  document.querySelector('#mode-label').textContent = modes[mode].title;
  document.querySelector('#back').focus();
  updateStatus();

  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    showError('الكاميرا تحتاج متصفحًا يدعمها وصفحة تفتح عبر HTTPS أو localhost.');
    return;
  }

  try {
    await loadScript('aframe.min.js');
    await loadScript('aframe-ar.js');
  } catch {
    showError('تعذّر تحميل ملفات الواقع المعزّز. ارجع وحاول مرة أخرى.');
    return;
  }

  window.addEventListener('arjs-video-loaded', ({ detail }) => {
    cameraReady = true;
    const video = detail?.component;
    // Match the canvas to the full camera frame, including its cropped edges.
    const alignScene = () => {
      for (const property of ['width', 'height', 'marginLeft', 'marginTop']) {
        scene.style[property] = video.style[property];
      }
      scene.resize();
    };
    const resizeObserver = new ResizeObserver(alignScene);
    resizeObserver.observe(video);
    video.play().catch(() => {
      status.textContent = 'اضغط على الشاشة لتشغيل الكاميرا.';
    });
    updateStatus();
  }, { once: true });
  window.addEventListener('camera-error', () => {
    showError('تعذّر تشغيل الكاميرا. تأكّد من صلاحيات الموقع وأن الكاميرا متاحة، ثم حاول مرة أخرى.');
  }, { once: true });

  const scene = entity('a-scene', {
    embedded: '',
    arjs: 'sourceType: webcam; trackingMethod: artoolkit; detectionMode: mono; debugUIEnabled: false; cameraParametersUrl: ./camera_para.dat; errorPopup: error-popup;',
    'vr-mode-ui': 'enabled: false',
    renderer: 'antialias: true; alpha: true',
  });
  const marker = mode === 'chair'
    ? document.importNode(document.querySelector('#chair-scene').content.firstElementChild, true)
    : entity('a-marker', {
    type: 'pattern',
    url: './' + modes[mode].pattern,
    smooth: 'true',
    'smooth-count': '10',
    'smooth-tolerance': '0.01',
    'smooth-threshold': '5',
  });
  marker.addEventListener('markerFound', () => {
    markerFound = true;
    updateStatus();
  });
  marker.addEventListener('markerLost', () => {
    markerFound = false;
    updateStatus();
  });
  // A 20 cm print gives five marker units per meter.
  if (mode === 'chair') {
    chair = marker.querySelector('[gltf-model]');
    chair.addEventListener('model-loaded', () => {
      modelReady = true;
      updateStatus();
    });
    chair.addEventListener('model-error', () => showError('تعذّر تحميل موديل الكرسي.'));

  } else {
    const content = entity('a-entity', { scale: '5 5 5' });
    marker.append(content);
    content.append(entity('a-box', {
      width: '0.16',
      height: '0.16',
      depth: '0.16',
      position: '0 0.08 0',
      material: 'color: #ff2020',
    }));
  }
  scene.append(marker, entity('a-entity', { camera: '' }));
  document.body.append(scene);
  updateScale();
}

document.querySelectorAll('[data-mode]').forEach((button) => {
  button.addEventListener('click', () => startCamera(button.dataset.mode), { once: true });
});
document.querySelector('#back').addEventListener('click', () => {
  document.querySelector('#arjs-video')?.srcObject?.getTracks().forEach(track => track.stop());
  window.location.reload();
});
scaleInput.addEventListener('input', updateScale);
