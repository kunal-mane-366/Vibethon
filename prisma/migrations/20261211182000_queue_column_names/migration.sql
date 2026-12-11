-- Existing SeatFlow columns use the Prisma field names. Align queue columns with that pattern.
ALTER TABLE "waiting_list" RENAME COLUMN "access_token" TO "accessToken";
ALTER TABLE "waiting_list" RENAME COLUMN "notify_sms" TO "notifySms";
ALTER TABLE "waiting_list" RENAME COLUMN "notify_whatsapp" TO "notifyWhatsapp";
ALTER TABLE "waiting_list" RENAME COLUMN "messaging_consent" TO "messagingConsent";
ALTER TABLE "waiting_list" RENAME COLUMN "link_active" TO "linkActive";

ALTER TABLE "queue_notifications" RENAME COLUMN "entry_id" TO "entryId";
ALTER TABLE "queue_notifications" RENAME COLUMN "resend_count" TO "resendCount";
ALTER TABLE "queue_notifications" RENAME COLUMN "created_at" TO "createdAt";
ALTER TABLE "queue_notifications" RENAME COLUMN "updated_at" TO "updatedAt";
