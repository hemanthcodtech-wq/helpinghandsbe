const PDFDocument = require('pdfkit');
const https = require('https');
const fs = require('fs');
const path = require('path');

const DEFAULT_LOGO_URL =
  'https://res.cloudinary.com/dwmjz9csc/image/upload/v1786889497/9ec8064b-61d9-4e70-897d-4790e9ea2cdf-removebg-preview_ogtw6d.png';

function fetchImageBuffer(url, timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!url || !url.startsWith('http')) return resolve(null);
    const req = https.get(url, { timeout: timeoutMs }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return resolve(null);
      }
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

function numberToIndianWords(num) {
  const n = Math.floor(Number(num) || 0);
  if (n === 0) return 'Zero';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (v) => {
    if (v < 20) return ones[v];
    return tens[Math.floor(v / 10)] + (v % 10 ? ' ' + ones[v % 10] : '');
  };

  const threeDigits = (v) => {
    if (v === 0) return '';
    if (v < 100) return twoDigits(v);
    return ones[Math.floor(v / 100)] + ' Hundred' + (v % 100 ? ' ' + twoDigits(v % 100) : '');
  };

  const parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  return parts.join(' ').trim();
}

function drawStamp(doc, cx, cy) {
  doc.save();
  doc.lineWidth(1.5).strokeColor('#1F4E8C').circle(cx, cy, 26).stroke();
  doc.lineWidth(0.7).strokeColor('#1F4E8C').circle(cx, cy, 22).stroke();
  doc.fillColor('#1F4E8C').font('Helvetica-Bold').fontSize(5.2);
  doc.text('HELPING HANDS FOUNDATION', cx - 20, cy - 15, { width: 40, align: 'center' });
  doc.fontSize(8).text('ADONI', cx - 20, cy - 4, { width: 40, align: 'center' });
  doc.fontSize(4.5).text('518301-KURNOOL DIST-A.P.', cx - 20, cy + 8, { width: 40, align: 'center' });
  doc.restore();
}

function generate80GPdf(donationData) {
  return new Promise(async (resolve, reject) => {
    try {
      const logoBuffer = await fetchImageBuffer(donationData.logoUrl || DEFAULT_LOGO_URL);

      const doc = new PDFDocument({ margin: 24, size: 'A4' });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      const pageW = doc.page.width;   // 595.28
      const pageH = doc.page.height;  // 841.89
      const outerX = 24;
      const outerY = 22;
      const outerW = pageW - outerX * 2;
      const outerH = pageH - outerY * 2;

      const NAVY = '#10325A';
      const GREEN = '#1F6A3B';
      const GOLD = '#C59B27';
      const LIGHT_GREEN = '#E9F3EC';
      const LIGHT_BLUE = '#E8EFF7';
      const FIELD_BG = '#F4F5F7';
      const TEXT_DARK = '#1F2937';
      const TEXT_MUTED = '#4B5563';

      // Outer rounded gold border
      doc.save();
      doc.roundedRect(outerX, outerY, outerW, outerH, 10).lineWidth(1.5).strokeColor(GOLD).stroke();
      doc.restore();

      // Top dark green bar
      doc.save();
      doc.roundedRect(outerX, outerY, outerW, 18, 10).fill(GREEN);
      doc.rect(outerX, outerY + 10, outerW, 8).fill(GREEN);
      doc.restore();

      // Logo (left)
      const headerTop = outerY + 28;
      if (logoBuffer) {
        try {
          doc.image(logoBuffer, outerX + 18, headerTop, { fit: [78, 78], align: 'center', valign: 'center' });
        } catch {
          // ignore invalid image buffer
        }
      }

      // Organization Header (right of logo)
      const infoX = outerX + 112;
      const infoW = outerW - 128;
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(17).text('HELPING HANDS FOUNDATION', infoX, headerTop - 2, { width: infoW });
      doc.fillColor(GREEN).font('Helvetica').fontSize(8.5).text('Together We Help  |  Together We Heal  |  Together We Hope', infoX, headerTop + 20, { width: infoW });

      doc.fillColor(TEXT_MUTED).font('Helvetica').fontSize(8.5);
      doc.text('H.No: 4-187/4, Ambabhavani Pet, Gowli Pet, Adoni - 518301', infoX, headerTop + 36, { width: infoW });
      doc.text('Adoni Mandal, Kurnool District, Andhra Pradesh', infoX, headerTop + 47, { width: infoW });
      doc.text('Mobile: 7799373766  |  Email: helpinghandsffoundation@gmail.com', infoX, headerTop + 58, { width: infoW });

      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.5);
      doc.text('NGO ID: AP/00059166   |   PAN: AADTH6132R', infoX, headerTop + 71, { width: infoW });
      doc.text('12A URN: AADTH6132RE2026101   |   80G URN: AADTH6132RF2026102', infoX, headerTop + 83, { width: infoW });

      // Gold divider line
      const dividerY = headerTop + 100;
      doc.lineWidth(1).moveTo(outerX + 14, dividerY).lineTo(outerX + outerW - 14, dividerY).strokeColor(GOLD).stroke();

      // DONATION RECEIPT pill
      const pillW = 360;
      const pillH = 28;
      const pillX = (pageW - pillW) / 2;
      const pillY = dividerY + 12;
      doc.roundedRect(pillX, pillY, pillW, pillH, 14).fill(NAVY);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(13.5).text('DONATION RECEIPT', pillX, pillY + 7, { width: pillW, align: 'center' });

      // Subtitle
      doc.fillColor(GREEN).font('Helvetica').fontSize(8.5).text(
        'Acknowledgement of a voluntary charitable contribution',
        outerX,
        pillY + pillH + 7,
        { width: outerW, align: 'center' }
      );

      // Receipt No. & Date row
      const metaY = pillY + pillH + 26;
      const contentX = outerX + 20;
      const contentW = outerW - 40;
      const receiptDate = donationData.created_at
        ? new Date(donationData.created_at).toLocaleDateString('en-IN')
        : new Date().toLocaleDateString('en-IN');

      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9.5).text('Receipt No.', contentX, metaY + 5);
      doc.rect(contentX + 75, metaY, 155, 20).fill(LIGHT_BLUE);
      doc.fillColor(TEXT_DARK).font('Helvetica-Bold').fontSize(9).text(String(donationData.txn_id || '—'), contentX + 82, metaY + 6, { width: 142 });

      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9.5).text('Date', contentX + 255, metaY + 5);
      doc.rect(contentX + 292, metaY, contentW - 292, 20).fill(FIELD_BG);
      doc.fillColor(TEXT_DARK).font('Helvetica').fontSize(9).text(receiptDate, contentX + 300, metaY + 6, { width: contentW - 308 });

      // DONOR & DONATION DETAILS banner
      const bannerY = metaY + 32;
      doc.roundedRect(contentX, bannerY, contentW, 22, 3).fill(LIGHT_GREEN);
      doc.fillColor(GREEN).font('Helvetica-Bold').fontSize(9.5).text('DONOR & DONATION DETAILS', contentX + 10, bannerY + 6);

      // Detail rows
      const amountNum = Number(donationData.amount || 0);
      const amountFormatted = `Rs. ${amountNum.toLocaleString('en-IN')}/-`;
      const amountWords = `${numberToIndianWords(amountNum)} Rupees Only`;

      const rows = [
        { label: 'Received From', value: donationData.name || '—' },
        { label: 'Mobile Number', value: donationData.phone || '—' },
        { label: 'Address', value: donationData.address || '—' },
        { label: 'PAN (optional)', value: donationData.pan_number || '—' },
        { label: 'Amount Received (INR)', value: amountFormatted },
        { label: 'Amount in Words', value: amountWords },
        { label: 'Purpose of Donation', value: donationData.designation || 'General Donation' },
        { label: 'Payment Mode', sub: 'Cash / UPI / Bank Transfer / Cheque / DD', value: donationData.payment_method || 'Online' },
        { label: 'Transaction / Cheque No.', value: donationData.txn_id || '—' },
      ];

      let rowY = bannerY + 32;
      const labelW = 165;
      const valX = contentX + labelW;
      const valW = contentW - labelW;

      rows.forEach((row) => {
        const boxH = 24;
        doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9).text(row.label, contentX, rowY + 6, { width: labelW - 10 });
        if (row.sub) {
          doc.fillColor(TEXT_MUTED).font('Helvetica').fontSize(6.8).text(row.sub, contentX, rowY + 18, { width: labelW - 10 });
        }
        doc.rect(valX, rowY, valW, boxH).fill(FIELD_BG);
        doc.fillColor(TEXT_DARK).font('Helvetica').fontSize(9).text(String(row.value), valX + 10, rowY + 7, { width: valW - 20 });
        rowY += row.sub ? 34 : 30;
      });

      // Declaration box
      const declY = rowY + 6;
      doc.roundedRect(contentX, declY, contentW, 42, 5).fillAndStroke('#F7F8FA', '#D1D5DB');
      doc.fillColor(GREEN).font('Helvetica-Bold').fontSize(9).text('DECLARATION', contentX, declY + 7, { width: contentW, align: 'center' });
      doc.fillColor(TEXT_MUTED).font('Helvetica').fontSize(8).text(
        'Received with thanks as a voluntary contribution towards the charitable\nand community welfare activities of Helping Hands Foundation.',
        contentX + 12,
        declY + 19,
        { width: contentW - 24, align: 'center' }
      );

      // Footer & Signatory
      const sigY = declY + 54;
      doc.fillColor(GREEN).font('Helvetica-Bold').fontSize(9.5).text('Thank you for your generous support!', contentX, sigY + 26);
      doc.fillColor(TEXT_MUTED).font('Helvetica').fontSize(8).text('Together, we can make a difference.', contentX, sigY + 40);

      drawStamp(doc, contentX + contentW - 145, sigY + 28);

      const signPath = path.resolve(__dirname, '../../helpinghands-main/public/images/sign.png');
      if (fs.existsSync(signPath)) {
        doc.image(signPath, contentX + contentW - 102, sigY - 2, { fit: [88, 28], align: 'center' });
      } else {
        doc.fillColor('#1F4E8C').font('Helvetica-Oblique').fontSize(12).text('A M Praveen Kumar', contentX + contentW - 115, sigY + 8, { width: 115, align: 'center' });
      }
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9).text('A M PRAVEEN KUMAR', contentX + contentW - 115, sigY + 28, { width: 115, align: 'center' });
      doc.fillColor(TEXT_MUTED).font('Helvetica').fontSize(7.5).text('Founder & President', contentX + contentW - 115, sigY + 40, { width: 115, align: 'center' });
      doc.text('Authorised Signatory', contentX + contentW - 115, sigY + 50, { width: 115, align: 'center' });

      // Bottom navy footer bar
      const footerBarY = outerY + outerH - 22;
      doc.roundedRect(outerX, footerBarY, outerW, 22, 6).fill(NAVY);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5).text(
        'HELPING HANDS FOUNDATION   |   www.helpinghandsfoundation1.org',
        outerX,
        footerBarY + 7,
        { width: outerW, align: 'center' }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generate80GPdf };
