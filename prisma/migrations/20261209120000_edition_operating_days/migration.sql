-- Dias de funcionamento da edição (finais de semana selecionados).
CREATE TABLE "colonia"."edition_operating_days" (
    "edition_id" UUID NOT NULL,
    "date" DATE NOT NULL,

    CONSTRAINT "edition_operating_days_pkey" PRIMARY KEY ("edition_id","date")
);

ALTER TABLE "colonia"."edition_operating_days"
ADD CONSTRAINT "edition_operating_days_edition_id_fkey"
FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
