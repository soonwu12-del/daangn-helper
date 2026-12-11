/* 당근도움방 — 내 진행조회 (2026-12-11) */
(function () {
  'use strict';

  var A = window.DDAuth;
  var listHost = document.getElementById('ddMyList');
  var emptyBox = document.getElementById('ddMyEmpty');
  var alertBox = document.getElementById('ddMyAlert');
  var updated = document.getElementById('ddMyUpdated');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.dd-my-tab'));
  var state = { items: [], filter: 'all', timer: null, loading: false };

  var CARRIER_CODES = [
    { re: /우체국|우편/, code: '01' },
    { re: /CJ|대한통운/, code: '04' },
    { re: /한진/, code: '05' },
    { re: /로젠/, code: '06' },
    { re: /롯데/, code: '08' },
    { re: /CU|씨유/, code: '46' }
  ];

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function won(n) {
    if (n === null || n === undefined || n === '') return '-';
    var v = Number(n);
    return isNaN(v) ? '-' : v.toLocaleString('ko-KR') + '원';
  }

  function statusClass(key) {
    return 'is-' + String(key || 'received').replace(/_/g, '-');
  }

  function carrierCode(name) {
    var n = String(name || '');
    for (var i = 0; i < CARRIER_CODES.length; i++) {
      if (CARRIER_CODES[i].re.test(n)) return CARRIER_CODES[i].code;
    }
    return '';
  }

  function trackingLinks(carrier, no) {
    var q = encodeURIComponent((carrier ? carrier + ' ' : '') + no + ' 배송조회');
    var links = [{ label: '네이버 배송조회', href: 'https://search.naver.com/search.naver?query=' + q }];
    var code = carrierCode(carrier);
    if (code) {
      links.push({ label: '스마트택배 조회', href: 'https://tracker.delivery/#/' + code + '/' + encodeURIComponent(no) });
    }
    return links;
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
      ok ? resolve() : reject(new Error('copy_failed'));
    });
  }

  function flash(btn, message) {
    if (!btn) return;
    if (!btn.dataset.label) btn.dataset.label = btn.textContent || '';
    btn.textContent = message;
    window.clearTimeout(btn.__t);
    btn.__t = window.setTimeout(function () { btn.textContent = btn.dataset.label; }, 2000);
  }

  function timeline(order) {
    var steps = order.steps || [];
    return '<ol class="dd-timeline' + (order.cancelled ? ' is-cancelled' : '') + '">'
      + steps.map(function (step) {
        var cls = step.state === 'done' ? 'is-done' : (step.state === 'current' ? 'is-now' : (step.state === 'off' ? 'is-off' : ''));
        return '<li class="' + cls + '">'
          + '<span class="dd-tl-dot" aria-hidden="true"></span>'
          + '<b>' + esc(step.label) + '</b>'
          + '<em>' + (step.state === 'todo' || !step.at_label || step.at_label === '-' ? '' : esc(step.at_label.replace('2026.', ''))) + '</em>'
          + '</li>';
      }).join('')
      + '</ol>';
  }

  function quoteBlock(order) {
    var q = order.quote || {};
    if (!q.has) {
      return '<div class="dd-quote is-waiting">'
        + '<p class="dd-quote-kicker">확정 견적</p>'
        + '<p class="dd-quote-wait">판매자에게 배송 가능 여부를 확인하고 있습니다. 견적이 확정되면 여기와 담당자 안내에 표시됩니다.</p>'
        + '<p class="dd-quote-note">수수료는 건당 10,000원 고정, 택배비는 실비입니다.</p>'
        + '</div>';
    }
    var rows = '';
    if (q.product_price !== null) rows += '<li><span>상품가</span><b>' + won(q.product_price) + '</b></li>';
    if (q.shipping_fee !== null) rows += '<li><span>택배비 <em>실비</em></span><b>' + won(q.shipping_fee) + '</b></li>';
    rows += '<li><span>수수료 <em>고정</em></span><b>' + won(q.fee) + '</b></li>';
    var account = q.account_info
      ? '<div class="dd-account"><span>입금 계좌</span><b>' + esc(q.account_info) + '</b>'
        + '<button type="button" class="dd-mini-btn" data-copy="' + esc(q.account_info) + '">복사</button></div>'
      : '';
    return '<div class="dd-quote">'
      + '<p class="dd-quote-kicker">확정 견적</p>'
      + '<ul class="dd-quote-rows">' + rows + '</ul>'
      + '<div class="dd-quote-total"><span>총 입금액</span><strong>' + esc(q.total_label || '-') + '</strong></div>'
      + account
      + (q.note ? '<p class="dd-quote-note">' + esc(q.note) + '</p>' : '')
      + '<p class="dd-quote-note">입금 전 금액을 꼭 확인해 주세요. 견적에 없는 비용은 청구하지 않습니다.</p>'
      + '</div>';
  }

  function shippingBlock(order) {
    var s = order.shipping || {};
    if (!s.has) {
      if (order.status === 'shipped') {
        return '<div class="dd-ship"><p class="dd-ship-kicker">배송 정보</p><p class="dd-ship-wait">운송장 번호를 등록하고 있습니다. 잠시 후 새로고침해 주세요.</p></div>';
      }
      return '';
    }
    var links = trackingLinks(s.carrier, s.tracking_no);
    return '<div class="dd-ship">'
      + '<p class="dd-ship-kicker">배송 정보</p>'
      + '<div class="dd-ship-main">'
      + '<span class="dd-ship-carrier">' + esc(s.carrier || '택배') + '</span>'
      + '<b class="dd-ship-no">' + esc(s.tracking_no) + '</b>'
      + '<button type="button" class="dd-mini-btn" data-copy="' + esc(s.tracking_no) + '">운송장 복사</button>'
      + '</div>'
      + '<div class="dd-ship-links">'
      + links.map(function (l) {
        return '<a class="dd-ship-link" href="' + esc(l.href) + '" target="_blank" rel="noopener nofollow">' + esc(l.label) + ' →</a>';
      }).join('')
      + '</div>'
      + '</div>';
  }

  function orderCard(order) {
    var meta = [];
    if (order.price_label) meta.push('표기가 ' + order.price_label);
    return '<article class="dd-my-card ' + statusClass(order.status) + '" data-id="' + esc(order.id) + '">'
      + '<header class="dd-my-card-head">'
      + '<div class="dd-my-card-top">'
      + '<span class="dd-my-no">' + esc(order.no) + '</span>'
      + '<span class="dd-status ' + statusClass(order.status) + '">' + esc(order.status_label) + '</span>'
      + '</div>'
      + '<span class="dd-my-date">접수 ' + esc(order.created_label) + (meta.length ? ' · ' + esc(meta.join(' · ')) : '') + '</span>'
      + '</header>'
      + (order.cancelled ? '<p class="dd-my-cancel">이 신청은 취소되었습니다. 입금하신 금액이 있으면 담당자가 안내드립니다.</p>' : timeline(order))
      + '<div class="dd-my-body">'
      + quoteBlock(order)
      + shippingBlock(order)
      + '</div>'
      + (order.customer_message ? '<div class="dd-my-msg"><span>담당자 안내</span><p>' + esc(order.customer_message).replace(/\n/g, '<br>') + '</p></div>' : '')
      + '<details class="dd-my-detail">'
      + '<summary>신청 내용 보기</summary>'
      + '<dl>'
      + '<div><dt>상품 링크</dt><dd>' + (order.product_url
        ? '<a href="' + esc(order.product_url) + '" target="_blank" rel="noopener nofollow">' + esc(order.product_url) + '</a>'
        : '-') + '</dd></div>'
      + '<div><dt>받으실 주소</dt><dd>' + esc(order.address || '-') + '</dd></div>'
      + (order.memo ? '<div><dt>요청사항</dt><dd>' + esc(order.memo).replace(/\n/g, '<br>') + '</dd></div>' : '')
      + '<div><dt>마지막 변경</dt><dd>' + esc(order.updated_label || '-') + '</dd></div>'
      + '</dl>'
      + '</details>'
      + '</article>';
  }

  function visibleItems() {
    if (state.filter === 'active') {
      return state.items.filter(function (o) { return o.status !== 'shipped' && !o.cancelled; });
    }
    if (state.filter === 'done') {
      return state.items.filter(function (o) { return o.status === 'shipped'; });
    }
    return state.items;
  }

  function renderCounts() {
    var all = state.items.length;
    var done = state.items.filter(function (o) { return o.status === 'shipped'; }).length;
    var active = state.items.filter(function (o) { return o.status !== 'shipped' && !o.cancelled; }).length;
    var map = { all: all, active: active, done: done };
    tabs.forEach(function (tab) {
      var key = tab.getAttribute('data-filter');
      var b = tab.querySelector('b');
      if (b) b.textContent = map[key] == null ? 0 : map[key];
    });
  }

  function render() {
    var items = visibleItems();
    renderCounts();
    if (!items.length) {
      listHost.innerHTML = '';
      listHost.hidden = true;
      emptyBox.hidden = false;
      var title = emptyBox.querySelector('h2');
      var text = emptyBox.querySelector('.dd-my-empty-text');
      var cta = document.getElementById('ddMyEmptyCta');
      if (state.items.length === 0) {
        if (title) title.textContent = '아직 신청 내역이 없습니다';
        if (text) text.textContent = '당근 상품 링크만 붙여 넣으면 접수됩니다. 접수만으로 결제되지 않고, 판매자 확인 후 총 견적을 먼저 안내드립니다.';
        if (cta) cta.hidden = false;
      } else {
        if (title) title.textContent = '해당하는 신청이 없습니다';
        if (text) text.textContent = '다른 탭을 눌러 전체 내역을 확인해 주세요.';
        if (cta) cta.hidden = true;
      }
      return;
    }
    emptyBox.hidden = true;
    listHost.hidden = false;
    listHost.innerHTML = items.map(orderCard).join('');
  }

  function showAlert(message) {
    alertBox.textContent = message || '';
    alertBox.hidden = !message;
  }

  async function load(silent) {
    if (state.loading) return;
    if (!A.token()) {
      location.replace(A.loginUrl('mypage.html'));
      return;
    }
    state.loading = true;
    if (!silent) showAlert('');
    try {
      var data = await A.request('/daangn_order_api.php?action=my_orders');
      state.items = data.items || [];
      if (data.user) {
        A.setSession(null, data.user);
        fillProfile(data.user);
      }
      render();
      var now = new Date();
      updated.textContent = '마지막 업데이트 ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    } catch (err) {
      if (err.status === 401) {
        A.clear();
        location.replace(A.loginUrl('mypage.html'));
        return;
      }
      showAlert('신청 내역을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.');
    } finally {
      state.loading = false;
    }
  }

  /* ── 회원 정보 ───────────────────────────── */
  var pfName = document.getElementById('ddPfName');
  var pfAddr = document.getElementById('ddPfAddr');
  var pfErr = document.getElementById('ddPfErr');
  var pfSaved = document.getElementById('ddPfSaved');

  function fillProfile(user) {
    if (!user) return;
    var phone = document.getElementById('ddMyPhone');
    var addr = document.getElementById('ddMyAddr');
    if (phone) phone.textContent = user.phone_pretty || '-';
    if (addr) addr.textContent = user.default_address || '등록된 기본 주소 없음';
    if (pfName && !pfName.value) pfName.value = user.name || '';
    if (pfAddr && !pfAddr.value) pfAddr.value = user.default_address || '';
    document.querySelectorAll('[data-dd-member-name]').forEach(function (el) {
      el.textContent = user.name || '회원';
    });
    A.refreshHeader();
  }

  var profileForm = document.getElementById('ddProfileForm');
  if (profileForm) {
    profileForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      pfErr.hidden = true;
      pfSaved.hidden = true;
      try {
        var data = await A.request('/daangn_auth_api.php?action=profile', {
          method: 'POST',
          body: { name: pfName.value.trim(), default_address: pfAddr.value.trim() }
        });
        A.setSession(null, data.user);
        fillProfile(data.user);
        pfSaved.hidden = false;
      } catch (err) {
        pfErr.textContent = err.error === 'invalid_name' ? '성함을 확인해 주세요.' : '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';
        pfErr.hidden = false;
      }
    });
  }

  var pwForm = document.getElementById('ddPwForm');
  if (pwForm) {
    pwForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      var pwErr = document.getElementById('ddPwErr');
      var pwSaved = document.getElementById('ddPwSaved');
      pwErr.hidden = true;
      pwSaved.hidden = true;
      try {
        await A.request('/daangn_auth_api.php?action=password', {
          method: 'POST',
          body: { current: pwForm.elements.namedItem('current').value, next: pwForm.elements.namedItem('next').value }
        });
        pwForm.reset();
        pwSaved.hidden = false;
      } catch (err) {
        pwErr.textContent = err.error === 'invalid_credentials'
          ? '현재 비밀번호가 맞지 않습니다.'
          : (err.error === 'weak_password' ? '새 비밀번호는 8자 이상으로 정해 주세요.' : '변경하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        pwErr.hidden = false;
      }
    });
  }

  /* ── 이벤트 ─────────────────────────────── */
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) { t.classList.remove('is-on'); t.setAttribute('aria-selected', 'false'); });
      tab.classList.add('is-on');
      tab.setAttribute('aria-selected', 'true');
      state.filter = tab.getAttribute('data-filter') || 'all';
      render();
    });
  });

  document.getElementById('ddMyRefresh').addEventListener('click', function () { load(); });

  document.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-copy]');
    if (!btn) return;
    event.preventDefault();
    copyText(btn.getAttribute('data-copy') || '').then(function () {
      flash(btn, '복사했습니다');
    }).catch(function () {
      flash(btn, '길게 눌러 복사해 주세요');
    });
  });

  window.DDPageRefresh = function () { load(true); };

  fillProfile(A.user());
  load();
  state.timer = window.setInterval(function () {
    if (document.visibilityState === 'visible') load(true);
  }, 60000);
})();
