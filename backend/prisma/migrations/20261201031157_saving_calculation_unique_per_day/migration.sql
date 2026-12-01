-- DropIndex
DROP INDEX "saving_calculations_goal_id_date_idx";

-- CreateIndex
CREATE UNIQUE INDEX "saving_calculations_goal_id_date_key" ON "saving_calculations"("goal_id", "date");

