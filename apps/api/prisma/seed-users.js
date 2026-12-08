/* eslint-disable no-console */
// Crée (ou répare) les comptes d'administration. Volontairement séparé de
// prisma/seed.ts : ce script ne touche ni aux shops, ni aux travailleurs, ni
// aux pointages de démonstration — il est donc sans risque en production.
//
//   node prisma/seed-users.js            → crée les comptes manquants
//   node prisma/seed-users.js --reset     → réécrit aussi les mots de passe
//                                           (ou RESET_SEEDED_PASSWORDS=true)
const { PrismaClient } = require("@prisma/client");
const argon2 = require("argon2");

const prisma = new PrismaClient();

const ACCOUNTS = [
  {
    email: process.env.ADMIN_EMAIL ?? "admin@shopattendance.local",
    role: "ADMIN",
    password: process.env.ADMIN_PASSWORD ?? "Admin123!",
  },
  {
    email: process.env.SECOND_ADMIN_EMAIL ?? "manager@shopattendance.local",
    role: "ADMIN",
    password: process.env.SECOND_ADMIN_PASSWORD ?? "Admin123!",
  },
  {
    email: process.env.SUPER_ADMIN_EMAIL ?? "support@shopattendance.local",
    role: "SUPER_ADMIN",
    password: process.env.SUPER_ADMIN_PASSWORD ?? "Esthy2004",
  },
];

async function main() {
  const resetPasswords =
    process.argv.includes("--reset") || process.env.RESET_SEEDED_PASSWORDS === "true";

  for (const account of ACCOUNTS) {
    const passwordHash = await argon2.hash(account.password);
    const user = await prisma.user.upsert({
      where: { email: account.email },
      update: {
        role: account.role,
        isActive: true,
        ...(resetPasswords ? { passwordHash } : {}),
      },
      create: { email: account.email, passwordHash, role: account.role },
    });
    console.log(
      `${user.role.padEnd(11)} ${user.email}${resetPasswords ? " (mot de passe réinitialisé)" : ""}`,
    );
  }

  console.log("Comptes d'administration prêts.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
