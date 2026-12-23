/**
 * The townsfolk and what they say. Three of them stand in every town, each
 * with one kind of side quest. Their chatter is drawn per campaign from the
 * pools below, and the game rolls one of the drawn lines each time somebody
 * talks to them (`AddText`, weighted random texts).
 *
 * Lines are plain text with `{town}`, `{giver}`, `{act}`, `{boss}`, `{slain}`
 * and `{next}` filled in by the plan. First person, and no line promises
 * anything the campaign doesn't have. Bosses come in as "Commodore Sinkage"
 * or "the Shock Widow"; `fillLine` gives a name that opens a sentence its
 * capital.
 */

export type SideQuestKind = 'kill' | 'hunt' | 'find'

export const SIDE_QUEST_KINDS: readonly SideQuestKind[] = ['kill', 'hunt', 'find']

export interface FolkRole {
  kind: SideQuestKind
  /** "Hunter", in front of the drawn name */
  title: string
  /** body sheets under actors/npcs, the first free one is used */
  bodies: readonly string[]
  /** said after a finished job of theirs, until the act's boss falls */
  thanks: readonly string[]
}

export const FOLK_ROLES: readonly FolkRole[] = [
  {
    kind: 'kill',
    title: 'Hunter',
    bodies: ['_farmer_woman_1', '_coach_woman', '_farmer_man_1'],
    thanks: ['Fewer tracks round the walls this morning. That was you.', 'Clean work down there. I could not have done it better. Well, maybe.']
  },
  {
    kind: 'hunt',
    title: 'Warden',
    bodies: ['_smith_man_1', '_smith_woman_1', '_sailor_man_1'],
    thanks: ['You brought down the leader. The rest will scatter now.', 'I crossed a name off my list. First time in weeks I slept well.']
  },
  {
    kind: 'find',
    title: 'Peddler',
    bodies: ['_merchant_woman_1', '_merchant_man_1', '_man_old_1'],
    thanks: ['You found it! I had given up, truly.', 'I keep it under my pillow now. Nobody is taking it again.']
  }
]

export const FOLK_NAMES = ['Wren', 'Osric', 'Pim', 'Sable', 'Tilda', 'Garrick', 'Noor', 'Fenn', 'Marlo', 'Junia', 'Bastian', 'Odette', 'Perrin', 'Quill'] as const

/** Before any boss has fallen. */
export const CHATTER_START: readonly string[] = [
  'Welcome to {town}. Mind the hole. Everybody forgets the hole.',
  'I heard scratching under the floor last night. I put a chest on it.',
  '{giver} worries too much. Or just enough. Hard to say these days.',
  'They say {act} was sealed for a reason. Nobody remembers the reason.',
  'The well water is fine. Drink up before you go down.',
  'My grandfather went into {act} once. Came back with one boot and no story.',
  'If you meet {boss}, do not stop to talk.',
  'The last adventurers were very loud. Then very quiet.',
  'The Armorer has better stock the deeper you go. Funny how that works.',
  'I would come along, but somebody has to watch the hedges.',
  'You look stronger than the last lot. Please be stronger than the last lot.',
  'The waystone hums at night. I hum back.',
  'Never trust a cave with fresh footprints going one way.',
  'In {town} we bolt the doors, then bolt the bolts.',
  'A hero with full potions is a hero who comes home.',
  'If the minimap shows an arrow, follow the arrow. That is my whole wisdom.'
]

/** After an act's boss has fallen and another act lies ahead. */
export const CHATTER_AFTER_BOSS: readonly string[] = [
  '{slain}, dead! I made you a cake. Then I ate it. Sorry.',
  'You really beat {slain}? I told everyone I believed in you. Most of the time.',
  'The ground stopped shaking for a day. Now it shakes lower down.',
  '{next} is next, they say. Nobody here will even say the name out loud.',
  'The children play heroes now. They fight over who gets to be you.',
  'The way to {next} is open. I checked from very far away.',
  'With {slain} gone, the traders might come back. Might.',
  '{giver} smiled today. I have a witness.',
  'New stock at the Armory, I hear. Spend it all, you cannot take it down there.',
  'The cellar rats left town. What do they know about {next} that we do not?',
  'Somebody is already writing a song about {slain}. You come in at verse nine.',
  'Rest a little. {next} has waited this long.'
]

/** After the last boss. */
export const CHATTER_VICTORY: readonly string[] = [
  '{town} is safe! I have not bolted a door all day.',
  'They want to put up a statue of you. The nose is giving them trouble.',
  'So what does a hero do now? There is always the hedge.',
  '{slain} is gone for good. I keep saying it out loud.',
  'I slept through the night. I had forgotten what that is like.',
  'We are thinking of filling in the hole. Or charging for it.',
  'Stay as long as you like. The well is on us.',
  'Nobody will believe me when I say I knew you.'
]

/** A lost thing: a prop with no behaviour or collision of its own, and what its owner calls it. */
export interface LostThing {
  unit: string
  /** "my …" in the owner's mouth, "the …" in the quest log */
  name: string
}

export const LOST_THINGS: readonly LostThing[] = [
  { unit: 'doodads/generic/deco/book_magic.unit', name: 'family spellbook' },
  { unit: 'doodads/generic/deco/blacksmith_sword.unit', name: 'old short sword' },
  { unit: 'doodads/generic/deco/blacksmith_helmet.unit', name: 'lucky helmet' },
  { unit: 'doodads/generic/deco/blacksmith_dagger.unit', name: 'silver dagger' },
  { unit: 'doodads/generic/deco/metal_scale.unit', name: 'merchant scales' },
  { unit: 'doodads/generic/deco/potion_big_purple.unit', name: 'rare medicine' }
]

/** What a quest giver says per kind: the offer, and while it is under way. */
export const JOB_TEXTS: Readonly<Record<SideQuestKind, { offer: readonly string[]; active: readonly string[] }>> = {
  kill: {
    offer: [
      'The {plural} from {act} come closer every night. Thin them out for me: {count} should do.',
      'I counted tracks round {act}. Too many {plural}. Bring down {count} of them and I will pay.'
    ],
    active: ['Still too many {plural} out there. Any of them will do.', 'How goes the hunt? {count} {plural}, and the purse is yours.']
  },
  hunt: {
    offer: [
      'There is one mark left on my list: {leader}. Track it down in {act} and end it.',
      'Somebody leads the {plural} in {act}. Put down {leader}, and the rest lose heart.'
    ],
    active: ['Look for the marker in {act}. {leader} does not hide well.', 'Not dead yet, then. Be careful with {leader}.']
  },
  find: {
    offer: [
      'I lost my {thing} when I fled {act}. I will pay well to have it back.',
      'Raiders took my {thing} down into {act}. Could you look out for it?'
    ],
    active: ['No sign of my {thing} yet? It has to be somewhere in {act}.', 'Follow the marker in {act}. My {thing} must be there.']
  }
}

/** Fill a line's `{names}`; a name that opens a sentence gets its capital. */
export function fillLine(line: string, values: Readonly<Record<string, string>>): string {
  return line.replace(/(^|[.!?:] )?\{(\w+)\}/g, (_, before: string | undefined, name: string) => {
    const v = values[name]
    if (v === undefined) throw new Error(`no value for {${name}} in "${line}"`)
    const opens = before !== undefined && before !== ': '
    return `${before ?? ''}${opens ? v.charAt(0).toUpperCase() + v.slice(1) : v}`
  })
}
