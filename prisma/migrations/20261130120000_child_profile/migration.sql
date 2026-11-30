ALTER TABLE colonia.children
  ADD COLUMN street text,
  ADD COLUMN neighborhood text,
  ADD COLUMN street_number text,
  ADD COLUMN neuroatypical boolean,
  ADD COLUMN neuro_condition text,
  ADD COLUMN neuro_notes text;

ALTER TABLE colonia.children
  ADD CONSTRAINT child_neuro_details_require_yes
  CHECK (
    neuroatypical IS TRUE
    OR (neuro_condition IS NULL AND neuro_notes IS NULL)
  );

ALTER TABLE colonia.children
  ADD CONSTRAINT child_profile_text_length
  CHECK (
    (street IS NULL OR char_length(street) <= 160)
    AND (neighborhood IS NULL OR char_length(neighborhood) <= 120)
    AND (street_number IS NULL OR char_length(street_number) <= 20)
    AND (neuro_condition IS NULL OR char_length(neuro_condition) BETWEEN 2 AND 160)
    AND (neuro_notes IS NULL OR char_length(neuro_notes) <= 300)
  );

ALTER TABLE colonia.guardians
  ADD COLUMN secondary_phone text;

ALTER TABLE colonia.guardians
  ADD CONSTRAINT guardian_secondary_phone_digits
  CHECK (secondary_phone IS NULL OR secondary_phone ~ '^[0-9]{10,11}$');

-- Só a edição corrente de 2027 que ainda usa 16/01. Edições encerradas e demais anos permanecem.
UPDATE colonia.editions
SET age_reference_date = DATE '2027-01-09'
WHERE year = 2027
  AND status IN ('ACTIVE', 'DRAFT')
  AND age_reference_date = DATE '2027-01-16'
  AND end_date = DATE '2027-01-31';
