// Màn hình cổng kiểm soát: nhận mã thẻ từ đầu đọc USB (giả lập bàn phím) và hiển thị kết quả
(function () {
  const $ = (id) => document.getElementById(id);
  const uidInput = $('uid');
  const card = $('resultCard');
  const band = $('band');
  const body = $('body');
  const reader = $('scanForm');
  const btnMismatch = $('btnMismatch');
  let last = null;
  let busy = false;
  let resetTimer = null;
  let lastTopId = null;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MODE_TEXT = { in: 'Cổng vào', out: 'Cổng ra', auto: 'Tự động (vào/ra theo lượt)' };

  // Chế độ cổng lưu trên máy (mỗi máy tính đặt ở một cổng)
  const savedMode = localStorage.getItem('gateMode') || 'auto';
  (document.querySelector(`input[name=mode][value=${savedMode}]`) || $('mAuto')).checked = true;
  const mode = () => document.querySelector('input[name=mode]:checked').value;
  document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
    localStorage.setItem('gateMode', r.value);
    if (!last) idle();
    uidInput.focus();
  }));

  // Giữ con trỏ trong ô mã thẻ để đầu đọc USB luôn gõ đúng chỗ; báo trạng thái trên thanh đầu đọc
  const syncReader = () => {
    const live = document.activeElement === uidInput;
    reader.classList.toggle('live', live);
    $('readerTxt').textContent = live ? 'Đầu đọc sẵn sàng' : 'Bấm vào đây để nhận thẻ';
  };
  uidInput.addEventListener('focus', syncReader);
  uidInput.addEventListener('blur', syncReader);
  reader.addEventListener('click', () => uidInput.focus());
  document.addEventListener('click', (e) => {
    if (!e.target.closest('select, button, a, input, label, [data-bs-toggle]')) uidInput.focus();
  });
  setInterval(() => {
    const a = document.activeElement;
    if (!a || a === document.body) uidInput.focus();
  }, 1500);

  // Âm báo: tiếng cao = hợp lệ, 2 tiếng = cảnh báo, tiếng trầm dài = từ chối
  let ctx;
  function beep(level) {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const tones = level === 'success' ? [[880, 0.12]] : level === 'warning' ? [[660, 0.1], [660, 0.1]] : [[220, 0.45]];
      let t = ctx.currentTime;
      tones.forEach(([f, d]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.type = 'square'; g.gain.value = 0.06;
        o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + d); t += d + 0.06;
      });
    } catch (e) { /* trình duyệt chặn âm thanh – bỏ qua */ }
  }

  // Biển số xe máy VN 2 dòng: "43B1-777.88" → 43-B1 / 777.88
  function plateHtml(plate) {
    const p = String(plate || '');
    const m = p.match(/^(\d{2})\s*-?\s*([A-ZĐ]{1,2}\d{0,2})\s*[- ]\s*([\d.]+)$/i);
    if (!m) return `<div class="vn-plate single"><span class="l1">${esc(p)}</span></div>`;
    return `<div class="vn-plate"><span class="l1">${esc(m[1])}-${esc(m[2].toUpperCase())}</span><span class="l2">${esc(m[3])}</span></div>`;
  }

  function expChip(p) {
    if (p.days_left == null) return '';
    const cls = p.days_left < 0 ? 'exp-bad' : p.days_left <= 3 ? 'exp-warn' : 'exp-ok';
    const txt = p.days_left < 0 ? `Quá hạn ${-p.days_left} ngày` : `Còn ${p.days_left} ngày`;
    return `<span class="exp-chip ${cls}"><i class="bi bi-calendar-check"></i> ${esc(p.expires_text)} · ${txt}</span>`;
  }

  const ICON = { success: 'check-circle-fill', warning: 'exclamation-triangle-fill', danger: 'x-octagon-fill' };
  const LOGO = card.dataset.logo || '';

  // Dấu đóng lên thẻ khi bị từ chối
  function stampText(r) {
    const t = `${r.title || ''} ${r.reason || ''}`.toLowerCase();
    if (t.includes('khoá') || t.includes('khóa')) return 'ĐÃ KHOÁ';
    if (t.includes('hết hạn') || t.includes('quá hạn')) return 'HẾT HẠN';
    if (t.includes('biển số')) return 'SAI BIỂN SỐ';
    return 'TỪ CHỐI';
  }

  // Thẻ sinh viên đã liên kết: vẽ theo mẫu thẻ sinh viên (views/partials/scard.ejs)
  function scardHtml(p, r, tone, expTxt) {
    const deny = r.level === 'danger';
    const fac = String(p.faculty || '').replace(/^Khoa /, '');
    return `<div class="scard appear ${deny ? 'dim' : ''}">
        <span class="sc-band"></span><img class="sc-wm" src="${esc(LOGO)}" alt="">
        <div class="sc-in">
          <div class="sc-head"><img class="sc-logo" src="${esc(LOGO)}" alt="">
            <div class="sc-org"><span>ĐẠI HỌC ĐÀ NẴNG</span><b>TRƯỜNG ĐẠI HỌC SƯ PHẠM</b><i></i><em>THẺ SINH VIÊN</em></div></div>
          <div class="sc-park"><b>P</b><span>GỬI XE<br>VÉ THÁNG</span></div>
          <div class="sc-mid">
            <div class="sc-left"><span class="sc-tri"></span><span class="sc-chip"></span><span class="sc-nfc"><i class="bi bi-wifi"></i></span></div>
            <div class="sc-info">
              <div class="sc-name">${esc(p.full_name)}</div>
              <div class="sc-row"><span>Lớp:</span><b>${esc(p.class_name)}</b></div>
              <div class="sc-row"><span>Khoa:</span><b>${esc(fac)}</b></div>
              <div class="sc-row"><span>Xe:</span><b>${esc(p.vehicle_type)} <small>${esc(p.vehicle_desc || '')}</small></b></div>
              <div class="sc-row"><span>Hạn vé:</span><b>${esc(p.expires_text || '—')}</b><em class="sc-tone ${tone}">${expTxt}</em></div>
            </div>
          </div>
          <div class="sc-right"><div class="sc-photo"><i class="bi bi-person-fill"></i></div>
            <div class="sc-mssv"><span>Mã sinh viên:</span><b>${esc(p.mssv)}</b></div></div>
          <div class="sc-foot"><span class="sc-k">Biển số</span><b class="sc-plate">${esc(p.plate)}</b>${r.uid ? `<span class="sc-uid"><i class="bi bi-broadcast"></i> ${esc(r.uid)}</span>` : ''}</div>
        </div>
        ${deny ? `<div class="pass-stamp">${stampText(r)}</div>` : ''}
      </div>`;
  }

  // Thẻ gửi xe của sinh viên vừa quẹt (mẫu thẻ dùng chung, xem public/css/pass.css)
  function passHtml(p, r) {
    const d = p.days_left;
    const tone = d == null ? '' : d < 0 ? 'bad' : d <= 3 ? 'warn' : 'ok';
    const expTxt = d == null ? 'Chưa kích hoạt' : d < 0 ? `Quá hạn ${-d} ngày` : `Còn ${d} ngày`;
    if (p.card_kind === 'student') return scardHtml(p, r, tone, expTxt);
    const deny = r.level === 'danger';
    return `<div class="pass appear ${deny ? 'dim' : ''}">
        <span class="pass-edge"></span><img class="pass-wm" src="${esc(LOGO)}" alt="">
        <div class="pass-in">
          <div class="pass-top"><img class="pass-logo" src="${esc(LOGO)}" alt="">
            <div class="pass-org"><small>ĐẠI HỌC ĐÀ NẴNG</small><b>TRƯỜNG ĐẠI HỌC SƯ PHẠM</b></div><i class="bi bi-wifi pass-nfc"></i></div>
          <div class="pass-title">THẺ GỬI XE VÉ THÁNG <span class="pass-tag">${p.card_kind === 'student' ? 'THẺ SV' : 'RFID'}</span>${r.uid ? `<span class="pass-uid">${esc(r.uid)}</span>` : ''}</div>
          <div class="pass-mid"><div class="pass-chip"></div>
            <div class="pass-who"><div class="pass-name">${esc(p.full_name)}</div>
              <div class="pass-sub"><span>MSSV <b>${esc(p.mssv)}</b></span><span>Lớp <b>${esc(p.class_name)}</b></span></div>
              <div class="pass-fac">${esc(p.faculty)}</div></div></div>
          <div class="pass-foot">
            <div class="pass-f"><span>Biển số</span><b class="pass-plate">${esc(p.plate)}</b></div>
            <div class="pass-f"><span>Phương tiện</span><b>${esc(p.vehicle_type)}</b><small>${esc(p.vehicle_desc || '')}</small></div>
            <div class="pass-f pass-exp ${tone}"><span>Hạn vé</span><b>${esc(p.expires_text || '—')}</b><em>${expTxt}</em></div>
          </div>
        </div>
        ${deny ? `<div class="pass-stamp">${stampText(r)}</div>` : ''}
      </div>`;
  }

  function setState(level) {
    card.className = `card result-card state-${level}`;
    void card.offsetWidth;
    if (level !== 'idle') card.classList.add('flash-in');
  }

  function show(r) {
    last = r;
    setState(r.level);
    band.innerHTML = `<i class="bi bi-${ICON[r.level] || 'info-circle-fill'} bi-big"></i>
      <div><div class="title">${esc(r.title)}</div><div class="reason">${esc(r.reason || '')}</div></div>`;
    const p = r.person;
    if (p) {
      const timeIn = r.time_in ? `<span>Giờ vào</span><b>${esc(String(r.time_in).slice(11, 16))} · ${esc(String(r.time_in).slice(8, 10))}/${esc(String(r.time_in).slice(5, 7))}</b>` : '';
      body.innerHTML = `<div class="scan-view">
          <div class="sv-card">${passHtml(p, r)}</div>
          <div class="sv-info">
            <div class="sv-k">Biển số đã đăng ký · đối chiếu với xe</div>
            ${plateHtml(p.plate)}
            <div class="sv-rows">
              <span>Phương tiện</span><b>${esc(p.vehicle_type)}${p.vehicle_desc ? ' · ' + esc(p.vehicle_desc) : ''}</b>
              <span>Khoa</span><b>${esc(p.faculty)}</b>
              ${timeIn}
            </div>
            ${expChip(p)}
          </div>
        </div>`;
    } else {
      body.innerHTML = `<div class="scan-empty">
          <div class="unknown-card"><i class="bi bi-credit-card-2-front"></i><span>Thẻ chưa đăng ký</span>${r.uid ? `<b>${esc(r.uid)}</b>` : ''}</div>
          <div class="text-secondary">Không có thông tin sinh viên cho thẻ này.<br>Hướng dẫn đi <b>Luồng 2 (vé giấy)</b> hoặc kiểm tra thủ công bằng MSSV.</div>
        </div>`;
    }
    btnMismatch.classList.toggle('d-none', !(r.action === 'out' && r.session_id));
    beep(r.level);
    clearTimeout(resetTimer);
    resetTimer = setTimeout(idle, 15000);
  }

  function idle() {
    last = null;
    setState('idle');
    band.innerHTML = `<div class="pulse"><i class="bi bi-broadcast"></i></div>
      <div><div class="title">MỜI QUẸT THẺ</div><div class="reason">Chế độ: <b>${MODE_TEXT[mode()]}</b> · đặt thẻ lên đầu đọc</div></div>`;
    body.innerHTML = `<div class="idle-legend">
        <div class="legend-item"><span class="sw" style="background:#16a34a"></span><div><b>Xanh – Hợp lệ</b><span>Ghi giờ vào/ra, cho xe qua. Khi ra: đối chiếu biển số.</span></div></div>
        <div class="legend-item"><span class="sw" style="background:#e08a00"></span><div><b>Vàng – Lưu ý</b><span>Vé sắp/đã hết hạn, quẹt lặp, không có lượt vào.</span></div></div>
        <div class="legend-item"><span class="sw" style="background:#dc2626"></span><div><b>Đỏ – Từ chối</b><span>Thẻ lạ, thẻ đã khoá, vé hết hạn khi vào.</span></div></div>
      </div>`;
    btnMismatch.classList.add('d-none');
  }

  async function scan(uid) {
    if (!uid || busy) return;
    busy = true;
    try {
      const res = await fetch('/api/gate/scan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, gate: mode() }),
      });
      const r = await res.json();
      r.uid = r.uid || uid.toUpperCase();
      show(r);
      refresh();
    } catch (e) {
      show({ level: 'danger', title: 'MẤT KẾT NỐI MÁY CHỦ', reason: 'Chuyển sang kiểm soát thủ công và ghi sổ.' });
    } finally {
      busy = false;
    }
  }

  reader.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = uidInput.value.trim();
    uidInput.value = '';
    scan(v);
  });
  $('btnDemo').addEventListener('click', () => { const v = $('demoCard').value; if (v) scan(v); uidInput.focus(); });

  btnMismatch.addEventListener('click', async () => {
    if (!last || !last.person) return;
    const note = prompt('Biển số thực tế của xe là gì?', 'Biển số thực tế: ');
    if (note === null) return;
    await fetch('/api/gate/plate-mismatch', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: last.session_id, registration_id: last.person.registration_id, note }),
    });
    show({ level: 'danger', title: 'ĐÃ GHI SỰ CỐ BIỂN SỐ', reason: 'Giữ xe lại, kiểm tra thẻ sinh viên và giấy tờ xe.', person: last.person, uid: last.uid });
    btnMismatch.classList.add('d-none');
  });

  $('btnFull').addEventListener('click', () => {
    document.body.classList.toggle('fullscreen-gate');
    if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
    else document.exitFullscreen();
    uidInput.focus();
  });

  // Danh sách quẹt gần nhất + số liệu hôm nay (cập nhật mỗi 4 giây, gồm cả lượt quẹt từ ESP32)
  const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const FEED_ICON = { ok: 'check-lg', denied: 'x-lg', ignored: 'arrow-repeat' };
  function feedTime(ts) {
    const t = ts.slice(11, 16);
    return ts.slice(0, 10) === todayStr() ? t : `${ts.slice(8, 10)}/${ts.slice(5, 7)} ${t}`;
  }
  async function refresh() {
    try {
      const r = await (await fetch('/api/gate/recent')).json();
      $('kInLot').textContent = r.inLot;
      $('kIn').textContent = r.today.in;
      $('kOut').textContent = r.today.out;
      $('kDenied').textContent = r.today.denied;
      const topId = r.scans.length ? r.scans[0].id : null;
      $('recent').innerHTML = r.scans.map((s, i) => {
        const dir = s.action === 'in' ? '<span class="dir in">VÀO</span>' : s.action === 'out' ? '<span class="dir out">RA</span>' : '';
        const sub = s.result === 'ok'
          ? `${s.plate ? `<span class="plate-xs">${esc(s.plate)}</span>` : ''}${dir}${s.source === 'manual' ? '<span>· thủ công</span>' : ''}`
          : `${s.plate ? `<span class="plate-xs">${esc(s.plate)}</span>` : ''}<span>${esc(s.reason || '')}</span>`;
        return `<div class="feed-item ${i === 0 && lastTopId !== null && topId !== lastTopId ? 'fresh' : ''}">
            <span class="feed-ic ${s.result}"><i class="bi bi-${FEED_ICON[s.result]}"></i></span>
            <div class="flex-grow-1" style="min-width:0">
              <div class="d-flex justify-content-between gap-2">
                <span class="feed-name text-truncate">${esc(s.full_name || (s.uid ? 'Thẻ ' + s.uid : 'Thủ công'))}</span>
                <span class="feed-time">${feedTime(s.created_at)}</span>
              </div>
              <div class="feed-sub">${sub}</div>
            </div>
          </div>`;
      }).join('') || '<div class="p-4 text-center text-secondary small">Chưa có lượt quẹt.</div>';
      lastTopId = topId;
    } catch (e) { /* bỏ qua, thử lại lần sau */ }
  }
  setInterval(refresh, 4000);
  refresh();

  const tick = () => {
    const d = new Date();
    $('clock').textContent = d.toLocaleTimeString('vi-VN', { hour12: false });
    $('today').textContent = d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  setInterval(tick, 500);
  tick();
  idle();
  uidInput.focus();
  syncReader();
})();
