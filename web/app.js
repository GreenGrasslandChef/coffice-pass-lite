(function () {
  'use strict';

  const API_BASE = 'https://opapp.grandjoy.com/api';
  const LOGIN_URL = API_BASE + '/login/login';
  const AUTO_LOGIN_URL = API_BASE + '/login/autoLogin';
  const QR_URL = API_BASE + '/door/doorQuickMark';
  const PROJECT_LIST_URL = API_BASE + '/home/findProject';
  const SUCCESS = '1';
  const LOGIN_TYPE_PASSWORD = 1;
  const REFRESH_SEC = 15;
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
  };

  let state = loadState();
  let refreshTimer = null;
  let countTimer = null;
  let countLeft = REFRESH_SEC;
  let qrInstance = null;
  const QR_LEVEL_L = 1;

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
  }

  async function ensureProject() {
    if (state.projectId && state.projectName) return;
    const manual = ui.projectId.value.trim();
    if (manual) {
      state.projectId = manual;
      state.projectName = '项目 ' + manual;
      saveState();
      return;
    }
    const { ok, json } = await apiPost(PROJECT_LIST_URL, {}, { silent: true });
    if (!ok || !json.result || !json.result.length) {
      throw new Error('无法获取项目列表，请在登录页填写项目 ID');
    }
    const picked = json.result.find((p) => p.defaultFlag) || json.result[0];
    state.projectId = String(picked.projectId || picked.id);
    state.projectName = picked.projectName || picked.name || state.projectId;
    saveState();
  }

  async function fetchQr() {
    ui.statusMsg.textContent = '正在获取二维码…';
    const { ok, json } = await apiPost(QR_URL, {}, { silent: true });
    if (!ok) {
      ui.statusMsg.textContent = json.msg || '获取失败，点击刷新重试';
      return false;
    }
    const payload = json.result;
    if (!payload) {
      ui.statusMsg.textContent = '暂无通行权限或当前无有效码';
      return false;
    }
    renderQr(payload);
    ui.statusMsg.textContent = '请将二维码对准闸机或门禁扫描窗口';
    resetCountdown();
    return true;
  }

  function renderQr(text) {
    const el = $('qrcode');
    const size = Math.min(Math.floor(window.innerWidth * 0.72), 280);
    el.innerHTML = '';
    qrInstance = new QRCode(el, {
      width: size,
      height: size,
      correctLevel: QR_LEVEL_L,
    });
    qrInstance.makeCode(text);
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
      await ensureProject();
      showQrScreen();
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
      }
      await ensureProject();
      showQrScreen();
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
  $('btn-settings').addEventListener('click', () => showLoginScreen());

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