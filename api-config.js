// Cấu hình API Cloudflare Workers (cùng domain nên mặc định '')
window.KR_API_BASE = (function () {
  try {
    const override = localStorage.getItem('kr_api_base_override');
    if (override) return override.replace(/\/+$/, '');
  } catch (_) {}
  if ((location.hostname === 'localhost' || location.hostname === '127.0.0.1') && location.port === '5500') {
    return 'http://127.0.0.1:8787';
  }
  return '';
})();

// Thông tin liên hệ Admin khi bấm "Mua ngay" (để trống sẵn để bạn điền sau)
window.KR_CONTACT_CONFIG = {
  adminName: 'Admin KR Ecosystem',
  zalo: '',       // VD: '09xx xxx xxx'
  zaloUrl: '',    // VD: 'https://zalo.me/09xxxxxxxx'
  phone: '',      // VD: '09xx xxx xxx'
  note: 'Gửi kèm mã định danh KR-XXXXXX của bạn qua Zalo hoặc gọi trực tiếp để được cấp key kích hoạt nhanh.'
};
