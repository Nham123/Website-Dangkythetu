// Trang đăng ký: xem trước thẻ, kiểm tra nhanh từng ô, tiến độ hoàn thành
(function () {
  const $ = (id) => document.getElementById(id);
  const f = {
    name: $('fFull'), mssv: $('fMssv'), cls: $('fClass'), fac: $('fFac'), phone: $('fPhone'), email: $('fEmail'),
    plate: $('fPlate'), desc: $('fDesc'), pw: $('fPw'), pw2: $('fPw2'), agree: $('agree'),
  };
  const types = document.querySelectorAll('input[name="vehicle_type"]');
  const vtype = () => (document.querySelector('input[name="vehicle_type"]:checked') || {}).value || 'Xe máy';
  const noPlate = () => vtype() === 'Xe đạp';

  const plateKey = (s) => s.toUpperCase().replace(/Đ/g, 'D').replace(/[^0-9A-Z]/g, '');
  const plateOk = (s) => /^\d{2}[A-Z]{1,2}\d{0,2}\d{4,5}$/.test(plateKey(s));
  // Tách biển số thành 2 dòng như biển xe máy: 43B1 | 123.45
  const plateLines = (s) => {
    const m = plateKey(s).match(/^(\d{2})([A-Z]{1,2}\d{0,2}?)(\d{4,5})$/);
    if (!m) return null;
    const num = m[3].length === 5 ? m[3].slice(0, 3) + '.' + m[3].slice(3) : m[3];
    return [m[1] + '-' + m[2], num];
  };

  const rules = {
    name: () => f.name.value.trim().split(/\s+/).length >= 2,
    mssv: () => /^\d{10}$/.test(f.mssv.value.trim()),
    cls: () => f.cls.value.trim().length >= 2,
    fac: () => !!f.fac.value,
    phone: () => /^0\d{9}$/.test(f.phone.value.trim()),
    email: () => !f.email.value.trim() || /^\S+@\S+\.\S+$/.test(f.email.value.trim()),
    plate: () => noPlate() || plateOk(f.plate.value),
    desc: () => !noPlate() || f.desc.value.trim().length > 1,
    pw: () => f.pw.value.length >= 6,
    pw2: () => f.pw2.value.length >= 6 && f.pw2.value === f.pw.value,
  };
  const sections = { 1: ['name', 'mssv', 'cls', 'fac', 'phone', 'email'], 2: ['plate', 'desc'], 3: ['pw', 'pw2'] };

  // Phần xem trước có 2 mẫu thẻ (thẻ SV / thẻ từ): cập nhật mọi phần tử cùng data-live
  const live = (k) => document.querySelectorAll(`[data-live="${k}"]`);
  const text = (k, v, ph) => live(k).forEach((el) => { el.textContent = v || ph; el.classList.toggle('empty', !v); });

  // Loại thẻ: thẻ sinh viên thì không cọc
  const feeTotal = $('feeTotal');
  const money = (n) => n.toLocaleString('vi-VN') + ' đ';
  function syncKind() {
    const k = document.querySelector('input[name="card_kind"]:checked');
    const stu = !k || k.value === 'student';
    const dep = Number(stu ? feeTotal.dataset.stuDeposit : feeTotal.dataset.deposit) || 0;
    const total = Number(feeTotal.dataset.monthly) + dep;
    $('feeDeposit').style.display = stu ? 'none' : '';
    $('feeStu').style.display = stu ? '' : 'none';
    feeTotal.textContent = money(total);
    $('agreeTotal').textContent = money(total);
    $('agreeWhat').textContent = dep ? '(cọc + phí tháng đầu)' : '(phí tháng đầu)';
    // Xem trước: thẻ sinh viên hoặc thẻ từ nhà xe
    document.querySelectorAll('.reg-side .pv').forEach((el) => { el.hidden = !el.classList.contains(stu ? 'pv-student' : 'pv-rfid'); });
  }
  document.querySelectorAll('input[name="card_kind"]').forEach((r) => r.addEventListener('change', syncKind));
  syncKind();

  function render() {
    // Xem trước thẻ
    text('pName', f.name.value.trim().toUpperCase(), 'HỌ VÀ TÊN');
    text('pMssv', f.mssv.value.trim(), '——————————');
    text('pClass', f.cls.value.trim().toUpperCase(), '——');
    live('pFac').forEach((el) => {
      const fac = el.closest('.scard') ? f.fac.value.replace(/^Khoa /, '') : f.fac.value;
      el.textContent = fac || (el.closest('.scard') ? '——' : 'Khoa ——'); el.classList.toggle('empty', !fac);
    });
    live('pType').forEach((el) => { el.textContent = vtype(); });
    live('pDesc').forEach((el) => { el.textContent = f.desc.value.trim() || '\u00a0'; });
    const l = noPlate() ? null : plateLines(f.plate.value);
    live('pPlate').forEach((pp) => {
      pp.classList.remove('none', 'empty');
      if (noPlate()) { pp.classList.add('none'); pp.textContent = 'Không biển số'; }
      else if (l) pp.textContent = `${l[0]} ${l[1]}`;
      else { pp.classList.add('empty'); pp.textContent = '__-__ ___.__'; }
    });

    // Xe đạp: ẩn biển số, bắt buộc mô tả
    $('plateGroup').style.display = noPlate() ? 'none' : '';
    $('descOpt').textContent = noPlate() ? 'bắt buộc với xe đạp' : 'không bắt buộc';
    $('descOpt').style.color = noPlate() ? '#dc2626' : '';

    // Dấu ✓ từng phần + tiến độ
    let ok = 0, total = 0;
    Object.entries(sections).forEach(([n, keys]) => {
      const done = keys.every((k) => rules[k]());
      document.querySelector(`.reg-sec[data-sec="${n}"]`).classList.toggle('done', done);
    });
    // Chỉ tính các ô bắt buộc (xe đạp: mô tả thay cho biển số)
    ['name', 'mssv', 'cls', 'fac', 'phone', noPlate() ? 'desc' : 'plate', 'pw', 'pw2'].forEach((k) => { total++; if (rules[k]()) ok++; });
    total++; if (f.agree.checked) ok++;
    const pct = Math.round((ok / total) * 100);
    $('pctTxt').textContent = pct + '%';
    $('pctBar').style.width = pct + '%';

    // Độ mạnh mật khẩu + khớp mật khẩu
    const p = f.pw.value; let s = 0;
    if (p.length >= 6) s++; if (p.length >= 10) s++; if (/\d/.test(p) && /[a-zA-Z]/.test(p)) s++; if (/[^a-zA-Z0-9]/.test(p)) s++;
    const bar = $('pwBar');
    bar.style.width = p ? Math.max(15, s * 25) + '%' : '0';
    bar.style.background = ['#dc2626', '#dc2626', '#f0a20e', '#16a34a', '#16a34a'][s];
    const m = $('pwMatch');
    if (!f.pw2.value) { m.textContent = ''; m.className = 'hint'; }
    else if (f.pw2.value === p) { m.innerHTML = '<i class="bi bi-check-circle-fill"></i> Mật khẩu khớp'; m.className = 'hint ok'; }
    else { m.innerHTML = '<i class="bi bi-x-circle-fill"></i> Chưa khớp'; m.className = 'hint bad'; }

    const mh = $('mssvHint'), mv = f.mssv.value.trim();
    if (!mv) { mh.textContent = 'Mã 10 chữ số in trên thẻ sinh viên'; mh.className = 'hint'; }
    else if (rules.mssv()) { mh.innerHTML = '<i class="bi bi-check-circle-fill"></i> Hợp lệ'; mh.className = 'hint ok'; }
    else { mh.textContent = `Đã nhập ${mv.replace(/\D/g, '').length}/10 chữ số`; mh.className = 'hint bad'; }
  }

  // Đánh dấu xanh ô đã nhập đúng sau khi rời ô
  const map = { fFull: 'name', fMssv: 'mssv', fClass: 'cls', fFac: 'fac', fPhone: 'phone', fEmail: 'email', fPlate: 'plate', fDesc: 'desc', fPw: 'pw', fPw2: 'pw2' };
  Object.entries(map).forEach(([id, k]) => {
    const el = $(id);
    el.addEventListener('input', () => { if (rules[k]()) el.classList.remove('is-invalid'); render(); });
    el.addEventListener('change', render);
    el.addEventListener('blur', () => { if (el.value.trim()) el.classList.toggle('is-valid', rules[k]()); });
  });
  f.mssv.addEventListener('input', () => { f.mssv.value = f.mssv.value.replace(/\D/g, '').slice(0, 10); });
  f.phone.addEventListener('input', () => { f.phone.value = f.phone.value.replace(/\D/g, '').slice(0, 10); });
  types.forEach((t) => t.addEventListener('change', render));
  f.agree.addEventListener('change', () => { f.agree.closest('.agree').classList.remove('bad'); render(); });

  document.querySelectorAll('.pw-eye').forEach((b) => b.addEventListener('click', () => {
    const i = $(b.dataset.for); const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    b.innerHTML = `<i class="bi bi-eye${show ? '-slash' : ''}"></i>`;
  }));

  // Nhận OTP qua email nhà trường thì ô email trở thành bắt buộc
  const syncOtp = () => {
    const byEmail = $('ocEmail') && $('ocEmail').checked;
    $('fEmail').required = byEmail;
    $('emailOpt').textContent = byEmail ? 'bắt buộc, email nhà trường' : 'không bắt buộc';
    $('emailOpt').classList.toggle('need', byEmail);
  };
  document.querySelectorAll('input[name="otp_channel"]').forEach((r) => r.addEventListener('change', () => { syncOtp(); render(); }));
  syncOtp();

  // Chống bấm gửi 2 lần
  $('regForm').addEventListener('submit', (e) => {
    const btn = e.target.querySelector('.reg-submit');
    btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Đang gửi mã…';
  });

  // Cuộn tới ô lỗi đầu tiên khi máy chủ trả lỗi
  const firstBad = document.querySelector('.is-invalid, .agree.bad');
  if (firstBad) setTimeout(() => firstBad.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);

  render();
})();
