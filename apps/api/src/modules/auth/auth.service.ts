import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import * as crypto from "crypto";
import { AuthRepository } from "./auth.repository";
import { MailerService } from "./mailer.service";
import { AuditService } from "../audit/audit.service";

/** Durée de vie d'un lien de réinitialisation de mot de passe. */
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly repository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    private readonly mailerService: MailerService,
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.repository.findUserByEmail(email);
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Identifiants invalides.");
    }

    const passwordValid = await argon2.verify(user.passwordHash, password);
    if (!passwordValid) {
      throw new UnauthorizedException("Identifiants invalides.");
    }

    return user;
  }

  async login(email: string, password: string) {
    const user = await this.validateUser(email, password);
    const tokens = await this.issueTokens(user.id, user.email, user.role);

    await this.auditService.log({
      userId: user.id,
      action: "LOGIN",
      entity: "User",
      entityId: user.id,
    });

    return {
      ...tokens,
      user: { id: user.id, email: user.email, role: user.role },
    };
  }

  async issueTokens(userId: string, email: string, role: string) {
    const payload: JwtPayload = { sub: userId, email, role };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_SECRET,
      expiresIn: process.env.JWT_EXPIRES_IN ?? "15m",
    });

    const refreshTokenRaw = crypto.randomBytes(48).toString("hex");
    const refreshTokenHash = crypto.createHash("sha256").update(refreshTokenRaw).digest("hex");
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.repository.createRefreshToken({
      tokenHash: refreshTokenHash,
      userId,
      expiresAt,
    });

    return { accessToken, refreshToken: refreshTokenRaw };
  }

  async refresh(refreshTokenRaw: string) {
    const tokenHash = crypto.createHash("sha256").update(refreshTokenRaw).digest("hex");
    const stored = await this.repository.findRefreshToken(tokenHash);

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException("Session expirée, veuillez vous reconnecter.");
    }

    // Rotation: revoke the used refresh token and issue a new pair.
    await this.repository.revokeRefreshToken(stored.id);

    return this.issueTokens(stored.user.id, stored.user.email, stored.user.role);
  }

  async logout(refreshTokenRaw: string) {
    const tokenHash = crypto.createHash("sha256").update(refreshTokenRaw).digest("hex");
    await this.repository.revokeRefreshTokensByHash(tokenHash);
    return { success: true };
  }

  /**
   * Changement de mot de passe self-service (tous rôles, SUPER_ADMIN inclus).
   * Vérifie le mot de passe actuel, met à jour le hash puis révoque toutes les
   * sessions existantes : l'utilisateur doit se reconnecter partout.
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.repository.findUserById(userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Session invalide, veuillez vous reconnecter.");
    }

    const currentValid = await argon2.verify(user.passwordHash, currentPassword);
    if (!currentValid) {
      throw new UnauthorizedException("Le mot de passe actuel est incorrect.");
    }
    if (await argon2.verify(user.passwordHash, newPassword)) {
      throw new ConflictException("Le nouveau mot de passe doit être différent de l'actuel.");
    }

    const passwordHash = await argon2.hash(newPassword);
    await this.repository.updateUserPassword(userId, passwordHash);
    // Révoque les refresh tokens de TOUTES les sessions (cet appareil inclus) :
    // en cas de compromission, l'ancienne session ne survit pas au changement.
    await this.repository.revokeAllRefreshTokensForUser(userId);

    await this.auditService.log({
      userId,
      action: "PASSWORD_CHANGED",
      entity: "User",
      entityId: userId,
    });

    return { success: true, message: "Mot de passe modifié. Veuillez vous reconnecter." };
  }

  private hashResetToken(rawToken: string) {
    return crypto.createHash("sha256").update(rawToken).digest("hex");
  }

  /**
   * Base URL du dashboard, utilisée pour construire le lien de réinitialisation.
   * DASHBOARD_URL en priorité, sinon la première origine CORS autorisée.
   */
  private dashboardBaseUrl() {
    const base =
      process.env.DASHBOARD_URL ??
      process.env.CORS_ORIGIN?.split(",")[0]?.trim() ??
      "http://localhost:3000";
    return base.replace(/\/+$/, "");
  }

  /**
   * Demande "mot de passe oublié". La réponse est toujours identique afin de
   * ne pas révéler l'existence d'un compte. Aucun email n'est envoyé si le
   * compte est inconnu ou désactivé.
   */
  async requestPasswordReset(email: string) {
    const genericResponse = {
      success: true,
      message:
        "Si un compte existe avec cet email, un lien de réinitialisation vient d'être envoyé.",
    };

    const user = await this.repository.findUserByEmail(email.trim().toLowerCase());
    if (!user || !user.isActive) return genericResponse;

    const rawToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    // Un seul lien actif à la fois : les précédents sont invalidés.
    await this.repository.invalidatePasswordResetTokens(user.id);
    await this.repository.createPasswordResetToken({
      tokenHash: this.hashResetToken(rawToken),
      userId: user.id,
      expiresAt,
    });

    const resetLink = `${this.dashboardBaseUrl()}/reset-password?token=${rawToken}`;
    try {
      await this.mailerService.sendPasswordResetEmail(user.email, resetLink, expiresAt);
    } catch (error) {
      // L'échec d'envoi ne doit pas révéler l'existence du compte à l'appelant.
      this.logger.error(
        `Échec de l'envoi de l'email de réinitialisation à ${user.email}`,
        error instanceof Error ? error.stack : undefined,
      );
    }

    return genericResponse;
  }

  /**
   * Réinitialisation via le token reçu par email : usage unique, expiration
   * vérifiée, puis révocation de toutes les sessions existantes.
   */
  async resetPassword(rawToken: string, newPassword: string) {
    const stored = await this.repository.findPasswordResetToken(this.hashResetToken(rawToken));
    if (!stored || stored.usedAt || stored.expiresAt < new Date()) {
      throw new BadRequestException("Ce lien de réinitialisation est invalide ou a expiré.");
    }
    if (!stored.user.isActive) {
      throw new BadRequestException("Ce compte est désactivé. Contactez votre administrateur.");
    }
    if (await argon2.verify(stored.user.passwordHash, newPassword)) {
      throw new ConflictException("Le nouveau mot de passe doit être différent de l'actuel.");
    }

    const passwordHash = await argon2.hash(newPassword);
    await this.repository.updateUserPassword(stored.userId, passwordHash);
    // Token consommé (ainsi que tout autre lien encore actif) + sessions révoquées.
    await this.repository.invalidatePasswordResetTokens(stored.userId);
    await this.repository.revokeAllRefreshTokensForUser(stored.userId);

    await this.auditService.log({
      userId: stored.userId,
      action: "PASSWORD_RESET",
      entity: "User",
      entityId: stored.userId,
    });

    return {
      success: true,
      message: "Mot de passe réinitialisé. Vous pouvez maintenant vous connecter.",
    };
  }

  async hashPassword(plain: string) {
    return argon2.hash(plain);
  }

  async registerWorkerAccount(email: string, plainPassword: string) {
    const existing = await this.repository.findUserByEmail(email);
    if (existing) {
      throw new ConflictException("Un compte existe déjà avec cet email.");
    }
    const passwordHash = await this.hashPassword(plainPassword);
    return this.repository.createUser({
      email,
      passwordHash,
      role: "WORKER",
    });
  }
}
