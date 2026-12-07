/**
 * Email Service — enterprise email delivery for Sparkpretty Closet.
 * Uses Nodemailer with SMTP (SendGrid, Mailgun, AWS SES, or any SMTP provider).
 * All functions are pure business logic — no Express dependency — so they can be
 * unit-tested and reused by controllers, background jobs, or future APIs.
 */
import nodemailer from 'nodemailer';

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = process.env.SMTP_SECURE === 'true';

  if (!host || !user || !pass) {
    // No SMTP configured — return a no-op transporter that logs instead of sending
    console.warn('[EmailService] SMTP not configured. Emails will be logged only.');
    transporter = {
      sendMail: async (options) => {
        console.log('[EmailService] Would send email:', {
          to: options.to,
          subject: options.subject,
          preview: options.text?.slice(0, 100),
        });
        return { messageId: 'logged-only', accepted: [options.to] };
      },
    };
    return transporter;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    tls: { rejectUnauthorized: false },
  });

  return transporter;
};

const FROM_EMAIL = process.env.SMTP_FROM_EMAIL || 'noreply@sparkpretty.co.ke';
const FROM_NAME = process.env.SMTP_FROM_NAME || 'Sparkpretty Closet';
const SITE_URL = process.env.SITE_URL || 'https://sparkpretty.co.ke';

// ---------- Helpers ----------

const htmlWrap = (body) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Sparkpretty Closet</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Playfair+Display:wght@700&display=swap');
    body { font-family: 'Inter', sans-serif; margin: 0; padding: 0; background: #f5f7fa; color: #1a1a2e; }
    .wrapper { max-width: 600px; margin: 0 auto; padding: 40px 20px; }
    .card { background: #ffffff; border-radius: 12px; padding: 40px; border: 1px solid #e2e8f0; }
    .logo { font-family: 'Playfair Display', serif; font-size: 28px; font-weight: 700; color: #1d6fd8; margin-bottom: 24px; }
    h1 { font-family: 'Playfair Display', serif; font-size: 26px; margin: 0 0 16px; color: #1a1a2e; }
    p { line-height: 1.6; color: #4a4a4a; margin: 0 0 16px; }
    .btn { display: inline-block; background: #1d6fd8; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: 600; margin: 16px 0; }
    .footer { margin-top: 32px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #8a8a8a; }
    .footer a { color: #1d6fd8; text-decoration: none; }
    .order-number { font-family: 'Playfair Display', serif; font-size: 18px; color: #1d6fd8; font-weight: 700; }
    .highlight { color: #1d6fd8; font-weight: 600; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="card">
      <div class="logo">Sparkpretty Closet</div>
      ${body}
      <div class="footer">
        <p>Sparkpretty Closet · Nairobi, Kenya</p>
        <p>
          <a href="${SITE_URL}">Visit our store</a> ·
          <a href="https://wa.me/254729366991">WhatsApp support</a> ·
          <a href="mailto:hello@sparkpretty.co.ke">Email us</a>
        </p>
      </div>
    </div>
  </div>
</body>
</html>
`;

const send = async ({ to, subject, html, text }) => {
  const transport = getTransporter();
  return transport.sendMail({
    from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
    to,
    subject,
    html,
    text: text || subject,
  });
};

// ---------- Public API ----------

/**
 * Send order confirmation email after an order is created.
 */
export const sendOrderConfirmation = async ({
  to,
  orderNumber,
  orderId,
  items,
  total,
  shippingAddress,
  paymentStatus,
}) => {
  const itemsHtml = items
    .map(
      (i) => `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #f0f0f0;">
          <strong>${i.name}</strong> x${i.quantity}
        </td>
        <td style="padding: 8px 0; border-bottom: 1px solid #f0f0f0; text-align: right;">
          KSh ${Number(i.price * i.quantity).toLocaleString('en-KE')}
        </td>
      </tr>
    `
    )
    .join('');

  const html = htmlWrap(`
    <h1>Order Confirmed</h1>
    <p>Thank you for shopping with Sparkpretty Closet, <strong>${shippingAddress?.label || 'there'}</strong>!</p>
    <p>Your order <span class="order-number">#${orderNumber}</span> has been received and is being processed.</p>

    <table style="width: 100%; margin: 24px 0; border-collapse: collapse;">
      ${itemsHtml}
      <tr>
        <td style="padding: 12px 0; text-align: right; font-weight: 600; font-size: 18px;">
          Total: KSh ${Number(total).toLocaleString('en-KE')}
        </td>
      </tr>
    </table>

    <p><strong>Payment status:</strong> <span class="highlight">${paymentStatus}</span></p>
    <p><strong>Shipping to:</strong><br/>
    ${shippingAddress?.street}, ${shippingAddress?.city}, ${shippingAddress?.county}, ${shippingAddress?.country}</p>

    <a href="${SITE_URL}/account/orders" class="btn">View My Orders</a>
    <p style="margin-top: 24px; font-size: 14px; color: #8a8a8a;">
      Questions? WhatsApp us at <a href="https://wa.me/254729366991">0729366991</a> or email hello@sparkpretty.co.ke
    </p>
  `);

  return send({
    to,
    subject: `Order Confirmation #${orderNumber} — Sparkpretty Closet`,
    html,
    text: `Your order #${orderNumber} has been confirmed. Total: KSh ${Number(total).toLocaleString('en-KE')}`,
  });
};

/**
 * Send order status update email (paid, shipped, delivered, cancelled).
 */
export const sendOrderStatusUpdate = async ({
  to,
  orderNumber,
  status,
  trackingNumber,
  estimatedDelivery,
}) => {
  const statusMessages = {
    paid: 'Your payment has been confirmed. Your order is being prepared.',
    shipped: `Your order has been shipped!${trackingNumber ? ` Tracking: ${trackingNumber}` : ''}`,
    delivered: 'Your order has been delivered. We hope you love it!',
    cancelled: 'Your order has been cancelled. If you have questions, please contact us.',
  };

  const html = htmlWrap(`
    <h1>Order Update</h1>
    <p>Your order <span class="order-number">#${orderNumber}</span> status has changed.</p>
    <p><strong>New status:</strong> <span class="highlight">${status.toUpperCase()}</span></p>
    <p>${statusMessages[status] || 'Check your account for details.'}</p>
    ${estimatedDelivery ? `<p><strong>Estimated delivery:</strong> ${new Date(estimatedDelivery).toLocaleDateString()}</p>` : ''}
    <a href="${SITE_URL}/account/orders" class="btn">View Order</a>
  `);

  return send({
    to,
    subject: `Order #${orderNumber} — ${status.charAt(0).toUpperCase() + status.slice(1)}`,
    html,
    text: `Your order #${orderNumber} is now ${status}.`,
  });
};

/**
 * Send abandoned cart reminder email (triggered by background job after 24h/48h).
 */
export const sendAbandonedCartReminder = async ({
  to,
  customerName,
  cartItems,
  cartUrl,
}) => {
  const itemsHtml = cartItems
    .map(
      (i) => `
      <div style="display: flex; gap: 12px; margin: 16px 0; align-items: center;">
        <img src="${i.image || 'https://placehold.co/80x100/ccc/fff?text=Item'}" width="80" height="100" style="border-radius: 8px; object-fit: cover;" alt="${i.name}"/>
        <div style="flex: 1;">
          <div style="font-weight: 600;">${i.name}</div>
          <div style="color: #8a8a8a; font-size: 14px;">${i.size} / ${i.color} × ${i.quantity}</div>
        </div>
        <div style="font-weight: 600; text-align: right;">KSh ${Number(i.price * i.quantity).toLocaleString('en-KE')}</div>
      </div>
    `
    )
    .join('');

  const html = htmlWrap(`
    <h1>You left something beautiful behind</h1>
    <p>Hi ${customerName || 'there'}, your bag is waiting. Complete your order before your items sell out.</p>
    ${itemsHtml}
    <a href="${cartUrl}" class="btn">Complete My Order</a>
    <p style="margin-top: 24px; font-size: 14px; color: #8a8a8a;">
      Need help? WhatsApp us at <a href="https://wa.me/254729366991">0729366991</a>.
    </p>
  `);

  return send({
    to,
    subject: 'Complete your order — Sparkpretty Closet',
    html,
    text: `Hi ${customerName || 'there'}, you left items in your cart. Complete your order at ${cartUrl}`,
  });
};

/**
 * Send welcome email after registration.
 */
export const sendWelcomeEmail = async ({ to, name }) => {
  const html = htmlWrap(`
    <h1>Welcome to Sparkpretty Closet, ${name}!</h1>
    <p>Discover curated women's fashion designed for the confident, sparkling woman.</p>
    <a href="${SITE_URL}/shop" class="btn">Start Shopping</a>
    <p style="margin-top: 24px; font-size: 14px; color: #8a8a8a;">
      Need styling advice? WhatsApp us at <a href="https://wa.me/254729366991">0729366991</a>.
    </p>
  `);

  return send({
    to,
    subject: 'Welcome to Sparkpretty Closet',
    html,
    text: `Welcome to Sparkpretty Closet, ${name}! Start shopping at ${SITE_URL}/shop`,
  });
};

/**
 * Send password reset email.
 */
export const sendPasswordReset = async ({ to, resetUrl }) => {
  const html = htmlWrap(`
    <h1>Reset Your Password</h1>
    <p>Click the button below to reset your Sparkpretty Closet password.</p>
    <a href="${resetUrl}" class="btn">Reset Password</a>
    <p style="font-size: 12px; color: #8a8a8a;">This link expires in 1 hour. If you didn't request this, ignore this email.</p>
  `);

  return send({
    to,
    subject: 'Reset your password — Sparkpretty Closet',
    html,
    text: `Reset your password at ${resetUrl}`,
  });
};
