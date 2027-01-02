// Branded HTML email sender via Resend API (free tier: 3,000 emails/month)
// Configure on Cloudflare with: npx wrangler secret put RESEND_API_KEY
// Optional custom sender: RESEND_FROM = "KR Ecosystem <no-reply@yourdomain.com>"

const PURPOSE_META = {
  register: {
    subject: 'Mã xác nhận đăng ký tài khoản KR Ecosystem',
    heading: 'Xác nhận email đăng ký',
    body: 'Cảm ơn bạn đã đăng ký tài khoản KR Ecosystem. Nhập mã 6 số bên dưới để hoàn tất đăng ký và nhận ngay gói dùng thử 3 ngày (1 máy):'
  },
  change_email: {
    subject: 'Mã xác nhận thay đổi email KR Ecosystem',
    heading: 'Xác nhận địa chỉ email mới',
    body: 'Bạn vừa yêu cầu liên kết địa chỉ email này với tài khoản KR Ecosystem của mình. Nhập mã 6 số bên dưới để xác nhận:'
  },
  reset_password: {
    subject: 'Mã khôi phục mật khẩu KR Ecosystem',
    heading: 'Đặt lại mật khẩu tài khoản',
    body: 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản KR Ecosystem của bạn. Nhập mã 6 số bên dưới để tiếp tục:'
  }
};

export async function sendVerificationEmail(env, { to, code, purpose, krUid }) {
  if (!env.RESEND_API_KEY || !to) {
    return { sent: false, reason: 'missing_resend_api_key' };
  }

  const meta = PURPOSE_META[purpose] || PURPOSE_META.register;
  const from = env.RESEND_FROM || 'KR Ecosystem <onboarding@resend.dev>';
  const uidLine = krUid ? `<p style="margin:0 0 12px;color:#69747e;font-size:13px">Tài khoản: <strong style="color:#14191e">${krUid}</strong></p>` : '';

  const html = `
  <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:480px;margin:0 auto;padding:28px 24px;background:#f3f5f7;color:#14191e">
    <div style="background:#ffffff;border:1px solid #e1e6ea;border-radius:12px;padding:26px">
      <div style="font-size:11px;font-weight:800;letter-spacing:.12em;color:#e5640a;margin-bottom:8px">KHOAREAL · KR ECOSYSTEM</div>
      <h2 style="margin:0 0 12px;font-size:20px;color:#14191e">${meta.heading}</h2>
      ${uidLine}
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#4f5a64">${meta.body}</p>
      <div style="text-align:center;padding:16px;background:#fff3ea;border:1px solid #f3c3a0;border-radius:10px;margin-bottom:18px">
        <span style="font-family:Consolas,monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#1d232a">${code}</span>
      </div>
      <p style="margin:0;font-size:12px;color:#69747e">Mã xác nhận có hiệu lực trong <b>15 phút</b>. Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.</p>
    </div>
  </div>`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `[KR Ecosystem] ${meta.subject}: ${code}`,
        html
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { sent: false, reason: `resend_${res.status}`, detail: errText.slice(0, 200) };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: 'network_error', detail: err?.message || String(err) };
  }
}
