export const otpTemplate = (
  otp: string,
  purpose: "LOGIN" | "FORGOT_PASSWORD",
) => {
  const title =
    purpose === "LOGIN" ? "Login Verification" : "Password Reset Verification";

  const description =
    purpose === "LOGIN"
      ? "Use the verification code below to securely sign in to your Promise Jewels administrator account."
      : "We received a request to reset your Promise Jewels administrator account password. Use the verification code below to continue.";

  return `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<title>${title}</title>
</head>

<body style="
margin:0;
padding:0;
background:#F6F1E7;
font-family:Arial,Helvetica,sans-serif;
">

<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td align="center" style="padding:40px 20px;">

<table
width="600"
cellpadding="0"
cellspacing="0"
style="
background:#ffffff;
border-radius:12px;
overflow:hidden;
box-shadow:0 10px 25px rgba(0,0,0,.08);
">

<tr>
<td
style="
background:#01484C;
padding:28px;
text-align:center;
color:white;
">

<h1 style="margin:0;font-size:28px;">
Promise Jewels
</h1>

<p style="
margin-top:10px;
color:#D3B380;
font-size:15px;
">
Luxury Jewellery Administration
</p>

</td>
</tr>

<tr>
<td style="padding:40px;">

<h2
style="
margin-top:0;
color:#01484C;
">
${title}
</h2>

<p
style="
font-size:16px;
line-height:1.7;
color:#555;
">
${description}
</p>

<div
style="
margin:35px 0;
text-align:center;
">

<div
style="
display:inline-block;
padding:18px 40px;
font-size:34px;
font-weight:bold;
letter-spacing:8px;
background:#F6F1E7;
border:2px dashed #B69760;
border-radius:10px;
color:#01484C;
">
${otp}
</div>

</div>

<p
style="
color:#555;
line-height:1.7;
">
This verification code will expire in
<strong>5 minutes</strong>.
</p>

<p
style="
color:#777;
line-height:1.7;
">
If you did not request this action,
you can safely ignore this email.
Your account will remain secure.
</p>

</td>
</tr>

<tr>
<td
style="
background:#01484C;
padding:24px;
text-align:center;
font-size:13px;
color:#D3B380;
">

© ${new Date().getFullYear()} Promise Jewels

<br><br>

This is an automated email.
Please do not reply.

</td>
</tr>

</table>

</td>
</tr>
</table>

</body>
</html>
`;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export interface InquiryMailFields {
  name: string;
  phone: string;
  email: string;
  company?: string | null;
  address?: string | null;
  message: string;
  /** Already formatted, e.g. "02 Dec 2026, 10:59 am IST". */
  submittedAt: string;
}

/** The rows shown, in order. Optional ones are left out when the visitor left them blank. */
const inquiryRows = (f: InquiryMailFields): Array<[string, string]> => {
  const rows: Array<[string, string | null | undefined]> = [
    ["Customer Name", f.name],
    ["Mobile Number", f.phone],
    ["Email Address", f.email],
    ["Company", f.company],
    ["Full Address", f.address],
    ["Inquiry Message", f.message],
    ["Submitted On", f.submittedAt],
  ];

  return rows.filter((row): row is [string, string] => Boolean(row[1]));
};

const INTRO = "A new inquiry has been submitted through the Promise Jewels website.";
const LEAD = "Please find the customer details below:";
const CLOSING = "Please review and follow up with this inquiry as soon as possible.";
const SIGN_OFF = "Promise Jewels – Website Notification System";

export const inquiryTextTemplate = (f: InquiryMailFields) =>
  [
    INTRO,
    LEAD,
    "",
    ...inquiryRows(f).map(([label, value]) => `${label}: ${value}`),
    "",
    CLOSING,
    "",
    "Regards,",
    SIGN_OFF,
  ].join("\n");

/**
 * Table layout with inline styles only: Gmail, Outlook and Apple Mail ignore
 * most <style> blocks and all modern layout CSS. The card is fluid up to 600px,
 * and each detail is a label stacked over its value, so nothing needs a media
 * query to fit a phone.
 */
export const inquiryHtmlTemplate = (f: InquiryMailFields) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>New Contact Inquiry Received</title>
</head>
<body style="margin:0;padding:0;background:#F6F1E7;font-family:Arial,Helvetica,sans-serif;color:#222222;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F6F1E7;">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;">
<tr>
<td style="background:#01484C;padding:22px 24px;text-align:center;">
<span style="font-size:22px;font-weight:bold;color:#ffffff;">Promise Jewels</span><br />
<span style="font-size:13px;color:#D3B380;">New Contact Inquiry</span>
</td>
</tr>
<tr>
<td style="padding:24px 24px 8px 24px;font-size:15px;line-height:1.6;">
${INTRO}<br />${LEAD}
</td>
</tr>
<tr>
<td style="padding:8px 24px 16px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${inquiryRows(f)
  .map(
    ([label, value]) => `<tr>
<td style="padding:10px 0;border-bottom:1px solid #EEE7D8;">
<div style="font-size:12px;color:#7A6A4F;text-transform:uppercase;letter-spacing:0.5px;">${label}</div>
<div style="font-size:15px;line-height:1.5;color:#222222;word-break:break-word;">${escapeHtml(value).replace(/\r?\n/g, "<br />")}</div>
</td>
</tr>`,
  )
  .join("\n")}
</table>
</td>
</tr>
<tr>
<td style="padding:8px 24px 24px 24px;font-size:15px;line-height:1.6;">
${CLOSING}<br /><br />
Regards,<br />
<strong>${SIGN_OFF}</strong>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>
`;
