function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderEmailShell(params: {
  eyebrow: string;
  heading: string;
  greetingName: string;
  intro: string;
  code: string;
  expiresMinutes: number;
  securityNote: string;
}): string {
  const safeName = escapeHtml(params.greetingName || "Trader");
  const safeEyebrow = escapeHtml(params.eyebrow);
  const safeHeading = escapeHtml(params.heading);
  const safeIntro = escapeHtml(params.intro);
  const safeCode = escapeHtml(params.code);
  const safeNote = escapeHtml(params.securityNote);

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading} — Road To Journal</title>
</head>
<body style="margin:0;padding:0;background-color:#070A12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif;color:#F1F5F9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#070A12;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#111622;border:1px solid #222938;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:26px 28px 18px;border-bottom:1px solid #1E2534;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display:inline-block;padding:5px 10px;border-radius:8px;background-color:#192131;border:1px solid #2A3447;font-size:11px;font-weight:700;letter-spacing:0.12em;color:#F8FAFC;">RTJ</span>
                    <span style="margin-left:10px;font-size:13px;font-weight:700;letter-spacing:0.08em;color:#E2E8F0;">ROAD TO JOURNAL</span>
                  </td>
                  <td align="right" style="font-size:11px;font-weight:600;letter-spacing:0.08em;color:#64748B;">
                    ${safeEyebrow}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 24px;">
              <h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;font-weight:700;color:#F8FAFC;">
                ${safeHeading}
              </h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#CBD5E1;">
                Halo ${safeName},<br />
                ${safeIntro}
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0;">
                <tr>
                  <td align="center" style="padding:20px 16px;background-color:#0B0F1A;border:1px solid #2A3548;border-radius:14px;">
                    <div style="font-size:11px;font-weight:600;letter-spacing:0.12em;color:#94A3B8;margin-bottom:8px;text-transform:uppercase;">
                      Kode Verifikasi 6 Digit
                    </div>
                    <div style="font-family:'JetBrains Mono','SFMono-Regular',Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:#30D158;padding-left:10px;">
                      ${safeCode}
                    </div>
                    <div style="font-size:12px;color:#94A3B8;margin-top:10px;">
                      Berlaku selama <strong style="color:#F1F5F9;">${params.expiresMinutes} menit</strong> &middot; Jangan bagikan ke siapa pun
                    </div>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:12.5px;line-height:1.6;color:#94A3B8;">
                ${safeNote}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#0B0F1A;border-top:1px solid #1E2534;">
              <p style="margin:0;font-size:11.5px;line-height:1.5;color:#64748B;">
                Email ini dikirim otomatis oleh sistem keamanan <strong style="color:#94A3B8;">Road To Journal</strong>.<br />
                Butuh bantuan? Hubungi support.roadtojournal@gmail.com atau gunakan Live Support Chat di dalam aplikasi.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderVerificationEmailHtml(params: {
  name: string;
  code: string;
  expiresMinutes: number;
}): string {
  return renderEmailShell({
    eyebrow: "VERIFIKASI EMAIL",
    heading: "Konfirmasi Alamat Email Anda",
    greetingName: params.name,
    intro:
      "Terima kasih telah mendaftar di Road To Journal. Masukkan kode 6 digit di bawah ini untuk mengaktifkan akun trading journal cloud Anda.",
    code: params.code,
    expiresMinutes: params.expiresMinutes,
    securityNote:
      "Jika Anda tidak pernah membuat akun di Road To Journal, abaikan email ini dengan aman.",
  });
}

export function renderPasswordResetEmailHtml(params: {
  name: string;
  code: string;
  expiresMinutes: number;
}): string {
  return renderEmailShell({
    eyebrow: "RESET PASSWORD",
    heading: "Kode Pemulihan Password",
    greetingName: params.name,
    intro:
      "Kami menerima permintaan untuk mengatur ulang password akun Road To Journal Anda. Masukkan kode 6 digit di bawah ini pada halaman Lupa Password untuk membuat password baru.",
    code: params.code,
    expiresMinutes: params.expiresMinutes,
    securityNote:
      "Jika Anda tidak meminta reset password, abaikan email ini. Akun Anda tetap aman selama kode di atas tidak digunakan.",
  });
}

function formatIdr(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}

function formatWibDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function formatPlanCycleLabel(planId: "plus" | "pro", bill: "month" | "year" | "life"): string {
  const p = planId === "pro" ? "Pro" : "Plus";
  const b = bill === "life" ? "Lifetime (Seumur Hidup)" : bill === "year" ? "Tahunan" : "Bulanan";
  return `RTJ ${p} — ${b}`;
}

export function renderPaymentReceiptEmail(params: {
  name: string;
  invoiceNumber: string;
  planId: "plus" | "pro";
  bill: "month" | "year" | "life";
  originalAmount: number;
  discountAmount: number;
  promoCode?: string;
  amount: number;
  method: string;
  paidAt: number;
  periodEnd?: number;
  appUrl?: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.name || "Trader");
  const safeInvoice = escapeHtml(params.invoiceNumber);
  const planLabel = formatPlanCycleLabel(params.planId, params.bill);
  const safePlan = escapeHtml(planLabel);
  const safeMethod = escapeHtml((params.method || "MIDTRANS").toUpperCase());
  const paidDateStr = formatWibDate(params.paidAt);
  const validUntilStr =
    params.bill === "life" || !params.periodEnd
      ? "Seumur Hidup (Lifetime)"
      : `Aktif hingga ${formatWibDate(params.periodEnd)}`;
  const safeAppUrl = escapeHtml((params.appUrl || "").trim());

  const discountRowHtml =
    params.discountAmount > 0
      ? `<tr>
          <td style="padding:7px 0;font-size:13px;color:#94A3B8;">Diskon${params.promoCode ? ` (${escapeHtml(params.promoCode)})` : ""}</td>
          <td align="right" style="padding:7px 0;font-size:13px;font-weight:600;color:#30D158;">-${formatIdr(params.discountAmount)}</td>
        </tr>`
      : "";

  const ctaHtml = safeAppUrl
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0 8px;">
        <tr>
          <td align="center">
            <a href="${safeAppUrl}/app/settings" style="display:inline-block;padding:11px 22px;border-radius:10px;background-color:#F8FAFC;color:#070A12;font-size:13px;font-weight:700;text-decoration:none;">
              Buka Riwayat &amp; Cetak Kwitansi
            </a>
          </td>
        </tr>
      </table>`
    : "";

  const subject = `Kwitansi Pembayaran Lunas ${params.invoiceNumber} — Road To Journal`;

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#070A12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif;color:#F1F5F9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#070A12;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#111622;border:1px solid #222938;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px 18px;border-bottom:1px solid #1E2534;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display:inline-block;padding:5px 10px;border-radius:8px;background-color:#192131;border:1px solid #2A3447;font-size:11px;font-weight:700;letter-spacing:0.12em;color:#F8FAFC;">RTJ</span>
                    <span style="margin-left:10px;font-size:13px;font-weight:700;letter-spacing:0.08em;color:#E2E8F0;">ROAD TO JOURNAL</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#102A1E;border:1px solid #1E563B;font-size:11px;font-weight:700;letter-spacing:0.08em;color:#30D158;">LUNAS</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 22px;">
              <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;font-weight:700;color:#F8FAFC;">
                Terima Kasih, Pembayaran Anda Diterima
              </h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#CBD5E1;">
                Halo ${safeName},<br />
                Paket <strong style="color:#F8FAFC;">${safePlan}</strong> Anda kini aktif di akun Road To Journal. Berikut ringkasan kwitansi resmi transaksi Anda:
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0B0F1A;border:1px solid #242E42;border-radius:14px;padding:16px 18px;">
                <tr>
                  <td style="padding:7px 0;font-size:13px;color:#94A3B8;">Nomor Invoice</td>
                  <td align="right" style="padding:7px 0;font-size:13px;font-weight:700;font-family:'JetBrains Mono',Consolas,monospace;color:#F8FAFC;">${safeInvoice}</td>
                </tr>
                <tr>
                  <td style="padding:7px 0;font-size:13px;color:#94A3B8;">Tanggal Pembayaran</td>
                  <td align="right" style="padding:7px 0;font-size:13px;color:#E2E8F0;">${escapeHtml(paidDateStr)}</td>
                </tr>
                <tr>
                  <td style="padding:7px 0;font-size:13px;color:#94A3B8;">Paket &amp; Siklus</td>
                  <td align="right" style="padding:7px 0;font-size:13px;color:#E2E8F0;">${safePlan}</td>
                </tr>
                <tr>
                  <td style="padding:7px 0;font-size:13px;color:#94A3B8;">Masa Aktif</td>
                  <td align="right" style="padding:7px 0;font-size:13px;color:#E2E8F0;">${escapeHtml(validUntilStr)}</td>
                </tr>
                <tr>
                  <td style="padding:7px 0;font-size:13px;color:#94A3B8;">Metode</td>
                  <td align="right" style="padding:7px 0;font-size:13px;color:#E2E8F0;">${safeMethod}</td>
                </tr>
                <tr>
                  <td style="padding:7px 0;font-size:13px;color:#94A3B8;">Harga Normal</td>
                  <td align="right" style="padding:7px 0;font-size:13px;color:#E2E8F0;">${formatIdr(params.originalAmount)}</td>
                </tr>
                ${discountRowHtml}
                <tr>
                  <td colspan="2" style="padding:8px 0 0;border-top:1px solid #1E2738;"></td>
                </tr>
                <tr>
                  <td style="padding:8px 0 2px;font-size:14px;font-weight:700;color:#F8FAFC;">Total Dibayar</td>
                  <td align="right" style="padding:8px 0 2px;font-size:17px;font-weight:700;color:#30D158;">${formatIdr(params.amount)}</td>
                </tr>
              </table>

              ${ctaHtml}

              <p style="margin:18px 0 0;font-size:12.5px;line-height:1.6;color:#94A3B8;">
                Transaksi ini bersifat <strong style="color:#CBD5E1;">prabayar tanpa perpanjangan otomatis (non-auto-debit)</strong>. Anda juga dapat mencetak ulang kwitansi ini kapan saja melalui menu Pengaturan &rarr; Billing di dalam aplikasi.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#0B0F1A;border-top:1px solid #1E2534;">
              <p style="margin:0;font-size:11.5px;line-height:1.5;color:#64748B;">
                Kwitansi otomatis dari <strong style="color:#94A3B8;">Road To Journal</strong>.<br />
                Butuh bantuan? Hubungi support.roadtojournal@gmail.com atau gunakan Live Support Chat di dalam aplikasi.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `KWITANSI PEMBAYARAN LUNAS — ROAD TO JOURNAL`,
    `Halo ${params.name || "Trader"},`,
    ``,
    `No. Invoice : ${params.invoiceNumber}`,
    `Tanggal     : ${paidDateStr}`,
    `Paket       : ${planLabel}`,
    `Masa Aktif  : ${validUntilStr}`,
    `Metode      : ${(params.method || "MIDTRANS").toUpperCase()}`,
    `Harga Asli  : ${formatIdr(params.originalAmount)}`,
    ...(params.discountAmount > 0
      ? [`Diskon      : -${formatIdr(params.discountAmount)}${params.promoCode ? ` (${params.promoCode})` : ""}`]
      : []),
    `Total Bayar : ${formatIdr(params.amount)}`,
    ``,
    `Transaksi bersifat prabayar tanpa auto-debit. Cetak ulang kwitansi kapan saja di Settings -> Billing.`,
  ].join("\n");

  return { subject, html, text };
}

export function renderExpiryReminderEmail(params: {
  name: string;
  planId: "plus" | "pro";
  bill: "month" | "year";
  periodEnd: number;
  daysLeft: number;
  appUrl?: string;
  isTrial?: boolean;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.name || "Trader");
  const planLabel = params.isTrial
    ? "Pro Trial 14 Hari"
    : formatPlanCycleLabel(params.planId, params.bill);
  const safePlan = escapeHtml(planLabel);
  const expiryStr = formatWibDate(params.periodEnd);
  const safeAppUrl = escapeHtml((params.appUrl || "").trim());
  const daysText = params.daysLeft <= 1 ? "kurang dari 24 jam" : `${params.daysLeft} hari lagi`;
  const ctaLabel = params.isTrial ? "Upgrade Paket Sekarang" : "Perpanjang Paket Sekarang";

  const ctaHtml = safeAppUrl
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0 8px;">
        <tr>
          <td align="center">
            <a href="${safeAppUrl}/app/settings" style="display:inline-block;padding:11px 24px;border-radius:10px;background-color:#F8FAFC;color:#070A12;font-size:13px;font-weight:700;text-decoration:none;">
              ${ctaLabel}
            </a>
          </td>
        </tr>
      </table>`
    : "";

  const subject = params.isTrial
    ? `Pengingat: Masa Pro Trial Anda Berakhir ${daysText} — Road To Journal`
    : `Pengingat: Paket ${params.planId === "pro" ? "Pro" : "Plus"} Anda Berakhir ${daysText} — Road To Journal`;

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#070A12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif;color:#F1F5F9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#070A12;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#111622;border:1px solid #222938;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px 18px;border-bottom:1px solid #1E2534;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display:inline-block;padding:5px 10px;border-radius:8px;background-color:#192131;border:1px solid #2A3447;font-size:11px;font-weight:700;letter-spacing:0.12em;color:#F8FAFC;">RTJ</span>
                    <span style="margin-left:10px;font-size:13px;font-weight:700;letter-spacing:0.08em;color:#E2E8F0;">ROAD TO JOURNAL</span>
                  </td>
                  <td align="right" style="font-size:11px;font-weight:600;letter-spacing:0.08em;color:#F59E0B;">
                    PENGINGAT MASA AKTIF
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 22px;">
              <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;font-weight:700;color:#F8FAFC;">
                Masa Aktif ${safePlan} Berakhir ${escapeHtml(daysText)}
              </h1>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#CBD5E1;">
                Halo ${safeName},<br />
                Paket <strong style="color:#F8FAFC;">${safePlan}</strong> Anda akan berakhir pada <strong style="color:#F8FAFC;">${escapeHtml(expiryStr)}</strong>.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0B0F1A;border:1px solid #242E42;border-radius:14px;padding:16px 18px;">
                <tr>
                  <td style="font-size:13px;line-height:1.65;color:#CBD5E1;">
                    &bull; <strong style="color:#F8FAFC;">Tanpa auto-debit:</strong> Kami tidak memotong saldo Anda secara otomatis.<br />
                    &bull; <strong style="color:#F8FAFC;">Sisa hari tidak hangus:</strong> Jika Anda memperpanjang sekarang, sisa hari otomatis ditambahkan ke periode berikutnya.<br />
                    &bull; <strong style="color:#F8FAFC;">Data tetap aman:</strong> Jika tidak diperpanjang, akun akan kembali ke paket Free dan seluruh log trade Anda tetap tersimpan utuh.
                  </td>
                </tr>
              </table>

              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#0B0F1A;border-top:1px solid #1E2534;">
              <p style="margin:0;font-size:11.5px;line-height:1.5;color:#64748B;">
                Pengingat otomatis dari <strong style="color:#94A3B8;">Road To Journal</strong>.<br />
                Butuh bantuan? Hubungi support.roadtojournal@gmail.com atau gunakan Live Support Chat di dalam aplikasi.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `PENGINGAT MASA AKTIF — ROAD TO JOURNAL`,
    `Halo ${params.name || "Trader"},`,
    ``,
    `Paket ${planLabel} Anda akan berakhir pada ${expiryStr} (${daysText}).`,
    `- Tidak ada perpanjangan otomatis (non-auto-debit).`,
    `- Perpanjang sekarang dan sisa hari akan otomatis ditambahkan (tidak hangus).`,
    `- Seluruh data jurnal Anda tetap aman dan tidak akan dihapus.`,
    ...(params.appUrl ? [``, `Perpanjang di: ${params.appUrl}/app/settings`] : []),
  ].join("\n");

  return { subject, html, text };
}
