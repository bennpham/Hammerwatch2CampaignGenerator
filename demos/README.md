Hammerwatch 2: three generated campaigns
========================================

INSTALL (the host, once)
1. Start Steam and log in. Close Hammerwatch 2.
2. Unzip this folder anywhere. It needs Node.js (https://nodejs.org).
3. Double-click INSTALL.cmd. It finds your game, builds the towns, the XP
   boost and the tougher enemies from your own game files, and packs each
   campaign with PACKAGER.exe.
   One campaign only:    INSTALL.cmd fire
   Game not found:       INSTALL.cmd --hw2 "D:\path\to\Hammerwatch 2"
4. Start the game and pick a campaign by its name in the scenario list.

THE FRIENDS
Everybody needs the same build. Send them your packed files from
Hammerwatch 2\scenarios\ (hw2cg_194.hsc, hw2cg_636.hsc, hw2cg_354.hsc)
to put in the same folder of theirs.

THE CAMPAIGNS (8 players at most, up to 3 side quests per act)

The Long Road #194: the regular one. Start here.
  4 acts, 12 floors, XP x6, from level 1. Shipwreck start, the town is
  Haart's Landing. Bosses: Sinkage, Shock Widow, Judge, Doombringer.

Town on Fire #636: total war, for maxed characters.
  4 acts, 8 floors. You are level 50 and master, but exiled and locked up with
  nothing. Break out of the prison (weaker enemies there) and come home to a
  burning Scalem. Your epic gear and 100,000 gold are hidden in three places in
  town: follow the markers. When you have all three, the first raid comes.
  From then on every enemy is of the last tier, health x1.5 throughout. Three
  bosses per arena, kingdom soldiers on your side. Archibald's legion at the end.

Lords of the Sands #354: big open zones.
  3 acts, 6 floors, XP x8. Start at level 8, adept, with uncommon gear and
  3,000 gold. Thieves on the desert road and in act 1, and each
  act has one or two other enemy groups mixed in. Aventurine, then a new town
  for each act. Two bosses per arena, Blight at the end.

BEFORE THE EVENING (alone)
INSTALL-with-boss-kill-statue.cmd installs the same campaigns with a statue in
each arena that kills the bosses, to run through quickly. Run INSTALL.cmd again
afterwards for the real ones. Characters do not carry over between the two.

IF SOMETHING IS WRONG
A bad town: change "town" in campaigns\*.txt to camp (played, works), install again.
Slow in the arenas: set totalWar = false. A crash: keep the newest file in the
game's logs folder.
