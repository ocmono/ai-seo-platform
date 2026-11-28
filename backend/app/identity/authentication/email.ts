import nodemailer from "nodemailer";
import { InputError } from "@api/shared/validators/input";

export async function sendAccountLink(to: string, subject: string, path: string, token: string) {
  if (/[\x00-\x20\x7f,;<>]/.test(to)) throw new InputError("Enter a valid email address.");
  const production = process.env.NODE_ENV === "production";
  const url = new URL(path, process.env.APP_URL ?? (production ? undefined : "http://localhost:3000"));
  if (production && url.protocol !== "https:") throw new InputError("Email delivery is unavailable.");
  url.searchParams.set("token", token);
  const host = process.env.SMTP_HOST ?? (production ? undefined : "127.0.0.1");
  if (!host || (production && !process.env.SMTP_FROM)) throw new InputError("Email delivery is unavailable.");
  const secure = process.env.SMTP_SECURE === "true";
  const mail = nodemailer.createTransport({
    host, port: Number(process.env.SMTP_PORT ?? (secure ? 465 : production ? 587 : 1025)),
    secure, requireTLS: production && !secure,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
  });
  try {
    await mail.sendMail({
      from: process.env.SMTP_FROM ?? "Orbit Marketing <accounts@orbit.local>",
      to: { address: to, name: "" }, subject,
      text: `${subject}\n\n${url.toString()}\n\nIf you didn't request this, you can ignore this email.`,
    });
  } catch {
    throw new InputError("Email could not be sent. Try again in a few minutes.");
  }
}
