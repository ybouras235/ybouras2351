-- Sprint 0 : extensions et table technique.

-- citext : emails insensibles à la casse (table users, Sprint 1).
CREATE EXTENSION IF NOT EXISTS "citext";

CREATE TABLE "system_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);
