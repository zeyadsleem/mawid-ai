DROP INDEX `clients_business_phone_idx`;--> statement-breakpoint
ALTER TABLE `clients` ADD `phone_normalized` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `clients_business_phone_normalized_idx` ON `clients` (`business_id`,`phone_normalized`);--> statement-breakpoint
ALTER TABLE `appointments` ADD `idempotency_key` text;--> statement-breakpoint
ALTER TABLE `appointments` ADD `idempotency_fingerprint` text;--> statement-breakpoint
CREATE UNIQUE INDEX `appointments_business_idempotency_idx` ON `appointments` (`business_id`,`idempotency_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `working_hours_business_day_idx` ON `working_hours` (`business_id`,`day_of_week`) WHERE "working_hours"."staff_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `working_hours_staff_day_idx` ON `working_hours` (`business_id`,`staff_id`,`day_of_week`) WHERE "working_hours"."staff_id" IS NOT NULL;