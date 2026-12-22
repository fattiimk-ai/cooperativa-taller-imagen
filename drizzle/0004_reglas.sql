CREATE TRIGGER IF NOT EXISTS cupo_alta BEFORE INSERT ON enrollments WHEN NEW.status NOT IN ('vencida','baja','cancelada') AND (SELECT count(*) FROM enrollments WHERE commission_id=NEW.commission_id AND status NOT IN ('vencida','baja','cancelada')) >= (SELECT capacity FROM commissions WHERE id=NEW.commission_id) BEGIN SELECT RAISE(ABORT,'SIN_CUPO'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS cupo_reactiva BEFORE UPDATE OF status ON enrollments WHEN OLD.status IN ('vencida','baja','cancelada') AND NEW.status NOT IN ('vencida','baja','cancelada') AND (SELECT count(*) FROM enrollments WHERE commission_id=NEW.commission_id AND status NOT IN ('vencida','baja','cancelada')) >= (SELECT capacity FROM commissions WHERE id=NEW.commission_id) BEGIN SELECT RAISE(ABORT,'SIN_CUPO'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS cupo_reducido BEFORE UPDATE OF capacity ON commissions WHEN NEW.capacity < (SELECT count(*) FROM enrollments WHERE commission_id=NEW.id AND status NOT IN ('vencida','baja','cancelada')) BEGIN SELECT RAISE(ABORT,'CUPO_MENOR'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS nivel2 BEFORE INSERT ON enrollments WHEN NEW.status NOT IN ('vencida','baja','cancelada')
 AND (SELECT w.level FROM commissions c JOIN workshops w ON w.id=c.workshop_id WHERE c.id=NEW.commission_id)=2
 AND NOT EXISTS (SELECT 1 FROM level_requests WHERE student_id=NEW.student_id AND status='aprobada')
 AND NOT EXISTS (SELECT 1 FROM enrollments e JOIN commissions c ON c.id=e.commission_id JOIN workshops w ON w.id=c.workshop_id
   JOIN deliveries d ON d.enrollment_id=e.id JOIN grades g ON g.delivery_id=d.id
   WHERE e.student_id=NEW.student_id AND w.level=1 AND g.result='aprobado' AND e.status IN ('finalizada','certificada')) BEGIN SELECT RAISE(ABORT,'REQUIERE_NIVEL_1'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS becas_tope BEFORE INSERT ON scholarships WHEN (SELECT count(*) FROM scholarships s JOIN enrollments e ON e.id=s.enrollment_id WHERE s.commission_id=NEW.commission_id AND e.status NOT IN ('vencida','baja','cancelada')) >= 2 BEGIN SELECT RAISE(ABORT,'TOPE_BECAS'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS cuota_ya_pagada BEFORE INSERT ON payments WHEN EXISTS (SELECT 1 FROM payments p WHERE p.installment_id=NEW.installment_id AND NOT EXISTS (SELECT 1 FROM payment_voids v WHERE v.payment_id=p.id)) BEGIN SELECT RAISE(ABORT,'CUOTA_PAGADA'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS nota_credito_saldo BEFORE INSERT ON payments WHEN NEW.method='nota_credito' AND NEW.amount >
 (SELECT coalesce(sum(amount),0) FROM credit_notes WHERE student_id=NEW.student_id) -
 (SELECT coalesce(sum(p.amount),0) FROM payments p WHERE p.student_id=NEW.student_id AND p.method='nota_credito' AND NOT EXISTS (SELECT 1 FROM payment_voids v WHERE v.payment_id=p.id)) BEGIN SELECT RAISE(ABORT,'SIN_SALDO_CREDITO'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS certificado_unico BEFORE INSERT ON certificates WHEN EXISTS (SELECT 1 FROM certificates c WHERE c.enrollment_id=NEW.enrollment_id AND NOT EXISTS (SELECT 1 FROM certificate_voids v WHERE v.certificate_id=c.id)) BEGIN SELECT RAISE(ABORT,'YA_CERTIFICADO'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS cineclub_cupo BEFORE INSERT ON reservations WHEN NEW.cancelled_at IS NULL AND (SELECT count(*) FROM reservations WHERE screening_id=NEW.screening_id AND cancelled_at IS NULL) >= (SELECT capacity FROM screenings WHERE id=NEW.screening_id) BEGIN SELECT RAISE(ABORT,'SALA_LLENA'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS payments_sin_cambios BEFORE UPDATE ON payments WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS payment_voids_sin_cambios BEFORE UPDATE ON payment_voids WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS certificates_sin_cambios BEFORE UPDATE ON certificates WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS certificate_voids_sin_cambios BEFORE UPDATE ON certificate_voids WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS events_sin_cambios BEFORE UPDATE ON events WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS commands_sin_cambios BEFORE UPDATE ON commands WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS credit_notes_sin_cambios BEFORE UPDATE ON credit_notes WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS attendance_adjustments_sin_cambios BEFORE UPDATE ON attendance_adjustments WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS payments_sin_borrado BEFORE DELETE ON payments WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS payment_voids_sin_borrado BEFORE DELETE ON payment_voids WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS certificates_sin_borrado BEFORE DELETE ON certificates WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS certificate_voids_sin_borrado BEFORE DELETE ON certificate_voids WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS events_sin_borrado BEFORE DELETE ON events WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS commands_sin_borrado BEFORE DELETE ON commands WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS credit_notes_sin_borrado BEFORE DELETE ON credit_notes WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS attendance_adjustments_sin_borrado BEFORE DELETE ON attendance_adjustments WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS enrollments_sin_borrado BEFORE DELETE ON enrollments WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS installments_sin_borrado BEFORE DELETE ON installments WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS attendance_sin_borrado BEFORE DELETE ON attendance WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS deliveries_sin_borrado BEFORE DELETE ON deliveries WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS grades_sin_borrado BEFORE DELETE ON grades WHEN coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'INMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS revision_vigente BEFORE INSERT ON commands WHEN NEW.status='aplicado' AND NEW.expected_revision <> coalesce((SELECT revision FROM revisions WHERE entity_id=NEW.entity_id),0) AND coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN SELECT RAISE(ABORT,'REVISION'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS revision_avanza AFTER INSERT ON commands WHEN NEW.status='aplicado' AND coalesce((SELECT value FROM flags WHERE id='reset'),0)=0 BEGIN INSERT INTO revisions(entity_id,revision) VALUES (NEW.entity_id,NEW.expected_revision+1) ON CONFLICT(entity_id) DO UPDATE SET revision=excluded.revision; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS perfil_alumno AFTER INSERT ON users BEGIN INSERT OR IGNORE INTO profiles(user_id,role) VALUES (NEW.id,'alumno'); END;
