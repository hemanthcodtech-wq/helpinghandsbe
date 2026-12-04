const express = require('express');
const router = express.Router();
const { neon } = require('@neondatabase/serverless');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { generate80GPdf } = require('../utils/receiptGenerator');

const sql = neon(process.env.DATABASE_URL);

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Configure Multer Storage
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'helpinghands/donations',
    allowed_formats: ['jpg', 'png', 'jpeg', 'pdf']
  }
});
const upload = multer({ storage: storage });

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

// Route to handle donation form submission
router.post('/donate', upload.fields([
  { name: 'profile_picture', maxCount: 1 },
  { name: 'aadhaar_front', maxCount: 1 },
  { name: 'aadhaar_back', maxCount: 1 }
]), async (req, res) => {
  try {
    const data = req.body;
    
    // Extract file URLs if they were uploaded
    const profile_pic_url = req.files && req.files['profile_picture'] ? req.files['profile_picture'][0].path : null;
    const aadhaar_front_url = req.files && req.files['aadhaar_front'] ? req.files['aadhaar_front'][0].path : null;
    const aadhaar_back_url = req.files && req.files['aadhaar_back'] ? req.files['aadhaar_back'][0].path : null;

    // Use the transaction ID from the client (Razorpay ID), or generate a random one if not provided
    const txn_id = data.txn_id || ('TXN' + crypto.randomBytes(4).toString('hex').toUpperCase());
    const amountStr = data.amount ? data.amount.replace(/[^0-9]/g, '') : "0";

    // Allow parsing campaign_id if present
    const campaign_id = data.campaign_id ? parseInt(data.campaign_id) : null;

    // Insert into database
    await sql`
      INSERT INTO donations (
        amount, payment_method, recurring, designation, name, gender,
        parent_name, dob, profession, blood_group, email, phone,
        aadhaar, state, district, working_area, pincode, address,
        profile_pic_url, aadhaar_front_url, aadhaar_back_url, txn_id, campaign_id, status, pan_number, requests_80g
      ) VALUES (
        ${amountStr}, ${data.payment_method}, ${data.recurring === 'true'}, ${data.designation}, ${data.name}, ${data.gender},
        ${data.parent_name}, ${data.dob || null}, ${data.profession}, ${data.blood_group}, ${data.email}, ${data.phone},
        ${data.aadhaar}, ${data.state}, ${data.district}, ${data.working_area}, ${data.pincode}, ${data.address},
        ${profile_pic_url}, ${aadhaar_front_url}, ${aadhaar_back_url}, ${txn_id}, ${campaign_id}, 'success', ${data.pan_number || null}, ${data.requests_80g === 'true'}
      )
    `;

    // Send 80G Receipt if requested and email is provided
    if (data.requests_80g === 'true' && data.email) {
      try {
        const donationData = {
          name: data.name,
          email: data.email,
          phone: data.phone,
          address: data.address,
          amount: amountStr,
          txn_id: txn_id,
          pan_number: data.pan_number,
          designation: data.designation,
          payment_method: data.payment_method
        };
        const pdfBuffer = await generate80GPdf(donationData);
        
        await transporter.sendMail({
          from: `"Helping Hands Foundation" <${process.env.SMTP_USER}>`,
          to: data.email,
          subject: 'Your 80G Tax Exemption Receipt - Helping Hands Foundation',
          text: `Dear ${data.name},\n\nThank you for your generous donation of Rs. ${amountStr}/-. Please find attached your 80G Tax Exemption Receipt.\n\nWarm regards,\nHelping Hands Foundation`,
          attachments: [
            {
              filename: `80G_Receipt_${txn_id}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf'
            }
          ]
        });
      } catch (pdfErr) {
        console.error('Error generating or sending PDF:', pdfErr);
      }
    }

    res.json({ success: true, message: 'Donation registered successfully', txn_id, profile_pic_url });
  } catch (error) {
    console.error('Donate error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// Route for admin to get all donations
router.get('/all', async (req, res) => {
  try {
    // Optionally join campaigns to show campaign name in standard donations list
    const donations = await sql`
      SELECT d.*, c.name as campaign_name 
      FROM donations d
      LEFT JOIN campaigns c ON d.campaign_id = c.id
      ORDER BY d.id DESC
    `;
    res.json({ success: true, donations });
  } catch (error) {
    console.error('Fetch donations error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// GET /api/donations/:id/receipt - Download donation receipt PDF
router.get('/:id/receipt', async (req, res) => {
  try {
    const { id } = req.params;
    const rows = await sql`SELECT * FROM donations WHERE id = ${id} LIMIT 1`;
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Donation not found' });
    }
    const donation = rows[0];
    const pdfBuffer = await generate80GPdf(donation);
    const safeTxn = String(donation.txn_id || donation.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Donation_Receipt_${safeTxn}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Receipt generation error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate receipt' });
  }
});

module.exports = router;
