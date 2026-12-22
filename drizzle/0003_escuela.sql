CREATE TABLE `associates` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`user_id` text,
	`archived_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `associates_user` ON `associates` (`user_id`);--> statement-breakpoint
CREATE TABLE `attendance` (
	`encounter_id` text NOT NULL,
	`enrollment_id` text NOT NULL,
	`value` text NOT NULL,
	PRIMARY KEY(`encounter_id`, `enrollment_id`),
	FOREIGN KEY (`encounter_id`) REFERENCES `encounters`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `attendance_enrollment` ON `attendance` (`enrollment_id`);--> statement-breakpoint
CREATE TABLE `attendance_adjustments` (
	`id` text PRIMARY KEY NOT NULL,
	`encounter_id` text NOT NULL,
	`enrollment_id` text NOT NULL,
	`value` text NOT NULL,
	`proposal_id` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`encounter_id`) REFERENCES `encounters`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `adjustments_enrollment` ON `attendance_adjustments` (`enrollment_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `adjustments_encounter` ON `attendance_adjustments` (`encounter_id`);--> statement-breakpoint
CREATE TABLE `certificate_voids` (
	`certificate_id` text PRIMARY KEY NOT NULL,
	`reason` text NOT NULL,
	`voided_by` text NOT NULL,
	`voided_at` text NOT NULL,
	FOREIGN KEY (`certificate_id`) REFERENCES `certificates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `certificates` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`enrollment_id` text NOT NULL,
	`snapshot` text NOT NULL,
	`issued_at` text NOT NULL,
	`issued_by` text NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `certificates_code` ON `certificates` (`code`);--> statement-breakpoint
CREATE INDEX `certificates_enrollment` ON `certificates` (`enrollment_id`);--> statement-breakpoint
CREATE INDEX `certificates_issued` ON `certificates` (`issued_at`);--> statement-breakpoint
CREATE TABLE `commands` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`actor` text NOT NULL,
	`at` text NOT NULL,
	`expected_revision` integer NOT NULL,
	`hash` text NOT NULL,
	`data` text NOT NULL,
	`status` text NOT NULL,
	`result` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `commands_at` ON `commands` (`at`);--> statement-breakpoint
CREATE INDEX `commands_entity` ON `commands` (`entity_id`);--> statement-breakpoint
CREATE TABLE `commission_teachers` (
	`commission_id` text NOT NULL,
	`associate_id` text NOT NULL,
	PRIMARY KEY(`commission_id`, `associate_id`),
	FOREIGN KEY (`commission_id`) REFERENCES `commissions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`associate_id`) REFERENCES `associates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `commission_teachers_assoc` ON `commission_teachers` (`associate_id`);--> statement-breakpoint
CREATE TABLE `commissions` (
	`id` text PRIMARY KEY NOT NULL,
	`workshop_id` text NOT NULL,
	`name` text NOT NULL,
	`start_date` text NOT NULL,
	`start_time` text NOT NULL,
	`capacity` integer NOT NULL,
	`rule` text NOT NULL,
	`closed_at` text,
	`closed_by` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`workshop_id`) REFERENCES `workshops`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `commissions_workshop` ON `commissions` (`workshop_id`);--> statement-breakpoint
CREATE INDEX `commissions_start` ON `commissions` (`start_date`);--> statement-breakpoint
CREATE TABLE `credit_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`enrollment_id` text NOT NULL,
	`amount` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `credit_notes_enrollment` ON `credit_notes` (`enrollment_id`);--> statement-breakpoint
CREATE INDEX `credit_notes_student` ON `credit_notes` (`student_id`);--> statement-breakpoint
CREATE TABLE `deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`enrollment_id` text NOT NULL,
	`attempt` integer NOT NULL,
	`link` text NOT NULL,
	`delivered_at` text NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `deliveries_attempt` ON `deliveries` (`enrollment_id`,`attempt`);--> statement-breakpoint
CREATE TABLE `encounter_teachers` (
	`encounter_id` text NOT NULL,
	`associate_id` text NOT NULL,
	PRIMARY KEY(`encounter_id`, `associate_id`),
	FOREIGN KEY (`encounter_id`) REFERENCES `encounters`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`associate_id`) REFERENCES `associates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `encounter_teachers_assoc` ON `encounter_teachers` (`associate_id`);--> statement-breakpoint
CREATE TABLE `encounters` (
	`id` text PRIMARY KEY NOT NULL,
	`commission_id` text NOT NULL,
	`number` integer NOT NULL,
	`module` text NOT NULL,
	`starts_at` text NOT NULL,
	`duration_min` integer NOT NULL,
	`status` text DEFAULT 'programado' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`closed_at` text,
	FOREIGN KEY (`commission_id`) REFERENCES `commissions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `encounters_commission` ON `encounters` (`commission_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `encounters_status` ON `encounters` (`status`,`starts_at`);--> statement-breakpoint
CREATE TABLE `enrollments` (
	`id` text PRIMARY KEY NOT NULL,
	`commission_id` text NOT NULL,
	`student_id` text NOT NULL,
	`status` text NOT NULL,
	`plan` text NOT NULL,
	`list_price` integer NOT NULL,
	`deadline` text,
	`created_at` text NOT NULL,
	`ended_at` text,
	FOREIGN KEY (`commission_id`) REFERENCES `commissions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_active` ON `enrollments` (`commission_id`,`student_id`) WHERE status not in ('vencida','baja','cancelada');--> statement-breakpoint
CREATE INDEX `enrollments_commission` ON `enrollments` (`commission_id`,`status`);--> statement-breakpoint
CREATE INDEX `enrollments_student` ON `enrollments` (`student_id`);--> statement-breakpoint
CREATE INDEX `enrollments_status` ON `enrollments` (`status`,`deadline`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`command_id` text NOT NULL,
	`entity_id` text NOT NULL,
	`revision` integer NOT NULL,
	`prev_state` text NOT NULL,
	`new_state` text NOT NULL,
	`effect` text NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`at` text NOT NULL,
	FOREIGN KEY (`command_id`) REFERENCES `commands`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_revision` ON `events` (`entity_id`,`revision`);--> statement-breakpoint
CREATE INDEX `events_command` ON `events` (`command_id`);--> statement-breakpoint
CREATE TABLE `flags` (
	`id` text PRIMARY KEY NOT NULL,
	`value` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `grades` (
	`delivery_id` text PRIMARY KEY NOT NULL,
	`result` text NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`redo_until` text,
	`graded_by` text NOT NULL,
	`graded_at` text NOT NULL,
	FOREIGN KEY (`delivery_id`) REFERENCES `deliveries`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `installments` (
	`id` text PRIMARY KEY NOT NULL,
	`enrollment_id` text NOT NULL,
	`number` integer NOT NULL,
	`due_date` text NOT NULL,
	`amount` integer NOT NULL,
	`annulled_at` text,
	`annul_reason` text,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `installments_number` ON `installments` (`enrollment_id`,`number`);--> statement-breakpoint
CREATE INDEX `installments_due` ON `installments` (`due_date`);--> statement-breakpoint
CREATE TABLE `level_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`kind` text NOT NULL,
	`detail` text NOT NULL,
	`status` text DEFAULT 'pendiente' NOT NULL,
	`created_at` text NOT NULL,
	`decided_by` text,
	`decided_at` text,
	`reason` text,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `level_requests_student` ON `level_requests` (`student_id`);--> statement-breakpoint
CREATE INDEX `level_requests_status` ON `level_requests` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `payment_voids` (
	`payment_id` text PRIMARY KEY NOT NULL,
	`reason` text NOT NULL,
	`voided_by` text NOT NULL,
	`voided_at` text NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`receipt` integer NOT NULL,
	`enrollment_id` text NOT NULL,
	`installment_id` text NOT NULL,
	`student_id` text NOT NULL,
	`base` integer NOT NULL,
	`discount` integer NOT NULL,
	`surcharge` integer NOT NULL,
	`amount` integer NOT NULL,
	`method` text NOT NULL,
	`paid_on` text NOT NULL,
	`created_at` text NOT NULL,
	`created_by` text NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`installment_id`) REFERENCES `installments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_receipt` ON `payments` (`receipt`);--> statement-breakpoint
CREATE INDEX `payments_enrollment` ON `payments` (`enrollment_id`);--> statement-breakpoint
CREATE INDEX `payments_installment` ON `payments` (`installment_id`);--> statement-breakpoint
CREATE INDEX `payments_student` ON `payments` (`student_id`);--> statement-breakpoint
CREATE INDEX `payments_date` ON `payments` (`paid_on`,`receipt`);--> statement-breakpoint
CREATE TABLE `prices` (
	`id` text PRIMARY KEY NOT NULL,
	`workshop_id` text NOT NULL,
	`valid_from` text NOT NULL,
	`total` integer NOT NULL,
	`installments` integer NOT NULL,
	`installment_amount` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`workshop_id`) REFERENCES `workshops`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `prices_workshop` ON `prices` (`workshop_id`,`valid_from`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`role` text DEFAULT 'alumno' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `proposals` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_id` text NOT NULL,
	`enrollment_id` text NOT NULL,
	`base_revision` integer NOT NULL,
	`value` text NOT NULL,
	`reason` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`status` text DEFAULT 'pendiente' NOT NULL,
	`decided_by` text,
	`decided_at` text,
	`decision_reason` text,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `proposals_created` ON `proposals` (`created_at`);--> statement-breakpoint
CREATE INDEX `proposals_enrollment` ON `proposals` (`enrollment_id`);--> statement-breakpoint
CREATE TABLE `reservations` (
	`id` text PRIMARY KEY NOT NULL,
	`screening_id` text NOT NULL,
	`student_id` text NOT NULL,
	`created_at` text NOT NULL,
	`cancelled_at` text,
	`attended` integer,
	FOREIGN KEY (`screening_id`) REFERENCES `screenings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reservations_one` ON `reservations` (`screening_id`,`student_id`) WHERE cancelled_at is null;--> statement-breakpoint
CREATE INDEX `reservations_screening` ON `reservations` (`screening_id`);--> statement-breakpoint
CREATE INDEX `reservations_student` ON `reservations` (`student_id`);--> statement-breakpoint
CREATE TABLE `revisions` (
	`entity_id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scholarships` (
	`enrollment_id` text PRIMARY KEY NOT NULL,
	`commission_id` text NOT NULL,
	`percent` integer NOT NULL,
	`reason` text NOT NULL,
	`granted_by` text NOT NULL,
	`granted_at` text NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`commission_id`) REFERENCES `commissions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `scholarships_commission` ON `scholarships` (`commission_id`);--> statement-breakpoint
CREATE TABLE `screenings` (
	`id` text PRIMARY KEY NOT NULL,
	`season` text NOT NULL,
	`starts_at` text NOT NULL,
	`title` text NOT NULL,
	`capacity` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `screenings_start` ON `screenings` (`starts_at`);--> statement-breakpoint
CREATE TABLE `students` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`name` text NOT NULL,
	`doc` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `students_user` ON `students` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `students_doc` ON `students` (`doc`);--> statement-breakpoint
CREATE INDEX `students_name` ON `students` (`name`);--> statement-breakpoint
CREATE TABLE `waitlist` (
	`id` text PRIMARY KEY NOT NULL,
	`commission_id` text NOT NULL,
	`student_id` text NOT NULL,
	`plan` text NOT NULL,
	`status` text DEFAULT 'esperando' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`commission_id`) REFERENCES `commissions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `waitlist_active` ON `waitlist` (`commission_id`,`student_id`) WHERE status = 'esperando';--> statement-breakpoint
CREATE INDEX `waitlist_commission` ON `waitlist` (`commission_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `waitlist_student` ON `waitlist` (`student_id`);--> statement-breakpoint
CREATE TABLE `workshops` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`level` integer,
	`modality` text NOT NULL,
	`schedule_text` text NOT NULL,
	`description` text NOT NULL,
	`meetings` integer NOT NULL,
	`duration_min` integer NOT NULL,
	`modules` text NOT NULL,
	`image` text DEFAULT '' NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL
);
