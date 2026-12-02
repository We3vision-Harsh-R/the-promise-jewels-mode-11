import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";

import {
  inquiryHtmlTemplate,
  inquiryTextTemplate,
  otpTemplate,
} from "./mail.templates.js";
import { SendInquiryNotificationOptions, SendOtpMailOptions } from "./mail.types.js";

const NOTIFY_TIMEOUT_MS = 10_000;

/**
 * Render's free plan blocks outbound traffic on SMTP ports (25, 465, 587),
 * so nodemailer + SMTP works on localhost but silently fails in production.
 * We use Resend's HTTPS API instead (port 443, not blocked) with the same
 * API key that was previously used as SMTP_PASS.
 */
class MailService {
  private apiKey: string | undefined;

  /** Enquiry ids already emailed by this process — a second call for one is a no-op. */
  private notifiedInquiries = new Set<string>();

  constructor() {
    this.apiKey = process.env.RESEND_API_KEY ?? process.env.SMTP_PASS;

    if (!this.apiKey) {
      logger.warn(
        "RESEND_API_KEY (or SMTP_PASS) not found. Emails will be logged to console.",
      );
    }
  }

  async sendOtp({ to, otp, purpose }: SendOtpMailOptions): Promise<void> {
    const subject =
      purpose === "LOGIN"
        ? "Your Login Verification Code • Promise Jewels"
        : "Reset Your Password • Promise Jewels";

    if (!this.apiKey) {
      // Printing the code to the console is how you sign in locally with no
      // mail provider configured. It must never happen in production.
      //
      // The guard used to be "no API key" alone, which is the wrong question:
      // a production deploy that loses its key would start printing live
      // sign-in codes into a log that several people and every log shipper can
      // read. Checking the environment as well means the worst case there is a
      // sign-in that fails loudly rather than one that succeeds for whoever
      // reads the log first.
      if (env.NODE_ENV === "production") {
        logger.error(
          "No mail provider is configured, so the sign-in code cannot be sent. " +
            "Set RESEND_API_KEY (or the SMTP settings) in the server environment.",
        );

        throw new Error("The verification email could not be sent.");
      }

      logger.info("====================================");
      logger.info("[DEV OTP EMAIL]");
      logger.info(`TO      : ${to}`);
      logger.info(`PURPOSE : ${purpose}`);
      logger.info(`OTP     : ${otp}`);
      logger.info("====================================");

      return;
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to,
        subject,
        html: otpTemplate(otp, purpose),
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();

      throw new Error(
        `Resend API error (${response.status}): ${errorBody}`,
      );
    }
  }

  /**
   * Tells the admin a Contact Us enquiry has arrived.
   *
   * Never throws: this runs after the enquiry is already saved, so a mail
   * problem must not turn a successful submission into an error for the visitor.
   * Failures are logged and the enquiry stays in the admin panel as usual.
   *
   * One enquiry sends at most one email:
   *   - the id is remembered in this process, so a repeated call is skipped;
   *   - the id is also sent as the provider's Idempotency-Key, so the one retry
   *     below (or a restart that forgets the Set) cannot produce a second email.
   */
  async sendInquiryNotification(inquiry: SendInquiryNotificationOptions): Promise<void> {
    if (this.notifiedInquiries.has(inquiry.id)) return;
    this.notifiedInquiries.add(inquiry.id);

    // Keep the Set from growing for the life of the process.
    if (this.notifiedInquiries.size > 1000) {
      const oldest = this.notifiedInquiries.values().next().value;
      if (oldest !== undefined) this.notifiedInquiries.delete(oldest);
    }

    if (!this.apiKey) {
      logger.warn(
        `[inquiry-mail] SKIPPED enquiry ${inquiry.id}: no mail provider configured (RESEND_API_KEY). It was saved and is in the admin panel.`,
      );
      return;
    }

    const when = new Date(inquiry.createdAt);
    const zone = env.INQUIRY_NOTIFY_TIMEZONE;
    const zoneLabel = zone === "Asia/Kolkata" ? "IST" : zone;
    const submittedAt =
      when.toLocaleDateString("en-IN", { timeZone: zone, day: "2-digit", month: "short", year: "numeric" }) +
      ", " +
      when.toLocaleTimeString("en-IN", { timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: true }) +
      ` ${zoneLabel}`;

    const fields = {
      name: inquiry.name,
      phone: inquiry.phone,
      email: inquiry.email,
      company: inquiry.company,
      address: inquiry.address,
      message: inquiry.message,
      submittedAt,
    };

    const payload = JSON.stringify({
      from: env.MAIL_FROM,
      to: env.INQUIRY_NOTIFY_EMAIL,
      // Replying to the email goes straight to the person who wrote in.
      reply_to: inquiry.email,
      subject: `New Contact Inquiry Received – ${env.SITE_NAME}`,
      html: inquiryHtmlTemplate(fields),
      text: inquiryTextTemplate(fields),
    });

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `inquiry-${inquiry.id}`,
          },
          body: payload,
          signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
        });

        if (response.ok) {
          // Delivery status for the host's log. Ids only: no customer details.
          const sent = (await response.json().catch(() => null)) as { id?: string } | null;
          logger.info(`[inquiry-mail] SENT enquiry ${inquiry.id} (provider id ${sent?.id ?? "unknown"}).`);
          return;
        }

        const detail = await response.text().catch(() => "");

        // A 4xx will not get better by asking again (bad key, unverified sender).
        if (response.status < 500 && response.status !== 429) {
          logger.error(`[inquiry-mail] FAILED enquiry ${inquiry.id} (provider said ${response.status}): ${detail}`);
          return;
        }

        logger.warn(`[inquiry-mail] Resend ${response.status} for enquiry ${inquiry.id} (attempt ${attempt}).`);
      } catch (error) {
        logger.warn(`[inquiry-mail] Sending for enquiry ${inquiry.id} failed (attempt ${attempt}): ${(error as Error).message}`);
      }
    }

    logger.error(`[inquiry-mail] FAILED enquiry ${inquiry.id}: gave up after retry; it is still in the admin panel.`);
  }
}

export default new MailService();