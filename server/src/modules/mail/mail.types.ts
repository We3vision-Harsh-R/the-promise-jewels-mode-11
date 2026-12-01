export interface SendOtpMailOptions {
  to: string;
  otp: string;
  purpose: "LOGIN" | "FORGOT_PASSWORD";
}

export interface SendInquiryNotificationOptions {
  /** The enquiry's id. Doubles as the idempotency key, so one enquiry is one email. */
  id: string;
  name: string;
  email: string;
  phone: string;
  company?: string | null;
  address?: string | null;
  message: string;
  createdAt: Date;
}
