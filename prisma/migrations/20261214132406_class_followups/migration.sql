-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "finalizeReminderAt" TIMESTAMP(3),
ADD COLUMN     "minSeatsAlertAt" TIMESTAMP(3);
