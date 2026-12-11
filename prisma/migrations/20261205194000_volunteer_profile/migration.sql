-- Cadastro permanente do voluntário. Colunas novas nascem nulas.
-- O padrão de created_at vale só para inserções futuras e não reescreve quem já estava cadastrado.

ALTER TABLE colonia.volunteers
  ADD COLUMN birth_date date,
  ADD COLUMN street text,
  ADD COLUMN neighborhood text,
  ADD COLUMN street_number text,
  ADD COLUMN emergency_name text,
  ADD COLUMN emergency_relationship text,
  ADD COLUMN emergency_phone text,
  ADD COLUMN created_at timestamptz;

ALTER TABLE colonia.volunteers
  ALTER COLUMN created_at SET DEFAULT now();

ALTER TABLE colonia.volunteers
  ADD CONSTRAINT volunteer_profile_text_length
  CHECK (
    (street IS NULL OR char_length(street) <= 160)
    AND (neighborhood IS NULL OR char_length(neighborhood) <= 120)
    AND (street_number IS NULL OR char_length(street_number) <= 20)
    AND (emergency_name IS NULL OR char_length(emergency_name) BETWEEN 5 AND 160)
    AND (emergency_relationship IS NULL OR char_length(emergency_relationship) BETWEEN 2 AND 40)
  );

ALTER TABLE colonia.volunteers
  ADD CONSTRAINT volunteer_emergency_complete
  CHECK (
    (emergency_name IS NULL AND emergency_relationship IS NULL AND emergency_phone IS NULL)
    OR (
      emergency_name IS NOT NULL
      AND emergency_relationship IS NOT NULL
      AND emergency_phone IS NOT NULL
      AND emergency_phone ~ '^[0-9]{10,11}$'
    )
  );

CREATE INDEX volunteers_birth_date_idx ON colonia.volunteers (birth_date);
