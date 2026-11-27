	// Guide: always available (one Dialog entry at hour 0).
	// A dialog shows only the FIRST prompt whose conditionals pass, so the quests are chained:
	// the cave quest until it is finished, then the beetle quest.
	CreateDialog("hw2cg_pg_guide", ".hw2cg.pg.guide.name");

	AddQuestPrompt("hw2cg_pg_find_cave");
	AddConditional("<s>quest</s><s>not finished</s><s>hw2cg_pg_find_cave</s>");
	SetText(".hw2cg.pg.guide.cave.intro");
	SetActiveText(".hw2cg.pg.guide.cave.active");
	SetFinishedText(".hw2cg.pg.guide.cave.complete");
	SetAfterText(".hw2cg.pg.guide.cave.after");

	AddQuestPrompt("hw2cg_pg_beetles");
	SetText(".hw2cg.pg.guide.beetles.intro");
	SetActiveText(".hw2cg.pg.guide.beetles.active");
	SetFinishedText(".hw2cg.pg.guide.beetles.complete");
	SetAfterText(".hw2cg.pg.guide.beetles.after");

	// Main quest: completed by a flag the cave level sets on arrival.
	CreateQuest("hw2cg_pg_find_cave", ".hw2cg.pg.quest.cave.name", ".hw2cg.pg.quest.cave.detail");
	SetObjectiveDescription(".hw2cg.pg.quest.cave.objective");
	AddMissionFlag("hw2cg_pg_cave_reached", ".hw2cg.pg.quest.cave.mission");
	AddRewardExperience(2000);

	// Side quest: a plain kill mission.
	CreateQuest("hw2cg_pg_beetles", ".hw2cg.pg.quest.beetles.name", ".hw2cg.pg.quest.beetles.detail");
	SetObjectiveDescription(".hw2cg.pg.quest.beetles.objective");
	AddMissionKillEnemyUnit("actors/beasts/beetles/beetle_green.unit", 4);
	AddRewardGold(500);
