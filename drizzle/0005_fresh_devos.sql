CREATE INDEX `associates_name` ON `associates` (`name`);--> statement-breakpoint
CREATE INDEX `associates_kind` ON `associates` (`kind`,`name`);--> statement-breakpoint
CREATE INDEX `level_requests_created` ON `level_requests` (`created_at`);--> statement-breakpoint
CREATE INDEX `prices_valid` ON `prices` (`valid_from`,`created_at`);--> statement-breakpoint
CREATE INDEX `proposals_status` ON `proposals` (`status`);--> statement-breakpoint
CREATE INDEX `workshops_sort` ON `workshops` (`sort`);