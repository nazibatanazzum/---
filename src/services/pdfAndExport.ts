import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { ManpowerMember, OrgSettings, ProgramSession } from '../types/domain';
import { formatBnDate, toBnNum } from '../utils/bengali';

export async function generateA4PdfBlob(element: HTMLElement): Promise<Blob> {
  const dataUrl = await toPng(element, {
    quality: 0.98,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const imgProps = pdf.getImageProperties(dataUrl);
  const pageWidth = 210;
  const pageHeight = 297;
  const imgWidth = pageWidth;
  const imgHeight = (imgProps.height * imgWidth) / imgProps.width;

  let heightLeft = imgHeight;
  let position = 0;

  pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
  heightLeft -= pageHeight;

  while (heightLeft > 2) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
    heightLeft -= pageHeight;
  }

  return pdf.output('blob');
}

export async function downloadA4PdfFromElement(element: HTMLElement, fileName: string): Promise<Blob> {
  const blob = await generateA4PdfBlob(element);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return blob;
}

export function exportMembersToCsv(members: ManpowerMember[], fileName: string) {
  const headers = [
    'ক্রমিক',
    'নাম',
    'পিতা/স্বামীর নাম',
    'মোবাইল',
    'ইমেইল',
    'সাংগঠনিক সেকশন',
    'ইউনিয়ন শাখা',
    'ওয়ার্ড',
    'জনশক্তির মান',
    'দায়িত্ব/পদবি',
    'বিভাগ',
    'পেশা',
    'শিক্ষাগত যোগ্যতা',
    'ঠিকানা',
    'যোগদানের তারিখ',
  ];

  const escape = (val: string | number) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = members.map((m, idx) => [
    idx + 1,
    m.name,
    m.guardianName,
    m.phone,
    m.email,
    m.section,
    m.union,
    m.ward,
    m.rank,
    m.designation,
    m.department,
    m.occupation,
    m.education,
    m.address,
    m.joinDate,
  ]);

  const csvContent = '\uFEFF' + [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportProgramAttendanceCsv(program: ProgramSession) {
  const headers = ['ক্রমিক', 'সদস্যের নাম', 'জনশক্তির মান', 'ইউনিয়ন', 'ওয়ার্ড', 'মোবাইল', 'উপস্থিতি'];
  const statusMap = { present: 'উপস্থিত', absent: 'অনুপস্থিত', excused: 'ছুটি/ওজর' };
  const escape = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const rows = program.records.map((r, i) => [
    i + 1,
    r.memberName,
    r.rank,
    r.union,
    r.ward,
    r.phone,
    statusMap[r.status],
  ]);

  const csv = '\uFEFF' + [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `হাজিরা_${program.title}_${program.date}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildPrintableBranchA4Html(
  branchTitle: string,
  members: ManpowerMember[],
  settings: OrgSettings
): string {
  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const logoHtml = settings.logoDataUrl
    ? `<img src="${settings.logoDataUrl}" alt="Logo" style="width:58px;height:58px;object-fit:contain;border-radius:8px;" />`
    : `<div style="width:54px;height:54px;border-radius:10px;background:#065f46;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:20px;">জ</div>`;

  const rowsHtml = members
    .map(
      (m, idx) => `
      <tr>
        <td style="text-align:center;">${toBnNum(idx + 1)}</td>
        <td><strong>${esc(m.name)}</strong><br/><span style="font-size:10px;color:#475569;">${esc(m.guardianName)}</span></td>
        <td>${esc(m.rank)}</td>
        <td>${esc(m.section)}${m.designation ? ' · ' + esc(m.designation) : ''}</td>
        <td>${esc(m.union)}${m.ward ? ' (' + esc(m.ward) + ')' : ''}</td>
        <td style="font-family:monospace;">${esc(m.phone)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>${esc(branchTitle)} — A4 জনশক্তি তালিকা</title>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@600;700&family=Noto+Sans+Bengali:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: 'Noto Sans Bengali', sans-serif; color: #0f172a; margin: 0; padding: 14mm; background: #fff; }
    h1, h2 { font-family: 'Hind Siliguri', sans-serif; margin: 0; }
    .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #065f46; padding-bottom: 10px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #ecfdf5; color: #064e3b; font-weight: 700; }
    .signatures { display: flex; justify-content: space-between; margin-top: 38px; padding-top: 12px; }
    .sig-box { width: 42%; text-align: center; }
    .sig-line { border-top: 1px solid #334155; margin-top: 6px; padding-top: 4px; font-size: 12px; }
  </style>
</head>
<body>
  <div class="header">
    <div style="display:flex;align-items:center;gap:12px;">
      ${logoHtml}
      <div>
        <h1 style="font-size:20px;color:#065f46;">${esc(settings.orgName)}</h1>
        <p style="margin:2px 0 0;font-size:13px;color:#334155;">${esc(settings.locationName)}</p>
      </div>
    </div>
    <div style="text-align:right;font-size:12px;">
      <div style="font-weight:700;font-size:14px;color:#0f172a;">${esc(branchTitle)}</div>
      <div>মোট জনশক্তি: ${toBnNum(members.length)} জন</div>
      <div>তারিখ: ${formatBnDate(new Date().toISOString())}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:40px;text-align:center;">ক্রম</th>
        <th>নাম ও অভিভাবক</th>
        <th>জনশক্তির মান</th>
        <th>সেকশন ও দায়িত্ব</th>
        <th>শাখা ও ওয়ার্ড</th>
        <th>মোবাইল</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="6" style="text-align:center;padding:18px;">কোনো তথ্য পাওয়া যায়নি</td></tr>'}
    </tbody>
  </table>
  <div class="signatures">
    <div class="sig-box">
      ${settings.secretarySignatureDataUrl ? `<img src="${settings.secretarySignatureDataUrl}" style="height:44px;object-fit:contain;" />` : '<div style="height:44px;"></div>'}
      <div class="sig-line"><strong>${esc(settings.secretaryName)}</strong><br/>${esc(settings.secretaryTitle)}</div>
    </div>
    <div class="sig-box">
      ${settings.amirSignatureDataUrl ? `<img src="${settings.amirSignatureDataUrl}" style="height:44px;object-fit:contain;" />` : '<div style="height:44px;"></div>'}
      <div class="sig-line"><strong>${esc(settings.amirName)}</strong><br/>${esc(settings.amirTitle)}</div>
    </div>
  </div>
</body>
</html>`;
}

// Browser-side AES-256-GCM Encryption for Password-Protected Vault Backups
export async function encryptVaultWithPassphrase(data: unknown, passphrase: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(JSON.stringify(data))
  );

  const toHex = (buf: ArrayBuffer | Uint8Array) =>
    Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

  return JSON.stringify(
    {
      format: 'kaligonj-encrypted-vault-v1',
      algorithm: 'AES-256-GCM-PBKDF2',
      salt: toHex(salt),
      iv: toHex(iv),
      ciphertext: toHex(encrypted),
      exportedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

export async function decryptVaultWithPassphrase(rawJson: string, passphrase: string): Promise<unknown> {
  const parsed = JSON.parse(rawJson);
  if (parsed?.format !== 'kaligonj-encrypted-vault-v1') {
    throw new Error('এটি এনক্রিপ্টেড ভল্ট ফাইল নয়।');
  }
  const fromHex = (hex: string) =>
    new Uint8Array(hex.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16)));
  const salt = fromHex(parsed.salt);
  const iv = fromHex(parsed.iv);
  const ciphertext = fromHex(parsed.ciphertext);

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(decrypted));
}

export async function shareDocumentOrText(title: string, text: string, pdfBlob?: Blob, fileName?: string): Promise<'shared' | 'copied'> {
  if (navigator.share) {
    try {
      if (pdfBlob && fileName) {
        const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title, text, files: [file] });
          return 'shared';
        }
      }
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // fallback to clipboard
    }
  }
  await navigator.clipboard.writeText(`${title}\n\n${text}`);
  return 'copied';
}
