CREATE INDEX "payroll_people_company_id_document_id_index" ON "payroll_people" USING btree ("company_id","document_id");--> statement-breakpoint
CREATE INDEX "delivery_corrections_company_id_delivery_id_index" ON "delivery_corrections" USING btree ("company_id","delivery_id");--> statement-breakpoint
CREATE INDEX "delivery_items_company_id_delivery_id_index" ON "delivery_items" USING btree ("company_id","delivery_id");--> statement-breakpoint
CREATE INDEX "position_equipment_company_id_index" ON "position_equipment" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "gate_entries_company_id_person_id_index" ON "gate_entries" USING btree ("company_id","person_id");--> statement-breakpoint
CREATE INDEX "induction_corrections_company_id_attempt_id_index" ON "induction_corrections" USING btree ("company_id","attempt_id");--> statement-breakpoint
CREATE INDEX "person_courses_company_id_person_id_index" ON "person_courses" USING btree ("company_id","person_id");--> statement-breakpoint
CREATE INDEX "position_courses_company_id_index" ON "position_courses" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "order_items_company_id_order_id_index" ON "order_items" USING btree ("company_id","order_id");--> statement-breakpoint
CREATE INDEX "order_people_company_id_order_id_index" ON "order_people" USING btree ("company_id","order_id");--> statement-breakpoint
CREATE INDEX "replacements_company_id_person_id_index" ON "replacements" USING btree ("company_id","person_id");