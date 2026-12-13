// Kiểm tra đăng nhập và phân quyền
function requireStudent(req, res, next) {
  if (req.session.user && req.session.user.role === 'student') return next();
  req.flash('warning', 'Vui lòng đăng nhập bằng MSSV để tiếp tục.');
  res.redirect('/dang-nhap');
}

function requireStaff(...roles) {
  return (req, res, next) => {
    const u = req.session.user;
    if (u && roles.includes(u.role)) return next();
    if (req.path.startsWith('/api/') || req.originalUrl.startsWith('/api/')) {
      return res.status(401).json({ level: 'danger', title: 'Chưa đăng nhập', reason: 'Phiên đăng nhập đã hết hạn.' });
    }
    if (u && u.role === 'guard') {
      req.flash('warning', 'Tài khoản bảo vệ chỉ dùng được các trang Cổng kiểm soát.');
      return res.redirect('/bao-ve');
    }
    req.flash('warning', 'Vui lòng đăng nhập tài khoản nhân viên.');
    res.redirect('/quan-tri/dang-nhap');
  };
}

module.exports = { requireStudent, requireStaff };
