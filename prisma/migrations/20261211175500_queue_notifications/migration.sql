-- AlterTable
ALTER TABLE "waiting_list" ADD COLUMN "token" TEXT;
ALTER TABLE "waiting_list" ADD COLUMN "access_token" TEXT;
ALTER TABLE "waiting_list" ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "waiting_list" ADD COLUMN "notify_sms" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "waiting_list" ADD COLUMN "notify_whatsapp" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "waiting_list" ADD COLUMN "messaging_consent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "waiting_list" ADD COLUMN "link_active" BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX "waiting_list_token_key" ON "waiting_list"("token");
CREATE UNIQUE INDEX "waiting_list_access_token_key" ON "waiting_list"("access_token");
CREATE INDEX "waiting_list_status_priority_idx" ON "waiting_list"("status", "priority");

CREATE TABLE "queue_notifications" (
    "id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "detail" TEXT,
    "resend_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "queue_notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "queue_notifications_entry_id_event_channel_key" ON "queue_notifications"("entry_id", "event", "channel");
CREATE INDEX "queue_notifications_entry_id_idx" ON "queue_notifications"("entry_id");

ALTER TABLE "queue_notifications" ADD CONSTRAINT "queue_notifications_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "waiting_list"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
