/* 당근도움방 — 로그인 · 회원가입 (2026-12-11) */
(function () {
  'use strict';

  var A = window.DDAuth;
  var loginForm = document.getElementById('ddLoginForm');
  var joinForm = document.getElementById('ddJoinForm');
  var alertBox = document.getElementById('ddAuthAlert');
  var title = document.getElementById('ddAuthTitle');
  var sub = document.getElementById('ddAuthSub');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.dd-auth-tab'));

  var next = '';
  try {
    next = new URLSearchParams(location.search).get('next') || '';
  } catch (e) { next = ''; }
  // 외부 주소로 튕기지 않도록 같은 폴더의 페이지만 허용
  if (!/^[A-Za-z0-9._-]+\.html(\?[^\s]*)?(#\S*)?$/.test(next)) next = '';

  function goNext() {
    location.replace(next || 'mypage.html');
  }

  function showAlert(message) {
    if (!alertBox) return;
    alertBox.textContent = message || '';
    alertBox.hidden = !message;
  }

  function setErr(form, key, message) {
    var note = form.querySelector('[data-err="' + key + '"]');
    if (!note) return;
    if (message) {
      note.textContent = message;
      note.hidden = false;
      var field = note.closest('.dd-field');
      if (field) field.classList.add('is-error');
    } else {
      note.textContent = '';
      note.hidden = true;
      var wrap = note.closest('.dd-field');
      if (wrap) wrap.classList.remove('is-error');
    }
  }

  function clearErrors(form) {
    form.querySelectorAll('[data-err]').forEach(function (n) {
      n.textContent = '';
      n.hidden = true;
      var field = n.closest('.dd-field');
      if (field) field.classList.remove('is-error');
    });
    showAlert('');
  }

  function switchTab(name) {
    var isJoin = name === 'join';
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (loginForm) loginForm.hidden = isJoin;
    if (joinForm) joinForm.hidden = !isJoin;
    if (title) title.textContent = isJoin ? '회원가입' : '로그인';
    if (sub) sub.textContent = isJoin
      ? '휴대폰 번호와 비밀번호만 있으면 됩니다. 가입 즉시 신청 내역이 연결됩니다.'
      : '신청 내역·견적·운송장 번호를 사이트에서 바로 확인하세요.';
    clearErrors(loginForm);
    clearErrors(joinForm);
    var first = (isJoin ? joinForm : loginForm);
    if (first) {
      var input = first.querySelector('input');
      if (input && window.matchMedia('(min-width: 861px)').matches) input.focus({ preventScroll: true });
    }
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () { switchTab(tab.getAttribute('data-tab') || 'login'); });
  });
  document.querySelectorAll('[data-tab-jump]').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-tab-jump') || 'login'); });
  });

  function busy(form, on, label) {
    var btn = form.querySelector('button[type="submit"]');
    if (!btn) return;
    if (on) {
      btn.dataset.label = btn.textContent;
      btn.textContent = label;
      btn.disabled = true;
    } else {
      btn.textContent = btn.dataset.label || btn.textContent;
      btn.disabled = false;
    }
  }

  /* ── 로그인 ─────────────────────────────── */
  if (loginForm) {
    loginForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      clearErrors(loginForm);
      var phone = loginForm.elements.namedItem('phone');
      var pw = loginForm.elements.namedItem('password');
      var digits = A.digits(phone ? phone.value : '');
      var ok = true;
      if (digits.length < 10 || digits.length > 11) {
        setErr(loginForm, 'phone', '휴대폰 번호를 정확히 입력해 주세요.');
        ok = false;
      }
      if (!pw || pw.value === '') {
        setErr(loginForm, 'password', '비밀번호를 입력해 주세요.');
        ok = false;
      }
      if (!ok) return;

      busy(loginForm, true, '로그인 중…');
      try {
        var data = await A.request('/daangn_auth_api.php?action=login', {
          method: 'POST',
          body: { phone: digits, password: pw.value }
        });
        A.setSession(data.token, data.user);
        goNext();
      } catch (err) {
        if (err.error === 'invalid_credentials') {
          showAlert('휴대폰 번호 또는 비밀번호가 맞지 않습니다. 다시 확인해 주세요.');
        } else if (err.status === 429) {
          showAlert('시도가 너무 잦습니다. 잠시 후 다시 시도해 주세요.');
        } else {
          showAlert('로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.');
        }
      } finally {
        busy(loginForm, false);
      }
    });
  }

  /* ── 회원가입 ───────────────────────────── */
  if (joinForm) {
    joinForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      clearErrors(joinForm);
      var f = function (name) { return joinForm.elements.namedItem(name); };
      var name = f('name');
      var phone = f('phone');
      var pw = f('password');
      var pw2 = f('password2');
      var addr = f('address');
      var agree = f('agree');
      var digits = A.digits(phone ? phone.value : '');
      var ok = true;

      if (!name || !name.value.trim()) {
        setErr(joinForm, 'name', '성함을 입력해 주세요.');
        ok = false;
      }
      if (digits.length < 10 || digits.length > 11) {
        setErr(joinForm, 'phone', '휴대폰 번호를 정확히 입력해 주세요.');
        ok = false;
      }
      if (!pw || pw.value.length < 8) {
        setErr(joinForm, 'password', '비밀번호는 8자 이상으로 정해 주세요.');
        ok = false;
      }
      if (!pw2 || pw2.value !== (pw ? pw.value : '')) {
        setErr(joinForm, 'password2', '비밀번호가 서로 다릅니다.');
        ok = false;
      }
      if (!agree || !agree.checked) {
        setErr(joinForm, 'agree', '개인정보 수집·이용에 동의해 주세요.');
        ok = false;
      }
      if (!ok) return;

      busy(joinForm, true, '가입 중…');
      try {
        var data = await A.request('/daangn_auth_api.php?action=register', {
          method: 'POST',
          body: {
            name: name.value.trim(),
            phone: digits,
            password: pw.value,
            address: addr ? addr.value.trim() : '',
            agree: true
          }
        });
        A.setSession(data.token, data.user);
        goNext();
      } catch (err) {
        if (err.fields) {
          Object.keys(err.fields).forEach(function (key) {
            if (key === 'agree') {
              var note = joinForm.querySelector('[data-err="agree"]');
              if (note) { note.textContent = err.fields.agree; note.hidden = false; }
              return;
            }
            setErr(joinForm, key, err.fields[key]);
          });
        } else if (err.error === 'phone_taken') {
          setErr(joinForm, 'phone', '이미 가입된 번호입니다. 로그인해 주세요.');
        } else if (err.status === 429) {
          showAlert('가입 시도가 너무 잦습니다. 잠시 후 다시 시도해 주세요.');
        } else {
          showAlert('가입에 실패했습니다. 잠시 후 다시 시도해 주세요.');
        }
      } finally {
        busy(joinForm, false);
      }
    });
  }

  // 이미 로그인돼 있으면 바로 내 진행조회로
  if (A.token() && A.user()) {
    var p = A.me().then(function (user) {
      if (user) goNext();
    }).catch(function () {});
    if (p) p.catch(function () {});
  }

  switchTab(/join|signup/.test(location.hash) ? 'join' : 'login');
})();
