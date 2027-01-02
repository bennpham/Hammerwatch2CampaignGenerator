import type { CampaignParameters, Choice, ListOption } from '../generator'
import type { InitialState } from '../shared/ipc'

type Params = CampaignParameters
/** the options whose value is of a kind */
type KeyOf<T> = { [K in keyof Params]: Params[K] extends T ? K : never }[keyof Params]
type Options = ReadonlyArray<readonly [value: string, label: string]>

const TIERS: Options = [
  ['apprentice', 'Apprentice'],
  ['adept', 'Adept'],
  ['expert', 'Expert'],
  ['master', 'Master']
]

export interface SheetProps {
  init: InitialState
  params: Params
  onChange: (next: Params) => void
}

/** Every campaign option, grouped as in DESIGN.md. A test checks that none is missing. */
export function ParameterSheet({ init, params, onChange }: SheetProps): React.JSX.Element {
  const set = (patch: Partial<Params>): void => onChange({ ...params, ...patch })

  const number = (key: KeyOf<number>, label: string, hint = '', step = 1): React.JSX.Element => {
    const [min, max] = key === 'xpMultiplier' || key === 'enemyHealth' || key === 'enemyCount' ? init.multipliers[key] : init.limits[key]
    return (
      <label data-option={key}>
        <span>
          {label} {hint !== '' && <span className="muted">({hint})</span>}
        </span>
        <input type="number" min={min} max={max} step={step} value={params[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} />
      </label>
    )
  }
  const select = (key: KeyOf<string>, label: string, options: Options): React.JSX.Element => (
    <label data-option={key}>
      {label}
      <select value={params[key]} onChange={(e) => set({ [key]: e.target.value })}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
  const check = (key: KeyOf<boolean>, label: string, disabled = false): React.JSX.Element => (
    <label className="check" data-option={key}>
      <input type="checkbox" checked={params[key]} disabled={disabled} onChange={(e) => set({ [key]: e.target.checked })} />
      {label}
    </label>
  )
  /** ticks for a list option; an empty list means all but the extra ones, so those ticked are stored as empty, and the last one can't be unticked */
  const chips = (key: ListOption, label: string): React.JSX.Element => {
    const ids = (some: readonly Choice[]): string[] => some.map((c) => c.id)
    const all = ids(init.choices[key])
    const usual = init.choices[key].filter((c) => c.extra !== true)
    const extra = init.choices[key].filter((c) => c.extra === true)
    const on = params[key].length === 0 ? ids(usual) : params[key]
    const toggle = (id: string): void => {
      const next = all.filter((x) => (x === id ? !on.includes(x) : on.includes(x)))
      if (next.length > 0) set({ [key]: next.join() === ids(usual).join() ? [] : next })
    }
    const ticks = (some: readonly Choice[]): React.JSX.Element => (
      <div className="chips">
        {some.map((c) => (
          <label key={c.id} className="check">
            <input type="checkbox" checked={on.includes(c.id)} onChange={() => toggle(c.id)} />
            {c.label}
          </label>
        ))}
      </div>
    )
    const quick = (text: string, to: string[]): React.JSX.Element => (
      <button type="button" className="link" disabled={to.join() === params[key].join()} onClick={() => set({ [key]: to })}>
        {text}
      </button>
    )
    return (
      <fieldset data-option={key}>
        <legend>
          {label}{' '}
          {extra.length === 0 ? (
            quick('all', [])
          ) : (
            <>
              {quick('classic', [])} {quick('new', ids(extra))} {quick('all', all)}
            </>
          )}
        </legend>
        {ticks(usual)}
        {extra.length > 0 && ticks(extra)}
      </fieldset>
    )
  }

  const { endgame, defaults } = init
  const endgameKeys = Object.keys(endgame) as Array<keyof typeof endgame>
  const endgameOn = endgameKeys.every((k) => params[k] === endgame[k])
  const plainStart = Object.fromEntries(endgameKeys.map((k) => [k, defaults[k]]))

  return (
    <>
      <section className="card">
        <h2>Campaign</h2>
        <div className="grid">
          <label data-option="name">
            Name
            <input value={params.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          {number('maxPlayers', 'Max players')}
          {select('start', 'Start', [
            ['random', 'Random'],
            ['road', 'The road into town'],
            ['beach', 'Shipwrecked on a beach'],
            ['escape', 'Prison escape'],
            ['desert', 'Lost in the desert']
          ])}
          {select('route', 'Story', [
            ['random', 'Drawn from the seed'],
            ['hw2', 'The official HW2 story']
          ])}
          {number('acts', 'Acts')}
          {number('floorsPerAct', 'Floors per act')}
          {number('checkpointEvery', 'Checkpoint every', 'floors')}
        </div>
        {params.route === 'hw2' && <p className="muted small">The official story sets each act's look, enemies, outdoor biome and boss, so those lists below don't count. It has 9 acts; fewer leave some out.</p>}
        {check('checkpointBeforeBoss', 'Checkpoint on the floor before each boss')}
        {check('freshFloors', 'Fresh floors: going down brings enemies and loot back')}
        {check('persistentCharacters', 'Persistent characters')}
        <p className="muted small">On: characters carry over between saves of this campaign (not from the official campaign). Off: every save starts with a fresh character.</p>
        {check('victorySlides', 'Story screens: one at the start, two before the victory window')}
      </section>

      <section className="card">
        <h2>Towns</h2>
        <div className="grid">
          {select('town', 'Town look', [
            ['random', 'Random'],
            ['haarts', "Haart's Landing"],
            ['scalem', 'Scalem'],
            ['aventurine', 'Aventurine'],
            ['camp', 'The forest camp'],
            ['square', 'Plain square (fallback)']
          ])}
          {select('hub', 'Hub', [
            ['single', 'One town with a waystone'],
            ['acts', 'A small town for each later act']
          ])}
          <label data-option="sideQuests">
            Side quests
            <select
              value={params.sideQuests}
              onChange={(e) => {
                const sideQuests = e.target.value as Params['sideQuests']
                // the quest shops open by doing side quests
                set({ sideQuests, questShops: params.questShops && sideQuests !== 'none' })
              }}
            >
              <option value="none">None</option>
              <option value="few">Few (one per act)</option>
              <option value="some">Some (up to three per act)</option>
            </select>
          </label>
        </div>
        {check('questShops', 'Quest shops: the townsfolk sell once you have done a job for them', params.sideQuests === 'none')}
        {check('trainer', 'Trainer: a higher tier early, or your skill points back, for gold')}
        <p className="muted small">An official town takes its scenery from your own Hammerwatch 2 folder when you install or export.</p>
      </section>

      <section className="card">
        <h2>World</h2>
        <div className="grid">
          {select('zoneSize', 'Outdoor zone size', [
            ['small', 'Small'],
            ['medium', 'Medium, with side trails'],
            ['large', 'Large, with more of them']
          ])}
          {select('lootAmount', 'Loot on the floors', [
            ['low', 'Low'],
            ['normal', 'Normal'],
            ['high', 'High']
          ])}
          {select('dayNight', 'Day and night', [
            ['cosmetic', 'The light changes'],
            ['off', 'Always day']
          ])}
        </div>
        {check('actZones', "Outdoor zones: an outdoor area before each act's floors")}
        {check('openWorld', 'Open world: wide land with no trail, where you look for the way down yourself', !params.actZones)}
        {chips('themes', 'Act looks')}
        {chips('biomes', 'Outdoor biomes')}
      </section>

      <section className="card">
        <h2>Enemies and bosses</h2>
        <div className="grid">
          {select('firstActTier', "First act's enemies", [['start', 'Match the start tier'], ...TIERS])}
          {number('bossesPerArena', 'Bosses per arena', 'strong starts')}
          {number('enemyHealth', 'Enemy health ×', 'bosses too', 0.25)}
          {number('enemyCount', 'Enemies per pack ×', 'outdoors and below', 0.25)}
        </div>
        <p className="muted small">The game already gives enemies more health for every extra player; this comes on top. Like the XP multiplier, it patches the game&apos;s scripts from your own folder, for this campaign only.</p>
        {check('mixedEnemies', 'Mixed enemies: one or two other groups among the packs of each act')}
        {check('totalWar', 'Total war: everyone fights everyone, with the kingdom on your side')}
        {check('burningTown', 'Burning town: houses on fire, and a raid on the town in every act')}
        {chips('races', 'Enemy races')}
        <p className="muted small">An act only draws from its own tier. A tier with nothing ticked uses all of its races.</p>
        {chips('bosses', 'Act bosses')}
        <p className="muted small">Weakest first across the acts; the strongest one you tick is the final boss.</p>
      </section>

      <section className="card">
        <h2>Progression</h2>
        <p className="muted small">Characters never carry over from other campaigns, so every campaign starts at level 1. These make it gentler.</p>
        <div className="grid">
          {number('xpMultiplier', 'XP multiplier', 'kills and quests', 0.5)}
          {number('startLevel', 'Start level')}
          {select('startTier', 'Start tier', TIERS)}
          {select('startGear', 'Start gear', [
            ['none', 'None'],
            ['common', 'Common'],
            ['uncommon', 'Uncommon'],
            ['rare', 'Rare'],
            ['epic', 'Epic'],
            ['legendary', 'Legendary']
          ])}
          {number('startGold', 'Start gold', '', 1000)}
        </div>
        {check('exile', 'Exiled: you start with nothing, and find your start gear and gold hidden in town')}
        {check('tierUps', "Tier-ups: the town and each act boss raise you to the next act's tier")}
        <label className="check strong">
          <input type="checkbox" checked={endgameOn} onChange={(e) => set(e.target.checked ? endgame : plainStart)} />
          Endgame start
        </label>
        <p className="muted small">
          Level {endgame.startLevel}, {endgame.startTier} tier, {endgame.startGold.toLocaleString('en')} gold, {endgame.startGear} gear: go shopping, then go for the final boss. Start options are given once to each new
          character. An XP multiplier other than 1 patches the game&apos;s <code>Player.as</code> from your Hammerwatch 2 folder when you install or export.
        </p>
        {check('debugTools', 'Testing aid: a statue in each arena that kills the boss')}
      </section>
    </>
  )
}
