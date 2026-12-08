-- Rattrapage multi-entreprise : sans ce bloc, tous les shops et comptes déjà
-- présents ne seraient rattachés à aucune entreprise et deviendraient
-- invisibles pour les ADMIN (qui ne voient que leur entreprise).
-- Uniquement des données existantes : aucune entreprise n'est créée sur une
-- base vierge, et les shops déjà rattachés ne sont pas touchés.

-- 1. Entreprise par défaut contenant les shops encore orphelins.
INSERT INTO "companies" ("id", "name", "code", "status", "createdAt", "updatedAt")
SELECT
    md5(random()::text || clock_timestamp()::text),
    'Entreprise par défaut',
    'DEFAULT',
    'ACTIVE',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "shops" WHERE "companyId" IS NULL)
  AND NOT EXISTS (SELECT 1 FROM "companies" WHERE "code" = 'DEFAULT');

-- 2. Rapatriement de tous les shops orphelins (y compris s'ils ont été créés
--    après le bloc précédent, dans le cas où DEFAULT existait déjà).
UPDATE "shops"
SET "companyId" = (SELECT "id" FROM "companies" WHERE "code" = 'DEFAULT')
WHERE "companyId" IS NULL;

-- 3. Rapatriement des comptes ADMIN encore sans entreprise : ils retrouvent
--    leurs shops au lieu d'une liste vide.
UPDATE "users"
SET "companyId" = (SELECT "id" FROM "companies" WHERE "code" = 'DEFAULT')
WHERE "companyId" IS NULL
  AND "role" = 'ADMIN';

-- Les SUPER_ADMIN restent volontairement sans entreprise (ils voient tout).
