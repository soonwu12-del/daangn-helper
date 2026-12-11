/* 당근도움방 랜딩 — 접수 전송 · 요약 복사 · 앵커 이동 (2026-12-11) */
(function () {
  'use strict';

  var API = 'https://primeclass.kr/k7m/daangn_order_api.php';
  var FEE_TEXT = '10,000원';
  var form = document.getElementById('ddApplyForm');
  var donePanel = document.getElementById('ddDonePanel');
  var landing = document.getElementById('ddLanding');

  function $(id) { return document.getElementById(id); }

  function digits(v) {
    return String(v == null ? '' : v).replace(/[^0-9]/g, '');
  }

  function prettyPhone(v) {
    var d = digits(v);
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d;
  }

  function flash(btn, message) {
    if (!btn) return;
    if (!btn.dataset.originLabel) btn.dataset.originLabel = btn.textContent || '';
    btn.textContent = message;
    window.clearTimeout(btn.__ddTimer);
    btn.__ddTimer = window.setTimeout(function () {
      btn.textContent = btn.dataset.originLabel;
      btn.classList.remove('is-flash');
    }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'readonly');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(area);
      if (ok) { resolve(); } else { reject(new Error('copy_failed')); }
    });
  }

  /* 앵커 이동 — 고정 헤더 높이만큼 보정 */
  document.addEventListener('click', function (event) {
    var link = event.target.closest('a[href^="#"]');
    if (!link) return;
    var id = (link.getAttribute('href') || '').slice(1);
    if (!id) return;
    var target = document.getElementById(id);
    if (!target) return;
    var head = document.querySelector('.dd-head');
    var offset = head ? head.getBoundingClientRect().height + 12 : 12;
    var top = target.getBoundingClientRect().top + window.pageYOffset - offset;
    event.preventDefault();
    window.scrollTo({ top: top, behavior: 'smooth' });
    if (history.replaceState) history.replaceState(null, '', '#' + id);
  });

  /* 요약 복사 */
  document.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-copy-target]');
    if (!btn) return;
    var target = document.getElementById(btn.getAttribute('data-copy-target'));
    if (!target) return;
    event.preventDefault();
    copyText((target.textContent || '').trim()).then(function () {
      flash(btn, btn.getAttribute('data-copy-done') || '복사했습니다');
    }).catch(function () {
      flash(btn, '복사가 안 되면 길게 눌러 선택해 주세요');
    });
  });

  function setFieldError(field, message) {
    var wrap = form.querySelector('.dd-field[data-field="' + field + '"]');
    if (!wrap) return;
    wrap.classList.add('is-error');
    var input = wrap.querySelector('input, textarea');
    if (input) input.setAttribute('aria-invalid', 'true');
    var note = wrap.querySelector('.dd-field-err');
    if (!note) {
      note = document.createElement('p');
      note.className = 'dd-field-err';
      wrap.appendChild(note);
    }
    note.textContent = message;
  }

  function clearErrors() {
    form.querySelectorAll('.dd-field.is-error').forEach(function (el) { el.classList.remove('is-error'); });
    form.querySelectorAll('.dd-field-err[data-js]').forEach(function (el) { el.remove(); });
    form.querySelectorAll('[aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
    form.querySelectorAll('.dd-field-err').forEach(function (el) {
      if (el.closest('.dd-field') && !el.hasAttribute('data-keep')) el.remove();
    });
    var agree = form.querySelector('.dd-agree');
    if (agree) agree.classList.remove('is-error');
    var agreeNote = form.querySelector('.dd-field-err[data-agree]');
    if (agreeNote) agreeNote.remove();
    var alert = form.querySelector('.dd-form-alert');
    if (alert) alert.remove();
  }

  function showAlert(message) {
    var alert = form.querySelector('.dd-form-alert');
    if (!alert) {
      alert = document.createElement('p');
      alert.className = 'dd-form-alert';
      alert.setAttribute('role', 'alert');
      form.insertBefore(alert, form.firstChild);
    }
    alert.textContent = message;
  }

  function field(name) {
    var el = form.elements.namedItem(name);
    return el && el.value != null ? String(el.value) : '';
  }

  function collect() {
    var agree = form.elements.namedItem('agree');
    return {
      name: field('name').trim(),
      phone: field('phone').trim(),
      product_url: field('product_url').trim(),
      price_label: field('price_label').trim(),
      address: field('address').trim(),
      memo: field('memo').trim(),
      agree: !!(agree && agree.checked),
      company: field('company')
    };
  }

  function validate(data) {
    var ok = true;
    if (!data.name) { setFieldError('name', '성함을 입력해 주세요.'); ok = false; }
    else if (data.name.length > 30) { setFieldError('name', '성함은 30자 이내로 입력해 주세요.'); ok = false; }
    var d = digits(data.phone);
    if (d.length < 9 || d.length > 11) { setFieldError('phone', '연락처를 정확히 입력해 주세요. (예: 010-1234-5678)'); ok = false; }
    if (!data.product_url) { setFieldError('product_url', '당근 상품 링크를 입력해 주세요.'); ok = false; }
    else {
      var good = false;
      try {
        var u = new URL(data.product_url);
        good = (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname;
      } catch (e) { good = false; }
      if (!good) { setFieldError('product_url', 'http:// 또는 https://로 시작하는 링크를 넣어 주세요.'); ok = false; }
    }
    if (data.address.length < 5) { setFieldError('address', '받으실 주소를 입력해 주세요.'); ok = false; }
    if (!data.agree) {
      var box = form.querySelector('.dd-agree');
      if (box) {
        box.classList.add('is-error');
        var note = document.createElement('p');
        note.className = 'dd-field-err';
        note.setAttribute('data-agree', '1');
        note.textContent = '개인정보 수집·이용 안내에 동의해 주세요.';
        box.parentNode.insertBefore(note, box.nextSibling);
      }
      ok = false;
    }
    return ok;
  }

  function summaryText(data, no) {
    var lines = [];
    lines.push('[당근도움방 · 전국 상품 대리구매 신청]');
    lines.push('접수번호: ' + (no || '(카톡 접수 예정)'));
    lines.push('성함: ' + data.name);
    lines.push('연락처: ' + prettyPhone(data.phone));
    lines.push('상품 링크: ' + data.product_url);
    if (data.price_label) lines.push('표기가: ' + data.price_label);
    lines.push('수령 주소: ' + data.address);
    if (data.memo) lines.push('요청사항: ' + data.memo.replace(/\s*\n\s*/g, ' '));
    lines.push('수수료: 건당 ' + FEE_TEXT + ' (택배비 실비 별도)');
    return lines.join('\n');
  }

  function showDone(state) {
    if (!donePanel) return;
    var noBox = $('ddDoneNoBox');
    var noEl = $('ddDoneNo');
    var title = $('ddDoneTitle');
    var sub = $('ddDoneSub');
    var stateEl = $('ddDoneState');
    var summary = $('ddSummaryText');

    if (state.ok) {
      stateEl.textContent = '접수 완료';
      title.textContent = '신청이 접수되었습니다';
      sub.innerHTML = '아래 접수번호를 <strong>당근도움방 카카오톡 채널</strong>에 남겨 주시면 확인이 훨씬 빨라집니다.<br>접수만으로 결제되지 않으며, 판매자 확인 후 <strong>총 견적을 먼저</strong> 안내드립니다.';
      noBox.hidden = false;
      noEl.textContent = state.no || '-';
    } else {
      stateEl.textContent = '카톡 접수 안내';
      title.textContent = '요약을 복사해 카톡으로 보내주세요';
      sub.innerHTML = '지금 자동 접수가 지연되고 있어요. 아래 <strong>신청 요약을 복사</strong>해 당근도움방 카톡방에 붙여 넣어 주시면 바로 접수해 드립니다.<br>접수만으로 결제되지 않습니다.';
      noBox.hidden = true;
      noEl.textContent = '-';
    }
    summary.textContent = state.summary;
    if (landing) landing.hidden = true;
    donePanel.hidden = false;
    window.scrollTo({ top: 0, behavior: 'auto' });
    var btn = $('ddCopyBtn');
    if (btn) btn.focus({ preventScroll: true });
  }

  function restoreForm() {
    if (donePanel) donePanel.hidden = true;
    if (landing) landing.hidden = false;
    var target = $('apply');
    if (target) {
      var head = document.querySelector('.dd-head');
      var offset = head ? head.getBoundingClientRect().height + 12 : 12;
      window.scrollTo({ top: target.getBoundingClientRect().top + window.pageYOffset - offset, behavior: 'auto' });
    }
  }

  async function submitForm(event) {
    if (event) event.preventDefault();
    if (!form) return;
    if (form.dataset.submitting === '1') return;
    clearErrors();
    var data = collect();
    if (!validate(data)) {
      var firstBad = form.querySelector('.dd-field.is-error input, .dd-field.is-error textarea');
      if (firstBad) firstBad.focus();
      else {
        var box = form.querySelector('.dd-agree');
        var check = form.querySelector('input[name="agree"]');
        if (check) check.focus();
      }
      return;
    }

    form.dataset.submitting = '1';
    var submit = form.querySelector('button[type="submit"]');
    var label = submit ? submit.textContent : '';
    if (submit) { submit.disabled = true; submit.textContent = '접수 중…'; }

    var payload = {
      name: data.name,
      phone: data.phone,
      product_url: data.product_url,
      price_label: data.price_label,
      address: data.address,
      memo: data.memo,
      agree: true,
      company: data.company
    };

    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, 15000);
    var result = null;
    var headers = { 'Content-Type': 'application/json' };
    try {
      if (window.DDAuth && window.DDAuth.token()) headers.Authorization = 'Bearer ' + window.DDAuth.token();
    } catch (e) {}
    try {
      var res = await fetch(API, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload),
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal
      });
      result = await res.json();
    } catch (err) {
      result = null;
    } finally {
      window.clearTimeout(timer);
      form.dataset.submitting = '0';
      if (submit) { submit.disabled = false; submit.textContent = label; }
    }

    if (result && result.ok) {
      showDone({ ok: true, no: result.no || '', summary: result.summary || summaryText(data, result.no) });
      return;
    }

    if (result && result.error === 'invalid' && result.fields) {
      Object.keys(result.fields).forEach(function (key) {
        if (key === 'agree') {
          var box = form.querySelector('.dd-agree');
          if (box) box.classList.add('is-error');
          return;
        }
        setFieldError(key, result.fields[key]);
      });
      showAlert('확인되지 않은 항목이 있습니다. 표시된 곳을 다시 확인해 주세요.');
      return;
    }

    if (result && result.error === 'too_many_requests') {
      showAlert('짧은 시간에 여러 번 접수되었습니다. 잠시 후 다시 시도해 주시거나 카카오톡 채널로 문의해 주세요.');
      return;
    }

    showDone({ ok: false, no: '', summary: summaryText(data, '') });
  }

  if (form) {
    form.addEventListener('submit', submitForm);
    form.addEventListener('input', function (event) {
      var wrap = event.target.closest('.dd-field');
      if (wrap && wrap.classList.contains('is-error')) {
        wrap.classList.remove('is-error');
        var note = wrap.querySelector('.dd-field-err');
        if (note && !note.hasAttribute('data-keep')) note.remove();
      }
      var box = form.querySelector('.dd-agree');
      if (box && box.classList.contains('is-error')) {
        box.classList.remove('is-error');
        var n = form.querySelector('.dd-field-err[data-agree]');
        if (n) n.remove();
      }
    });
  }

  var again = function (event) {
    if (event) event.preventDefault();
    restoreForm();
  };
  var againBtn = document.getElementById('ddAgain');
  if (againBtn) againBtn.addEventListener('click', again);

  /* ── 회원 로그인 상태 — 신청서 자동 채움 ───────────────── */
  var A = window.DDAuth;
  if (form && A) {
    var memNote = $('ddMemNote');
    var guestNote = $('ddGuestNote');

    var applyUser = function (user) {
      if (!user) return;
      var nameEl = form.elements.namedItem('name');
      var phoneEl = form.elements.namedItem('phone');
      var addrEl = form.elements.namedItem('address');
      if (nameEl) { nameEl.value = user.name || ''; nameEl.readOnly = true; }
      if (phoneEl) { phoneEl.value = user.phone_pretty || ''; phoneEl.readOnly = true; }
      if (addrEl && !addrEl.value) addrEl.value = user.default_address || '';
      if (memNote) memNote.hidden = false;
      if (guestNote) guestNote.hidden = true;
      document.querySelectorAll('[data-dd-member-name]').forEach(function (el) {
        el.textContent = user.name || '회원';
      });
    };

    var resetFields = function () {
      var nameEl = form.elements.namedItem('name');
      var phoneEl = form.elements.namedItem('phone');
      if (nameEl) { nameEl.readOnly = false; nameEl.value = ''; }
      if (phoneEl) { phoneEl.readOnly = false; phoneEl.value = ''; }
      if (memNote) memNote.hidden = true;
      if (guestNote) guestNote.hidden = false;
    };

    var cached = A.user();
    if (A.token() && cached) {
      applyUser(cached);
      A.me().then(function (user) {
        if (user) applyUser(user); else resetFields();
      }).catch(function () {});
    } else {
      resetFields();
    }

    document.addEventListener('dd-auth-change', function () {
      var user = A.user();
      if (A.token() && user) applyUser(user); else resetFields();
    });
  }
})();
