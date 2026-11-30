ALTER TABLE colonia.enrollments DROP CONSTRAINT IF EXISTS confirmed_classroom_required;
ALTER TABLE colonia.enrollments ADD CONSTRAINT confirmed_classroom_required
  CHECK (status NOT IN ('CONFIRMED', 'RESERVED') OR classroom_id IS NOT NULL);

CREATE UNIQUE INDEX one_active_class_coordinator
  ON colonia.edition_assignments (edition_id, classroom_id)
  WHERE role = 'CLASS_COORDINATOR' AND active AND classroom_id IS NOT NULL;

ALTER TABLE colonia.ledger_entries ADD CONSTRAINT ledger_amount_positive CHECK (amount > 0);
ALTER TABLE colonia.purchases ADD CONSTRAINT purchase_amount_positive CHECK (amount > 0);
ALTER TABLE colonia.visitor_days ADD CONSTRAINT visitor_count_nonnegative CHECK (count >= 0);
ALTER TABLE colonia.staff_attendance ADD CONSTRAINT staff_mark_present_or_absent CHECK (status IN ('PRESENT', 'ABSENT'));
ALTER TABLE colonia.child_restrictions ADD CONSTRAINT child_restriction_source CHECK (term_id IS NOT NULL OR original_text IS NOT NULL);

REVOKE ALL ON ALL TABLES IN SCHEMA colonia FROM PUBLIC;
DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA colonia FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA colonia FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
