ALTER TABLE "game_rooms" ADD CONSTRAINT "game_rooms_competitive_kind_check"
  CHECK ("kind" IN ('PUBLIC_CASUAL','PRIVATE_CASUAL','FRIENDS_ONLY','RANKED','TOURNAMENT','COMMUNITY','DATING_GAME','TRAINING','BATTLE'))
  NOT VALID;
ALTER TABLE "game_rooms" VALIDATE CONSTRAINT "game_rooms_competitive_kind_check";
ALTER TABLE "game_rooms" DROP CONSTRAINT "game_rooms_kind_check";
