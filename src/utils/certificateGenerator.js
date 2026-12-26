import { ORG_CONFIG } from '../data/initialData';

const WIDTH = 2400;
const HEIGHT = 1700;
const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function centeredText(context, text, y, font, color, maxWidth = WIDTH - 300) {
  context.font = font;
  context.fillStyle = color;
  context.textAlign = 'center';
  context.fillText(text, WIDTH / 2, y, maxWidth);
}

function drawOrnament(context, x, y, directionX, directionY) {
  context.save();
  context.translate(x, y);
  context.scale(directionX, directionY);
  context.strokeStyle = '#C79A43';
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(0, 100);
  context.lineTo(0, 0);
  context.lineTo(100, 0);
  context.moveTo(18, 100);
  context.lineTo(18, 18);
  context.lineTo(100, 18);
  context.stroke();
  context.fillStyle = '#C79A43';
  context.beginPath();
  context.arc(32, 32, 8, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

export function renderCertificateCanvas(certificate) {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas tidak dapat digunakan untuk membuat sertifikat.');

  context.fillStyle = '#F8F7F1';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = '#0F294A';
  context.fillRect(0, 0, WIDTH, 34);
  context.fillRect(0, HEIGHT - 34, WIDTH, 34);
  context.strokeStyle = '#0F294A';
  context.lineWidth = 7;
  context.strokeRect(70, 70, WIDTH - 140, HEIGHT - 140);
  context.strokeStyle = '#C79A43';
  context.lineWidth = 3;
  context.strokeRect(92, 92, WIDTH - 184, HEIGHT - 184);
  drawOrnament(context, 108, 108, 1, 1);
  drawOrnament(context, WIDTH - 108, 108, -1, 1);
  drawOrnament(context, 108, HEIGHT - 108, 1, -1);
  drawOrnament(context, WIDTH - 108, HEIGHT - 108, -1, -1);

  centeredText(context, ORG_CONFIG.namaLengkap.toLocaleUpperCase('id-ID'), 245, '700 38px "Plus Jakarta Sans", Arial, sans-serif', '#0F294A');
  centeredText(context, 'SERTIFIKAT PENGHARGAAN', 435, '800 72px "Plus Jakarta Sans", Arial, sans-serif', '#0F294A');
  centeredText(context, certificate.judulPenghargaan || 'BEST STAFF OF THE MONTH', 520, '700 32px "Plus Jakarta Sans", Arial, sans-serif', '#A87825');
  context.strokeStyle = '#C79A43';
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(780, 565);
  context.lineTo(1620, 565);
  context.stroke();
  centeredText(context, 'Diberikan dengan bangga kepada', 650, '400 30px "Plus Jakarta Sans", Arial, sans-serif', '#475569');
  centeredText(context, certificate.nama, 805, '800 68px "Plus Jakarta Sans", Arial, sans-serif', '#0F294A', WIDTH - 360);
  centeredText(context, `${certificate.jabatan} · ${certificate.bidang}`, 880, '600 30px "Plus Jakarta Sans", Arial, sans-serif', '#475569');
  centeredText(context, 'atas dedikasi, kontribusi, dan keaktifan yang luar biasa', 1000, '400 28px "Plus Jakarta Sans", Arial, sans-serif', '#334155');
  centeredText(context, `sebagai Pengurus ${ORG_CONFIG.singkatan} Periode 2027 pada bulan ${certificate.namaBulan} ${certificate.tahun}`, 1055, '400 28px "Plus Jakarta Sans", Arial, sans-serif', '#334155');

  context.fillStyle = '#EAE5D7';
  context.beginPath();
  context.arc(WIDTH / 2, 1190, 74, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#C79A43';
  context.lineWidth = 4;
  context.stroke();
  centeredText(context, '★', 1218, '700 76px Georgia, serif', '#A87825');
  centeredText(context, `Nomor Sertifikat: ${certificate.nomor}`, 1330, '600 24px "Plus Jakarta Sans", Arial, sans-serif', '#64748B');

  context.strokeStyle = '#94A3B8';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(260, 1510);
  context.lineTo(950, 1510);
  context.moveTo(1450, 1510);
  context.lineTo(2140, 1510);
  context.stroke();
  centeredText(context, certificate.namaSekum, 1445, '700 27px "Plus Jakarta Sans", Arial, sans-serif', '#0F294A', 680);
  context.textAlign = 'center';
  context.font = '400 23px "Plus Jakarta Sans", Arial, sans-serif';
  context.fillStyle = '#64748B';
  context.fillText('Sekretaris Umum', 605, 1555);
  context.textAlign = 'center';
  context.font = '700 27px "Plus Jakarta Sans", Arial, sans-serif';
  context.fillStyle = '#0F294A';
  context.fillText(certificate.namaPersonalia, 1795, 1445, 680);
  context.font = '400 23px "Plus Jakarta Sans", Arial, sans-serif';
  context.fillStyle = '#64748B';
  context.fillText('Kepala Bidang Personalia', 1795, 1555);

  return canvas;
}

export function downloadCertificatePng(canvas, number, category = 'BEST STAFF OF THE MONTH') {
  const awardType = category.includes('KABID') ? 'Best-Kabid' : 'Best-Staff';
  const link = Object.assign(document.createElement('a'), {
    href: canvas.toDataURL('image/png'),
    download: `Sertifikat-${awardType}-${number.replaceAll('/', '-')}.png`,
  });
  link.click();
}

export async function downloadCertificatePdf(canvas, number, category = 'BEST STAFF OF THE MONTH') {
  const awardType = category.includes('KABID') ? 'Best-Kabid' : 'Best-Staff';
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const image = canvas.toDataURL('image/png');
  pdf.addImage(image, 'PNG', 0, 0, 297, 210, undefined, 'FAST');
  pdf.save(`Sertifikat-${awardType}-${number.replaceAll('/', '-')}.pdf`);
}

export function certificateDateParts(period) {
  const [year, month] = period.split('-').map(Number);
  return { tahun: year, namaBulan: MONTH_NAMES[month - 1] || '' };
}
