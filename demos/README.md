Hammerwatch 2: three generated campaigns
========================================

INSTALL (the host, once)
1. Start Steam and log in. Close Hammerwatch 2.
2. Unzip this folder anywhere. It needs Node.js (https://nodejs.org).
3. Double-click INSTALL.cmd. It finds your game, builds the towns and the XP
   boost from your own game files, and packs each campaign with PACKAGER.exe.
   One campaign only:    INSTALL.cmd fire
   Game not found:       INSTALL.cmd --hw2 "D:\path\to\Hammerwatch 2"
4. Start the game and pick a campaign by its name in the scenario list.

THE FRIENDS
Everybody needs the same build. Send them your packed files from
Hammerwatch 2\scenarios\ (hw2cg_194.hsc, hw2cg_221.hsc, hw2cg_352.hsc)
to put in the same folder of theirs.

THE CAMPAIGNS (8 players at most, up to 3 side quests per act)

The Long Road #194: the regular one. Start here.
  4 acts, 12 floors, XP x6, from level 1. Shipwreck start, the town is
  Haart's Landing. Bosses: Sinkage, Shock Widow, Judge, Doombringer.

Town on Fire #221: total war.
  4 acts, 8 floors, XP x5. Start at level 10, adept, with rare gear and 5,000
  gold. Prison escape into a burning Scalem, raided in every act. Three bosses
  per arena, kingdom soldiers on your side. Archibald's legion at the end.

Lords of the Sands #352: big open zones.
  3 acts, 6 floors, XP x8. Start at level 8, adept, with uncommon gear and
  3,000 gold. Desert start, Aventurine, then a new town for each act. Two
  bosses per arena, Blight at the end.

BEFORE THE EVENING (alone)
INSTALL-with-boss-kill-statue.cmd installs the same campaigns with a statue in
each arena that kills the bosses, to run through quickly. Run INSTALL.cmd again
afterwards for the real ones. Characters do not carry over between the two.

IF SOMETHING IS WRONG
A bad town: change "town" in campaigns\*.txt to camp (played, works), install again.
Slow in the arenas: set totalWar = false. A crash: keep the newest file in the
game's logs folder.
