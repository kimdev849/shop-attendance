import { Injectable, Logger } from "@nestjs/common";
import * as nodemailer from "nodemailer";

/**
 * Envoi des emails transactionnels de l'application.
 *
 * Transport SMTP générique : renseigner SMTP_HOST (et éventuellement
 * SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, SMTP_FROM) dans
 * l'environnement. Sans SMTP_HOST, aucun email n'est envoyé : le lien est
 * écrit dans les logs de l'API (pratique en développement local).
 */
@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private transporter: nodemailer.Transporter | null = null;

  private getTransporter(): nodemailer.Transporter | null {
    if (this.transporter) return this.transporter;

    const host = process.env.SMTP_HOST;
    if (!host) return null;

    this.transporter = nodemailer.createTransport({
      host,
      port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587,
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
    });
    return this.transporter;
  }

  async sendPasswordResetEmail(to: string, resetLink: string, expiresAt: Date) {
    const transporter = this.getTransporter();
    const from = process.env.SMTP_FROM ?? "ShopAttendance <no-reply@shopattendance.local>";

    if (!transporter) {
      this.logger.warn(
        `SMTP non configuré — lien de réinitialisation pour ${to} : ${resetLink}`,
      );
      return;
    }

    const expiresLabel = expiresAt.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    await transporter.sendMail({
      from,
      to,
      subject: "Réinitialisation de votre mot de passe ShopAttendance",
      text: [
        "Vous avez demandé la réinitialisation de votre mot de passe ShopAttendance.",
        "",
        `Cliquez sur ce lien pour choisir un nouveau mot de passe : ${resetLink}`,
        "",
        `Ce lien est valable 1 heure (jusqu'à ${expiresLabel}) et ne peut être utilisé qu'une seule fois.`,
        "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.",
      ].join("\n"),
      html: `
        <p>Vous avez demandé la réinitialisation de votre mot de passe <strong>ShopAttendance</strong>.</p>
        <p><a href="${resetLink}">Choisir un nouveau mot de passe</a></p>
        <p>Ce lien est valable <strong>1 heure</strong> (jusqu'à ${expiresLabel}) et ne peut être utilisé qu'une seule fois.</p>
        <p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.</p>
      `,
    });
  }
}
