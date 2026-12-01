(function () {
  'use strict';

  const API_BASE = 'https://opapp.grandjoy.com/api';
  const LOGIN_URL = API_BASE + '/login/login';
  const AUTO_LOGIN_URL = API_BASE + '/login/autoLogin';
  const QR_URL = API_BASE + '/door/doorQuickMark';
  const PROJECT_LIST_URL = API_BASE + '/home/findProject';
  const LAST_PROJECT_URL = API_BASE + '/user/getLastProjectId';
  const SUCCESS = '1';
  const LOGIN_TYPE_PASSWORD = 1;
  const REFRESH_SEC = 10;
  const STORAGE_KEY = 'coffice_pass_lite_v1';

  const $ = (id) => document.getElementById(id);

  const ui = {
    screenQr: $('screen-qr'),
    screenLogin: $('screen-login'),
    projectName: $('project-name'),
    countdown: $('countdown'),
    statusMsg: $('status-msg'),
    loginError: $('login-error'),
    mobile: $('mobile'),
    password: $('password'),
    projectId: $('project-id'),
    tokenDirect: $('token-direct'),
    userIdDirect: $('user-id-direct'),
    projectPicker: $('project-picker'),
    projectPickerWrap: $('project-picker-wrap'),
  };

  let state = loadState();
  let refreshTimer = null;
  let countTimer = null;
  let countLeft = REFRESH_SEC;
  let qrInstance = null;
  let qrContainer = null;
  const QR_LEVEL_L = 1;

  function qrPixelSize() {
    return Math.round((252 * document.documentElement.clientWidth) / 375);
  }

  function payloadFingerprint(text) {
    let h = 5381;
    const s = String(text);
    for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
    return (h >>> 0).toString(16).toUpperCase().slice(0, 8);
  }

  function loadState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function deviceMeta() {
    const ua = navigator.userAgent || '';
    const android = ua.match(/Android\s+([\d.]+)/i);
    const version = android ? android[1] : '14';
    let model = 'Android WebView';
    if (ua.includes('Android')) {
      const m = ua.match(/;\s*([^;]+)\s+Build\//);
      if (m) model = m[1].trim();
    }
    return {
      mobileModel: model,
      mobileSystemVersion: 'Android ' + version,
    };
  }

  function deviceId() {
    if (!state.deviceNum) {
      state.deviceNum =
        'lite-' +
        ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) =>
          (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
        );
      saveState();
    }
    return state.deviceNum;
  }

  function wrapBody(data, extra) {
    return {
      data: data || {},
      timestamp: Date.now(),
      originType: '10',
      version: '1.0',
      token: state.token || '',
      projectId: state.projectId || '',
      imsi: '',
      deviceNum: deviceId(),
      appVersion: '1.1.18',
      deviceType: '10',
      skinClass: 'dark-theme',
      ...extra,
    };
  }

  async function apiPost(path, data, { silent } = {}) {
    const url =
      path +
      '?projectId=' +
      encodeURIComponent(state.projectId || '') +
      '&userId=' +
      encodeURIComponent(state.userId || '');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json;charset=UTF-8' },
      body: JSON.stringify(wrapBody(data)),
    });
    const json = await res.json();
    if (json.code !== SUCCESS) {
      if (!silent) {
        const detail = json.code ? '[' + json.code + '] ' : '';
        throw new Error(detail + (json.msg || '接口错误'));
      }
      return { ok: false, json };
    }
    return { ok: true, json };
  }

  async function loginWithPassword(mobile, password) {
    const meta = deviceMeta();
    const { ok, json } = await apiPost(LOGIN_URL, {
      mobile,
      password,
      mobileModel: meta.mobileModel,
      mobileSystemVersion: meta.mobileSystemVersion,
      type: LOGIN_TYPE_PASSWORD,
    });
    if (!ok) throw new Error(json.msg || '登录失败');
    applyLoginResult(json);
    state.mobile = mobile;
    saveState();
  }

  async function autoLogin() {
    if (!state.token || !state.mobile) return false;
    const { ok, json } = await apiPost(
      AUTO_LOGIN_URL,
      {
        mobile: state.mobile,
        deviceNum: deviceId(),
        mobileModel: deviceMeta().mobileModel,
        mobileSystemVersion: deviceMeta().mobileSystemVersion,
      },
      { silent: true }
    );
    if (!ok) return false;
    applyLoginResult(json);
    saveState();
    return true;
  }

  function applyLoginResult(json) {
    const r = json.result || {};
    state.token = r.token;
    state.userId = r.user && r.user.userId;
    state.userName = r.user && (r.user.userName || r.user.name);
    if (json.timestamp) state.serverTimestamp = json.timestamp;
    if (r.enterpriseInfo) state.enterpriseInfo = r.enterpriseInfo;
  }

  function applyProject(project) {
    if (!project) return false;
    const id = project.projectId != null ? project.projectId : project.id;
    if (id == null || id === '') return false;
    state.projectId = String(id);
    state.projectName = project.projectName || project.name || ('项目 ' + state.projectId);
    saveState();
    if (ui.projectName) ui.projectName.textContent = state.projectName;
    if (ui.projectPicker) ui.projectPicker.value = state.projectId;
    return true;
  }

  function isDefaultProject(p) {
    if (!p || p.defaultFlag == null) return false;
    const f = p.defaultFlag;
    if (typeof f === 'object' && f.code != null) return f.code === 10 || f.code === '10';
    return !!f;
  }

  async function ensureProject(options) {
    const force = options && options.force;
    const manual = ui.projectId && ui.projectId.value.trim();
    if (manual) {
      state.projectId = manual;
      state.projectName = '项目 ' + manual;
      saveState();
      return;
    }
    if (!force && state.projectId && state.projectName) return;

    const last = await apiPost(LAST_PROJECT_URL, {}, { silent: true });
    if (last.ok && last.json.result && applyProject(last.json.result)) return;

    const { ok, json } = await apiPost(PROJECT_LIST_URL, {}, { silent: true });
    if (!ok || !json.result || !json.result.length) {
      throw new Error('无法获取项目，请在登录页填写项目 ID 或点「切换项目」');
    }
    const picked =
      json.result.find(isDefaultProject) ||
      json.result.find((p) => (p.projectName || '').indexOf('中粮') >= 0) ||
      json.result[0];
    if (!applyProject(picked)) {
      throw new Error('项目数据异常');
    }
  }

  async function fillProjectPicker() {
    if (!ui.projectPicker) return;
    const { ok, json } = await apiPost(PROJECT_LIST_URL, {}, { silent: true });
    if (!ok || !json.result) return;
    ui.projectPicker.innerHTML = '';
    json.result.forEach((p) => {
      const id = String(p.projectId != null ? p.projectId : p.id);
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = p.projectName || p.name || id;
      if (id === state.projectId) opt.selected = true;
      ui.projectPicker.appendChild(opt);
    });
    if (ui.projectPickerWrap) ui.projectPickerWrap.classList.remove('hidden');
  }

  async function fetchQr() {
    ui.statusMsg.textContent = '正在获取二维码…';
    const { ok, json } = await apiPost(QR_URL, {}, { silent: true });
    if (!ok) {
      const detail = json.code ? '[' + json.code + '] ' : '';
      ui.statusMsg.textContent = detail + (json.msg || '获取失败，可切换项目后重试');
      if (ui.projectPickerWrap) ui.projectPickerWrap.classList.remove('hidden');
      const el = $('qrcode');
      if (el) el.innerHTML = '';
      return false;
    }
    const payload = json.result;
    if (!payload) {
      ui.statusMsg.textContent = '暂无通行权限或当前无有效码';
      return false;
    }
    const codeText = String(payload).trim();
    renderQr(codeText);
    ui.statusMsg.textContent =
      '请将二维码对准闸机或门禁扫描窗口 · 码长' +
      codeText.length +
      ' · 校验' +
      payloadFingerprint(codeText) +
      '（与官方同时刷新应对齐）';
    resetCountdown();
    return true;
  }

  function ensureQrEngine() {
    if (qrInstance) return;
    qrContainer = $('qrcode');
    const size = qrPixelSize();
    qrContainer.style.width = size + 'px';
    qrContainer.style.height = size + 'px';
    qrInstance = new QRCode(qrContainer, {
      width: size,
      height: size,
      correctLevel: QR_LEVEL_L,
      colorDark: '#000000',
      colorLight: '#ffffff',
    });
  }

  function renderQr(text) {
    ensureQrEngine();
    qrInstance.clear();
    qrInstance.makeCode(text);
    const img = qrContainer.querySelector('img');
    const canvas = qrContainer.querySelector('canvas');
    const size = qrPixelSize();
    if (img) {
      img.style.width = size + 'px';
      img.style.height = size + 'px';
      img.style.maxWidth = 'none';
      img.style.imageRendering = 'pixelated';
    }
    if (canvas) {
      canvas.style.width = size + 'px';
      canvas.style.height = size + 'px';
    }
  }

  function resetCountdown() {
    countLeft = REFRESH_SEC;
    ui.countdown.textContent = countLeft + ' 秒后自动刷新';
    clearInterval(countTimer);
    countTimer = setInterval(() => {
      countLeft -= 1;
      if (countLeft > 0) {
        ui.countdown.textContent = countLeft + ' 秒后自动刷新';
      } else {
        ui.countdown.textContent = '正在刷新…';
      }
    }, 1000);
  }

  function startAutoRefresh() {
    clearInterval(refreshTimer);
    refreshTimer = setInterval(() => fetchQr(), REFRESH_SEC * 1000);
  }

  function showQrScreen() {
    ui.screenLogin.classList.add('hidden');
    ui.screenQr.classList.remove('hidden');
    ui.projectName.textContent = state.projectName || '';
  }

  function showLoginScreen() {
    ui.screenQr.classList.add('hidden');
    ui.screenLogin.classList.remove('hidden');
    clearInterval(refreshTimer);
    clearInterval(countTimer);
  }

  async function enterApp() {
    try {
      if (!state.token) throw new Error('请先登录');
      const authed = await autoLogin();
      if (!authed && !state.token) throw new Error('登录已失效，请重新登录');
      await ensureProject({ force: false });
      showQrScreen();
      await fillProjectPicker();
      await fetchQr();
      startAutoRefresh();
    } catch (e) {
      showLoginScreen();
      ui.loginError.textContent = e.message || String(e);
      ui.loginError.classList.remove('hidden');
    }
  }

  $('login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    ui.loginError.classList.add('hidden');
    $('btn-login').disabled = true;
    try {
      const mobile = ui.mobile.value.trim();
      const password = ui.password.value;
      await loginWithPassword(mobile, password);
      const manualProject = ui.projectId.value.trim();
      if (manualProject) {
        state.projectId = manualProject;
        state.projectName = '项目 ' + manualProject;
        saveState();
      } else {
        state.projectId = '';
        state.projectName = '';
        await ensureProject({ force: true });
      }
      showQrScreen();
      await fillProjectPicker();
      await fetchQr();
      startAutoRefresh();
    } catch (e) {
      ui.loginError.textContent = e.message || String(e);
      ui.loginError.classList.remove('hidden');
    } finally {
      $('btn-login').disabled = false;
    }
  });

  $('btn-refresh').addEventListener('click', () => fetchQr());
  $('btn-settings').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    state = loadState();
    if (state.mobile) ui.mobile.value = state.mobile;
    showLoginScreen();
    ui.loginError.textContent = '已清除本地登录信息，请重新登录';
    ui.loginError.classList.remove('hidden');
  });

  const btnSwitch = $('btn-switch-project');
  if (btnSwitch) {
    btnSwitch.addEventListener('click', async () => {
      await fillProjectPicker();
      if (ui.projectPickerWrap) ui.projectPickerWrap.classList.remove('hidden');
    });
  }
  if (ui.projectPicker) {
    ui.projectPicker.addEventListener('change', async () => {
      const id = ui.projectPicker.value;
      const name = ui.projectPicker.options[ui.projectPicker.selectedIndex].text;
      state.projectId = id;
      state.projectName = name;
      saveState();
      ui.projectName.textContent = name;
      await fetchQr();
      startAutoRefresh();
    });
  }

  $('btn-token-save').addEventListener('click', async () => {
    ui.loginError.classList.add('hidden');
    const token = ui.tokenDirect.value.trim();
    const userId = ui.userIdDirect.value.trim();
    if (!token || !userId) {
      ui.loginError.textContent = '请填写 Token 和用户 ID';
      ui.loginError.classList.remove('hidden');
      return;
    }
    state.token = token;
    state.userId = userId;
    const manualProject = ui.projectId.value.trim();
    if (manualProject) {
      state.projectId = manualProject;
      state.projectName = '项目 ' + manualProject;
    }
    saveState();
    await enterApp();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ui.screenQr && !ui.screenQr.classList.contains('hidden')) {
      fetchQr();
    }
  });

  if (state.token && state.userId) {
    if (state.mobile) ui.mobile.value = state.mobile;
    enterApp();
  } else {
    if (state.mobile) ui.mobile.value = state.mobile;
    showLoginScreen();
  }
})();