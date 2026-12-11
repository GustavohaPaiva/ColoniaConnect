-- O horário de término deixa de ser obrigatório.
-- Atividades já gravadas mantêm o valor; nenhuma linha é apagada ou reescrita.

ALTER TABLE colonia.activities
  ALTER COLUMN end_time DROP NOT NULL;
