import nodemailer from "nodemailer";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { task, message } = req.body;

  // validate required fields
  const EMAIL_COL = process.env.EMAIL_COL || "כתובת אימייל";
  const CONTENT_COL = process.env.CONTENT_COL || "תיאור בעיה";
  if (!task || !task[EMAIL_COL]) {
    return res.status(400).json({ error: "Missing task or recipient email" });
  }

  const to = task[EMAIL_COL];
  const subject = process.env.EMAIL_SUBJECT || "עדכון משימה";
  const DEPARTMENT_NAME = process.env.NEXT_PUBLIC_DEPARTMENT_NAME || "מחשוב";
  const problemContent = task[CONTENT_COL] || "לא סופק תוכן בקשה";

  // build rtl html email with problem quote
  const htmlContent = `
    <div dir="rtl" style="font-family: Arial, sans-serif; background:${
      process.env.EMAIL_BG_COLOR || "#f5f6fa"
    }; padding:20px; text-align:right;">
      <div style="max-width:600px; margin:auto; background:white; padding:20px; border-radius:12px; box-shadow:0 2px 8px rgba(0,0,0,0.1);">
        <h2 style="color:${
          process.env.EMAIL_HEADER_COLOR || "#2c3e50"
        }; text-align:center;">📢 עדכון בקשה - ${DEPARTMENT_NAME}</h2>
        
        <p style="font-size:16px; color:${
          process.env.EMAIL_TEXT_COLOR || "#333"
        };">שלום,</p>

        <p style="font-size:16px; color:${
          process.env.EMAIL_TEXT_COLOR || "#333"
        };">
          ${message || "הבקשה שלך טופלה בהצלחה ✅"}
        </p>

        <div style="margin:20px 0; padding:15px; background:#f0f0f0; border-left:4px solid #2c3e50; border-radius:6px;">
          <strong style="display:block; margin-bottom:5px;">תוכן הבקשה שלך:</strong>
          <blockquote style="margin:0; padding:0 10px; font-style:italic; color:#555;">${problemContent}</blockquote>
        </div>

        <hr style="margin:20px 0; border:none; border-top:1px solid #eee;" />
        <p style="font-size:14px; color:#888; text-align:center;">מערכת ניהול ${DEPARTMENT_NAME}</p>
      </div>
    </div>
  `;

  try {
    // gmail needs an app password (not your normal password). strip spaces if pasted with them.
    const emailUser = process.env.EMAIL_USER;
    const emailPass = (process.env.EMAIL_PASS || "").replace(/\s+/g, "");

    if (!emailUser || !emailPass) {
      return res.status(500).json({
        error:
          "חסרים EMAIL_USER או EMAIL_PASS בקובץ .env. עבור Gmail יש להשתמש ב-App Password.",
      });
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: emailUser,
        pass: emailPass,
      },
      // avoids some gmail connection issues
      secure: true,
      tls: { rejectUnauthorized: true },
    });

    await transporter.sendMail({
      from: `"${process.env.EMAIL_FROM_NAME || "מערכת מחשוב"}" <${emailUser}>`,
      to,
      subject,
      html: htmlContent,
    });

    return res
      .status(200)
      .json({ success: true, message: "Email sent successfully" });
  } catch (err) {
    console.error("Failed to send email:", err);
    const isAuthError =
      err.code === "EAUTH" ||
      (err.responseCode === 534 && /login|WebLoginRequired/i.test(String(err.response || "")));
    const message = isAuthError
      ? "כניסה נחסמה (Gmail). פתרון: 1) הפעל דו־שלב וצור App Password: myaccount.google.com/apppasswords. 2) שים ב-.env ב-EMAIL_PASS רק את ה־App Password (בלי רווחים). 3) בדפדפן היכנס כ־computerization.techni@gmail.com ופתח accounts.google.com/DisplayUnlockCaptcha ולחץ \"המשך\". 4) הפעל מחדש את האפליקציה."
      : "Failed to send email";
    return res.status(500).json({ error: message });
  }
}
