/* 당근도움방 — 로그인 상태 · API 호출 공통 (2026-12-11) */
(function () {
  'use strict';

  var API_BASE = 'https://primeclass.kr/k7m';
  var TOKEN_KEY = 'dd_token_v1';
  var USER_KEY = 'dd_user_v1';

  function getToken() {
    try { return window.localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }

  function getCachedUser() {
    try {
      var raw = window.localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function setSession(token, user) {
    try {
      if (token) window.localStorage.setItem(TOKEN_KEY, token);
      if (user) window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (e) {}
    document.dispatchEvent(new CustomEvent('dd-auth-change'));
  }

  function clearSession() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
    } catch (e) {}
    document.dispatchEvent(new CustomEvent('dd-auth-change'));
  }

  function digits(v) {
    return String(v == null ? '' : v).replace(/[^0-9]/g, '');
  }

  function prettyPhone(v) {
    var d = digits(v);
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d;
  }

  function money(n) {
    var v = Number(String(n == null ? '' : n).replace(/[^0-9]/g, ''));
    return isNaN(v) ? '' : v.toLocaleString('ko-KR') + '원';
  }

  /**
   * 공통 호출 — JSON 본문과 Bearer 토큰을 붙이고, 실패는 {status, error, fields} 로 던진다.
   */
  async function request(path, options) {
    var opts = options || {};
    var headers = { 'Content-Type': 'application/json' };
    var token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    var res = await fetch(API_BASE + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store'
    });
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok || !data || data.ok === false) {
      var err = new Error((data && data.error) || ('http_' + res.status));
      err.status = res.status;
      err.error = (data && data.error) || 'http_' + res.status;
      err.fields = (data && data.fields) || null;
      if (res.status === 401) clearSession();
      throw err;
    }
    return data;
  }

  /** 저장된 토큰이 아직 살아 있는지 서버에 확인한다. */
  async function me() {
    if (!getToken()) return null;
    try {
      var data = await request('/daangn_auth_api.php?action=me');
      setSession(null, data.user);
      return data.user;
    } catch (e) {
      if (e.status === 401) return null;
      throw e;
    }
  }

  function loginUrl(next) {
    var here = next || (location.pathname.split('/').pop() + location.search + location.hash);
    return 'login.html' + (here ? '?next=' + encodeURIComponent(here) : '');
  }

  async function logout() {
    try { await request('/daangn_auth_api.php?action=logout', { method: 'POST', body: {} }); } catch (e) {}
    clearSession();
  }

  /* 헤더 — 로그인 전에는 [로그인], 후에는 [내 진행조회] */
  function renderHeader() {
    var user = getCachedUser();
    var loggedIn = !!getToken() && !!user;
    document.querySelectorAll('[data-dd-guest]').forEach(function (el) { el.hidden = loggedIn; });
    document.querySelectorAll('[data-dd-member]').forEach(function (el) { el.hidden = !loggedIn; });
    document.querySelectorAll('[data-dd-member-name]').forEach(function (el) {
      el.textContent = loggedIn ? (user.name || '회원') : '';
    });
  }

  document.addEventListener('dd-auth-change', renderHeader);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderHeader);
  } else {
    renderHeader();
  }

  /* 로그아웃 버튼 — 페이지 어디에 있어도 동작 */
  document.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-dd-logout]');
    if (!btn) return;
    event.preventDefault();
    logout().then(function () {
      if (btn.getAttribute('data-dd-logout') === 'stay') {
        renderHeader();
        if (window.DDPageRefresh) window.DDPageRefresh();
      } else {
        location.href = 'index.html';
      }
    });
  });

  window.DDAuth = {
    API_BASE: API_BASE,
    token: getToken,
    user: getCachedUser,
    setSession: setSession,
    clear: clearSession,
    request: request,
    me: me,
    logout: logout,
    refreshHeader: renderHeader,
    loginUrl: loginUrl,
    prettyPhone: prettyPhone,
    money: money,
    digits: digits
  };
})();
