CREATE UNIQUE INDEX "project_devices_project_device_unique" ON "project_devices" USING btree ("project_id","device_id");
