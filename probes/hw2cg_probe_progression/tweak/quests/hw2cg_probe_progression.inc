	// Trainer: one query prompt that jumps straight to master tier and hands out gold.
	CreateDialog("hw2cg_pp_trainer", ".hw2cg.pp.trainer.name");

	AddQueryPrompt();
	SetIcon("tier");
	SetText(".hw2cg.pp.trainer.offer");
	SetAcceptText(".hw2cg.pp.trainer.accept");
	AddRewardTierUpgrade("master");
	AddRewardGold(100000);
	SetDecline();
	SetDeclineText(".hw2cg.pp.trainer.decline");

	// Quartermaster: a quest whose START effects give gold and XP, then a kill mission.
	CreateDialog("hw2cg_pp_quartermaster", ".hw2cg.pp.qm.name");

	AddQuestPrompt("hw2cg_pp_kit");
	SetText(".hw2cg.pp.qm.intro");
	SetActiveText(".hw2cg.pp.qm.active");
	SetFinishedText(".hw2cg.pp.qm.complete");
	SetAfterText(".hw2cg.pp.qm.after");

	CreateQuest("hw2cg_pp_kit", ".hw2cg.pp.quest.name", ".hw2cg.pp.quest.detail");
	SetObjectiveDescription(".hw2cg.pp.quest.objective");
	AddStartGold(5000);
	AddStartExperience(1000);
	AddMissionKillEnemyUnit("actors/beasts/beetles/beetle_green.unit", 3);
	AddRewardExperience(5000);
