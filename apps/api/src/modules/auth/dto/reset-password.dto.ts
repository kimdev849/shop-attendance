import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, MinLength } from "class-validator";

export class ResetPasswordDto {
  @ApiProperty({ description: "Token reçu par email (usage unique, expire en 1 heure)." })
  @IsString()
  @IsNotEmpty({ message: "Le lien de réinitialisation est invalide." })
  token: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8, { message: "Le nouveau mot de passe doit contenir au moins 8 caractères." })
  newPassword: string;
}
