import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { AuthRepository } from "./auth.repository";
import { JwtPayload } from "./auth.service";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly repository: AuthRepository) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET,
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.repository.findUserById(payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Session invalide.");
    }
    // companyId est relu à chaque requête : un changement d'entreprise prend
    // effet immédiatement, sans attendre l'expiration du token.
    return { userId: user.id, email: user.email, role: user.role, companyId: user.companyId ?? null };
  }
}
