/* 당근도움방 — 관리자 화면 (2026-12-11) */
(function () {
  'use strict';

  var API = 'https://primeclass.kr/k7m/daangn_admin_api.php';
  var TOKEN_KEY = 'dd_admin_token_v1';
  var NAME_KEY = 'dd_admin_name_v1';

  var STATUS = [
    { key: 'received', label: '접수' },
    { key: 'checking', label: '확인중' },
    { key: 'awaiting_payment', label: '입금대기' },
    { key: 'purchased', label: '구매완료' },
    { key: 'shipped', label: '발송완료' },
    { key: 'cancelled', label: '취소' }
  ];

  var state = { status: '', q: '', items: [], selected: null, detail: null, timer: null };

  function el(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function statusLabel(key) {
    for (var i = 0; i < STATUS.length; i++) { if (STATUS[i].key === key) return STATUS[i].label; }
    return '접수';
  }
  function statusClass(key) { return 'is-' + String(key || 'received').replace(/_/g, '-'); }
  function won(n) {
    if (n === null || n === undefined || n === '') return '-';
    var v = Number(n);
    return isNaN(v) ? '-' : v.toLocaleString('ko-KR') + '원';
  }

  /* ── 토큰 ──────────────────────────────── */
  function token() {
    try { return window.localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function setToken(t, name) {
    try {
      if (t) window.localStorage.setItem(TOKEN_KEY, t); else window.localStorage.removeItem(TOKEN_KEY);
      if (name) window.localStorage.setItem(NAME_KEY, name);
    } catch (e) {}
  }
  function adminName() {
    try { return window.localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; }
  }

  async function api(query, options) {
    var opts = options || {};
    var headers = { 'Content-Type': 'application/json' };
    var t = token();
    if (t) headers.Authorization = 'Bearer ' + t;
    var res = await fetch(API + query, {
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
      err.error = (data && data.error) || '';
      throw err;
    }
    return data;
  }

  function showAlert(message, kind) {
    var box = el('ddAdminAlert');
    if (!box) return;
    box.textContent = message || '';
    box.hidden = !message;
    box.classList.toggle('is-good', kind === 'good');
  }

  function toast(message, good) {
    showAlert(message, good ? 'good' : '');
    window.clearTimeout(toast.__t);
    toast.__t = window.setTimeout(function () { showAlert(''); }, 2600);
  }

  /* ── 로그인 ────────────────────────────── */
  var loginForm = el('ddAdminLoginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      var alertBox = el('ddAdminLoginAlert');
      alertBox.hidden = true;
      var id = loginForm.elements.namedItem('id').value.trim();
      var pw = loginForm.elements.namedItem('password').value;
      if (!id || !pw) {
        alertBox.textContent = '아이디와 비밀번호를 입력해 주세요.';
        alertBox.hidden = false;
        return;
      }
      var btn = loginForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = '확인 중…';
      try {
        var data = await api('?action=login', { method: 'POST', body: { id: id, password: pw } });
        setToken(data.token, (data.admin && data.admin.name) || '담당자');
        enterApp();
      } catch (err) {
        alertBox.textContent = err.error === 'invalid_credentials'
          ? '아이디 또는 비밀번호가 맞지 않습니다.'
          : (err.status === 429 ? '시도가 너무 잦습니다. 잠시 후 다시 시도해 주세요.' : '로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        alertBox.hidden = false;
      } finally {
        btn.disabled = false;
        btn.textContent = '로그인';
      }
    });
  }

  el('ddAdminLogout').addEventListener('click', async function () {
    try { await api('?action=logout', { method: 'POST', body: {} }); } catch (e) {}
    setToken('', '');
    location.reload();
  });

  function enterApp() {
    el('ddAdminLogin').hidden = true;
    el('ddAdminApp').hidden = false;
    el('ddAdminHeadActions').hidden = false;
    el('ddAdminWho').textContent = adminName() + '님';
    loadRows();
    window.clearInterval(state.timer);
    state.timer = window.setInterval(function () {
      if (document.visibilityState === 'visible' && !state.selected) loadRows(true);
    }, 60000);
  }

  /* ── 목록 ──────────────────────────────── */
  function renderCounts(counts) {
    var c = counts || {};
    var tabs = document.querySelectorAll('.dd-admin-tab');
    Array.prototype.forEach.call(tabs, function (tab) {
      var key = tab.getAttribute('data-status') || 'all';
      var n = key === '' ? c.all : c[key];
      var b = tab.querySelector('b');
      if (b) b.textContent = n || 0;
    });
  }

  function renderList() {
    var host = el('ddAdminList');
    if (!state.items.length) {
      host.innerHTML = '<p class="dd-admin-loading">조건에 맞는 신청이 없습니다.</p>';
      return;
    }
    host.innerHTML = state.items.map(function (row) {
      var sel = state.selected === row.id ? ' is-on' : '';
      var track = row.shipping && row.shipping.has ? ' · 운송장 ' + esc(row.shipping.tracking_no) : '';
      return '<button type="button" class="dd-admin-card ' + statusClass(row.status) + sel + '" data-id="' + esc(row.id) + '">'
        + '<span class="dd-admin-card-top"><span class="dd-admin-no">' + esc(row.no) + '</span>'
        + '<span class="dd-status ' + statusClass(row.status) + '">' + esc(statusLabel(row.status)) + '</span></span>'
        + '<strong>' + esc(row.name || '-') + ' <em>' + esc(row.phone_pretty || '') + '</em></strong>'
        + '<span class="dd-admin-card-meta">' + esc(row.created_label || '-') + track + '</span>'
        + '<span class="dd-admin-card-addr">' + esc(row.address || '') + '</span>'
        + '</button>';
    }).join('');
  }

  async function loadRows(silent) {
    if (!silent) el('ddAdminList').innerHTML = '<p class="dd-admin-loading">불러오는 중…</p>';
    try {
      var data = await api('?action=list&status=' + encodeURIComponent(state.status) + '&q=' + encodeURIComponent(state.q));
      state.items = data.items || [];
      renderCounts(data.counts);
      renderList();
      if (!silent) showAlert('');
    } catch (err) {
      if (err.status === 403) {
        setToken('', '');
        location.reload();
        return;
      }
      el('ddAdminList').innerHTML = '<p class="dd-admin-loading">목록을 불러오지 못했습니다.</p>';
    }
  }

  /* ── 상세 ──────────────────────────────── */
  function numInput(v) {
    if (v === null || v === undefined || v === '') return '';
    var n = Number(String(v).replace(/[^0-9]/g, ''));
    return isNaN(n) ? '' : String(n);
  }

  function historyList(history) {
    if (!history || !history.length) return '<p class="dd-admin-muted">기록이 없습니다.</p>';
    return '<ul class="dd-admin-history">' + history.slice().reverse().map(function (h) {
      return '<li><b>' + esc(statusLabel(h.status)) + '</b><span>' + esc(fmtMs(h.at)) + '</span><em>' + esc(h.by || '') + '</em></li>';
    }).join('') + '</ul>';
  }

  function fmtMs(ms) {
    var n = Number(ms || 0);
    if (!n) return '-';
    var d = new Date(n);
    function p(v) { return String(v).padStart(2, '0'); }
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function renderDetail(item) {
    state.detail = item;
    var host = el('ddAdminDetail');
    var q = item.quote || {};
    var s = item.shipping || {};
    var options = STATUS.map(function (st) {
      return '<option value="' + st.key + '"' + (st.key === item.status ? ' selected' : '') + '>' + st.label + '</option>';
    }).join('');
    var link = item.product_url
      ? '<a href="' + esc(item.product_url) + '" target="_blank" rel="noopener nofollow">' + esc(item.product_url) + '</a>'
      : '<span class="dd-admin-muted">링크 없음</span>';

    host.innerHTML = ''
      + '<div class="dd-admin-detail-body">'
      + '<header class="dd-admin-dhead">'
      + '<div><span class="dd-admin-no">' + esc(item.no) + '</span> <span class="dd-status ' + statusClass(item.status) + '">' + esc(statusLabel(item.status)) + '</span></div>'
      + '<span class="dd-admin-muted">접수 ' + esc(item.created_label) + '</span>'
      + '</header>'

      + '<section class="dd-admin-sec">'
      + '<h3>신청자</h3>'
      + '<div class="dd-admin-kv"><span>성함</span><b>' + esc(item.name) + '</b></div>'
      + '<div class="dd-admin-kv"><span>연락처</span><b><a href="tel:' + esc(item.phone_digits) + '">' + esc(item.phone_pretty) + '</a></b></div>'
      + '<div class="dd-admin-kv"><span>받으실 주소</span><b>' + esc(item.address) + '</b></div>'
      + '</section>'

      + '<section class="dd-admin-sec">'
      + '<h3>상품</h3>'
      + '<div class="dd-admin-kv"><span>링크</span><b class="dd-admin-url">' + link + '</b></div>'
      + '<div class="dd-admin-kv"><span>표기가</span><b>' + esc(item.price_label || '-') + '</b></div>'
      + '<div class="dd-admin-kv"><span>요청사항</span><b>' + (item.memo ? esc(item.memo).replace(/\n/g, '<br>') : '<span class="dd-admin-muted">없음</span>') + '</b></div>'
      + '</section>'

      + '<section class="dd-admin-sec dd-admin-sec--quote">'
      + '<h3>확정 견적 · 입금 안내</h3>'
      + '<div class="dd-admin-money">'
      + '<label>상품가<input id="ddPrice" inputmode="numeric" value="' + esc(numInput(q.product_price)) + '" placeholder="45000"></label>'
      + '<label>택배비<input id="ddShipFee" inputmode="numeric" value="' + esc(numInput(q.shipping_fee)) + '" placeholder="4000"></label>'
      + '<label>수수료<input id="ddFee" inputmode="numeric" value="' + esc(numInput(q.fee === undefined ? 10000 : q.fee)) + '" placeholder="10000"></label>'
      + '</div>'
      + '<div class="dd-admin-total">총 입금액 <b id="ddTotalPreview">' + esc(q.total_label || '—') + '</b></div>'
      + '<label class="dd-admin-field">입금 계좌·안내<input id="ddAccount" value="' + esc(q.account_info || '') + '" placeholder="예: 국민 000-00-000000 예금주" maxlength="300"></label>'
      + '<label class="dd-admin-field">견적 메모<input id="ddQuoteNote" value="' + esc(q.note || '') + '" placeholder="예: 12/13 18시까지 입금" maxlength="500"></label>'
      + '</section>'

      + '<section class="dd-admin-sec">'
      + '<h3>발송 정보</h3>'
      + '<div class="dd-admin-two">'
      + '<label class="dd-admin-field">택배사<input id="ddCarrier" value="' + esc(s.carrier || '') + '" placeholder="CJ대한통운" maxlength="30"></label>'
      + '<label class="dd-admin-field">운송장 번호<input id="ddTracking" value="' + esc(s.tracking_no || '') + '" placeholder="1234-5678-9012" maxlength="40"></label>'
      + '</div>'
      + '</section>'

      + '<section class="dd-admin-sec">'
      + '<h3>고객 안내 메시지</h3>'
      + '<textarea id="ddCustomerMsg" class="dd-admin-textarea" rows="3" maxlength="1000" placeholder="고객 진행조회 화면에 그대로 표시됩니다. 예: 판매자 확인 완료, 오늘 발송 예정입니다.">' + esc(item.customer_message || '') + '</textarea>'
      + '</section>'

      + '<section class="dd-admin-sec">'
      + '<h3>처리</h3>'
      + '<div class="dd-admin-two">'
      + '<label class="dd-admin-field">진행 상태<select id="ddStatus">' + options + '</select></label>'
      + '<label class="dd-admin-field">관리 메모 (고객에게 보이지 않음)<input id="ddAdminMemo" value="' + esc(item.admin_memo || '') + '" maxlength="2000" placeholder="판매자 응답·입금 확인 등"></label>'
      + '</div>'
      + '<div class="dd-admin-actions">'
      + '<button type="button" class="dd-btn dd-btn-ghost dd-btn-xs" id="ddDelete">삭제</button>'
      + '<button type="button" class="dd-btn dd-btn-ghost dd-btn-xs" id="ddCopySummary">신청 요약 복사</button>'
      + '<button type="button" class="dd-btn dd-btn-primary" id="ddSave">저장</button>'
      + '</div>'
      + '</section>'

      + '<section class="dd-admin-sec">'
      + '<h3>진행 이력</h3>'
      + historyList(item.history)
      + '</section>'
      + '</div>';

    el('ddSave').addEventListener('click', saveDetail);
    el('ddDelete').addEventListener('click', deleteRow);
    el('ddCopySummary').addEventListener('click', function () {
      copyText(item.summary_text || '').then(function () { toast('신청 요약을 복사했습니다.', true); });
    });
    ['ddPrice', 'ddShipFee', 'ddFee'].forEach(function (id) {
      var input = el(id);
      if (input) input.addEventListener('input', updateTotal);
    });
    updateTotal();
  }

  function updateTotal() {
    var out = el('ddTotalPreview');
    if (!out) return;
    var price = (el('ddPrice') || {}).value || '';
    var ship = (el('ddShipFee') || {}).value || '';
    var fee = (el('ddFee') || {}).value || '';
    var d = function (v) { return String(v).replace(/[^0-9]/g, ''); };
    if (!d(price) && !d(ship)) { out.textContent = '—'; return; }
    var total = (Number(d(price)) || 0) + (Number(d(ship)) || 0) + (Number(d(fee)) || 0);
    out.textContent = total.toLocaleString('ko-KR') + '원';
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve) {
      var area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(area);
      resolve();
    });
  }

  async function openDetail(id) {
    state.selected = id;
    renderList();
    el('ddAdminDetail').innerHTML = '<div class="dd-admin-empty"><p>불러오는 중…</p></div>';
    try {
      var data = await api('?action=detail&id=' + encodeURIComponent(id));
      renderDetail(data.item || {});
      if (window.matchMedia('(max-width: 980px)').matches) {
        el('ddAdminDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      el('ddAdminDetail').innerHTML = '<div class="dd-admin-empty"><p>상세를 불러오지 못했습니다.</p></div>';
    }
  }

  async function saveDetail() {
    if (!state.selected) return;
    var btn = el('ddSave');
    btn.disabled = true;
    btn.textContent = '저장 중…';
    try {
      var data = await api('', {
        method: 'POST',
        body: {
          action: 'update',
          id: state.selected,
          status: el('ddStatus').value,
          admin_memo: el('ddAdminMemo').value,
          customer_message: el('ddCustomerMsg').value,
          quote: {
            product_price: el('ddPrice').value,
            shipping_fee: el('ddShipFee').value,
            fee: el('ddFee').value,
            account_info: el('ddAccount').value,
            note: el('ddQuoteNote').value
          },
          shipping: {
            carrier: el('ddCarrier').value,
            tracking_no: el('ddTracking').value
          }
        }
      });
      toast('저장했습니다. 고객 진행조회에 바로 반영됩니다.', true);
      await loadRows(true);
      if (data && data.item) renderDetail(data.item);
    } catch (err) {
      toast('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      btn.disabled = false;
      btn.textContent = '저장';
    }
  }

  async function deleteRow() {
    if (!state.selected) return;
    if (!window.confirm('이 신청을 삭제할까요? 삭제하면 되돌릴 수 없습니다.')) return;
    try {
      await api('', { method: 'POST', body: { action: 'delete', id: state.selected } });
      toast('삭제했습니다.', true);
      state.selected = null;
      el('ddAdminDetail').innerHTML = '<div class="dd-admin-empty"><p class="dd-admin-empty-ico" aria-hidden="true">🥕</p><p>왼쪽에서 신청을 고르세요.</p></div>';
      await loadRows(true);
    } catch (err) {
      toast('삭제하지 못했습니다.');
    }
  }

  /* ── 이벤트 ─────────────────────────────── */
  el('ddAdminTabs').addEventListener('click', function (event) {
    var btn = event.target.closest('.dd-admin-tab');
    if (!btn) return;
    document.querySelectorAll('.dd-admin-tab').forEach(function (b) { b.classList.remove('is-on'); });
    btn.classList.add('is-on');
    state.status = btn.getAttribute('data-status') || '';
    loadRows();
  });

  var qTimer = null;
  el('ddAdminQ').addEventListener('input', function () {
    window.clearTimeout(qTimer);
    qTimer = window.setTimeout(function () {
      state.q = el('ddAdminQ').value.trim();
      loadRows();
    }, 250);
  });

  el('ddAdminRefresh').addEventListener('click', function () {
    loadRows();
    if (state.selected) openDetail(state.selected);
  });

  el('ddAdminCsv').addEventListener('click', async function () {
    try {
      var url = API + '?action=export&status=' + encodeURIComponent(state.status) + '&q=' + encodeURIComponent(state.q);
      var res = await fetch(url, {
        headers: { Authorization: 'Bearer ' + token() },
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store'
      });
      if (!res.ok) throw new Error('csv_failed');
      var blob = await res.blob();
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'daangn_orders.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    } catch (err) {
      toast('CSV를 내려받지 못했습니다.');
    }
  });

  el('ddAdminList').addEventListener('click', function (event) {
    var card = event.target.closest('[data-id]');
    if (card) openDetail(card.getAttribute('data-id'));
  });

  el('ddUserDelete').addEventListener('click', async function () {
    var phone = String(el('ddUserPhone').value || '').replace(/[^0-9]/g, '');
    if (phone.length < 10) {
      toast('휴대폰 번호를 정확히 입력해 주세요.');
      return;
    }
    if (!window.confirm('이 번호의 회원 계정을 삭제할까요? 신청 기록은 남고 계정 연결만 끊깁니다.')) return;
    try {
      var data = await api('', { method: 'POST', body: { action: 'user_delete', phone: phone } });
      if (data.deleted) {
        el('ddUserPhone').value = '';
        toast('계정을 삭제했습니다. 연결된 신청 ' + (data.orders_unlinked || 0) + '건은 기록으로 남습니다.', true);
        loadRows(true);
      } else {
        toast('해당 번호의 계정을 찾지 못했습니다.');
      }
    } catch (err) {
      toast('계정을 삭제하지 못했습니다.');
    }
  });

  /* 시작 */
  if (token()) {
    enterApp();
  }
})();
