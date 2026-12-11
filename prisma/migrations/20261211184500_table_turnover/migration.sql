ALTER TABLE "reservations" ADD COLUMN "seatedAt" TIMESTAMP(3);
ALTER TABLE "reservations" ADD COLUMN "expectedReleaseAt" TIMESTAMP(3);
ALTER TABLE "reservations" ADD COLUMN "actualReleasedAt" TIMESTAMP(3);
ALTER TABLE "reservations" ADD COLUMN "diningDurationMinutes" INTEGER;

CREATE TABLE "table_turnovers" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "seatedAt" TIMESTAMP(3) NOT NULL,
    "expectedReleaseAt" TIMESTAMP(3) NOT NULL,
    "actualReleasedAt" TIMESTAMP(3),
    "diningDurationMinutes" INTEGER NOT NULL,
    "alert15At" TIMESTAMP(3),
    "alert5At" TIMESTAMP(3),
    "alertReachedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "table_turnovers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "table_turnovers_reservationId_key" ON "table_turnovers"("reservationId");
CREATE INDEX "table_turnovers_tableId_idx" ON "table_turnovers"("tableId");

ALTER TABLE "table_turnovers" ADD CONSTRAINT "table_turnovers_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "table_turnovers" ADD CONSTRAINT "table_turnovers_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "restaurant_tables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "app_settings" ("key", "value")
VALUES ('diningDurationMinutes', '50')
ON CONFLICT ("key") DO NOTHING;
