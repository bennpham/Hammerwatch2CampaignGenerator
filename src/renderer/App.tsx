import { useEffect, useState } from 'react'
import type { CampaignParameters } from '../generator'
import type { ActionResult, AppSettings, GenerateResponse, InitialState } from '../shared/ipc'

/** M1 sheet: the few options M1 has. The full parameter sheet is M6 (docs/ROADMAP.md). */
export function App(): React.JSX.Element {
  const [init, setInit] = useState<InitialState | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [params, setParams] = useState<CampaignParameters | null>(null)
  const [seed, setSeed] = useState('')
  const [result, setResult] = useState<GenerateResponse | null>(null)
  const [message, setMessage] = useState<ActionResult | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    window.api.getInitialState().then((s) => {
      setInit(s)
      setSettings(s.settings)
      setParams(s.defaults)
    })
  }, [])

  if (init === null || settings === null || params === null) return <main className="app">Loading…</main>

  const set = <K extends keyof CampaignParameters>(key: K, value: CampaignParameters[K]): void => {
    setParams({ ...params, [key]: value })
    setResult(null)
  }
  const saveSettings = (next: AppSettings): void => {
    setSettings(next)
    void window.api.saveSettings(next)
  }
  const run = async (action: () => Promise<ActionResult>): Promise<void> => {
    setBusy(true)
    try {
      setMessage(await action())
    } finally {
      setBusy(false)
    }
  }
  const generate = async (): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      const r = await window.api.generate(params, seed.trim() === '' ? undefined : Number(seed))
      setResult(r)
      if (r.ok) setSeed(String(r.seed))
    } finally {
      setBusy(false)
    }
  }
  const generated = result?.ok === true
  const endgameOn = (Object.keys(init.endgame) as Array<keyof typeof init.endgame>).every((k) => params[k] === init.endgame[k])

  return (
    <main className="app">
      <header>
        <h1>Hammerwatch 2 Campaign Generator</h1>
        <p className="muted">A start, a town, an act of cave floors, a boss arena, and victory.</p>
      </header>

      <section className="card">
        <h2>Hammerwatch 2</h2>
        <div className="row">
          <input
            className="grow"
            value={settings.hammerwatchPath}
            placeholder="…/steamapps/common/Hammerwatch 2"
            onChange={(e) => saveSettings({ ...settings, hammerwatchPath: e.target.value })}
          />
          <button
            onClick={async () => {
              const p = await window.api.pickHammerwatchPath()
              if (p !== null) saveSettings({ ...settings, hammerwatchPath: p })
            }}
          >
            Browse…
          </button>
        </div>
        <label className="check">
          <input type="checkbox" checked={settings.keepSource} onChange={(e) => saveSettings({ ...settings, keepSource: e.target.checked })} />
          Keep the unpacked source after installing (in <code>generated_sources/</code>)
        </label>
      </section>

      <section className="card">
        <h2>Campaign</h2>
        <div className="grid">
          <label>
            Name
            <input value={params.name} onChange={(e) => set('name', e.target.value)} />
          </label>
          <label>
            Seed <span className="muted">(blank = random)</span>
            <input value={seed} inputMode="numeric" onChange={(e) => setSeed(e.target.value.replace(/[^0-9]/g, ''))} />
          </label>
          <label>
            Start
            <select value={params.start} onChange={(e) => set('start', e.target.value as CampaignParameters['start'])}>
              <option value="random">Random</option>
              <option value="road">The road into town</option>
              <option value="beach">Shipwrecked on a beach</option>
              <option value="escape">Prison escape</option>
              <option value="desert">Lost in the desert</option>
            </select>
          </label>
          <label>
            Act look
            <select value={params.theme} onChange={(e) => set('theme', e.target.value)}>
              <option value="random">Random</option>
              {init.themes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Side quests
            <select value={params.sideQuests} onChange={(e) => set('sideQuests', e.target.value as CampaignParameters['sideQuests'])}>
              <option value="none">None</option>
              <option value="few">Few (one per act)</option>
              <option value="some">Some (up to three per act)</option>
            </select>
          </label>
          <label>
            Acts
            <input type="number" min={1} max={8} value={params.acts} onChange={(e) => set('acts', Number(e.target.value))} />
          </label>
          <label>
            Floors per act
            <input type="number" min={1} max={5} value={params.floorsPerAct} onChange={(e) => set('floorsPerAct', Number(e.target.value))} />
          </label>
          <label>
            Checkpoint every <span className="muted">(floors)</span>
            <input type="number" min={1} max={6} value={params.checkpointEvery} onChange={(e) => set('checkpointEvery', Number(e.target.value))} />
          </label>
          <label>
            Max players
            <input type="number" min={1} max={16} value={params.maxPlayers} onChange={(e) => set('maxPlayers', Number(e.target.value))} />
          </label>
        </div>
        <label className="check strong">
          <input type="checkbox" checked={params.persistentCharacters} onChange={(e) => set('persistentCharacters', e.target.checked)} />
          Persistent characters
        </label>
        <p className="muted small">On: characters carry over between saves of this campaign (not from the official campaign). Off: every save starts with a fresh character.</p>
        <label className="check">
          <input type="checkbox" checked={params.checkpointBeforeBoss} onChange={(e) => set('checkpointBeforeBoss', e.target.checked)} />
          Checkpoint on the floor before each boss
        </label>
        <label className="check">
          <input type="checkbox" checked={params.actZones} onChange={(e) => set('actZones', e.target.checked)} />
          Outdoor zones: an outdoor area before each act's floors
        </label>
        <label className="check">
          <input type="checkbox" checked={params.tierUps} onChange={(e) => set('tierUps', e.target.checked)} />
          Tier-ups: the town and each act boss raise you to the next act's tier
        </label>
        <label className="check">
          <input type="checkbox" checked={params.freshFloors} onChange={(e) => set('freshFloors', e.target.checked)} />
          Fresh floors: going down brings enemies and loot back
        </label>
      </section>

      <section className="card">
        <h2>Progression</h2>
        <p className="muted small">Characters never carry over from other campaigns, so every campaign starts at level 1. These make it gentler.</p>
        <div className="grid">
          <label>
            XP multiplier <span className="muted">(kill XP; quest XP too)</span>
            <select value={params.xpMultiplier} onChange={(e) => set('xpMultiplier', Number(e.target.value))}>
              {[1, 1.5, 2, 3, 5, 10].map((x) => (
                <option key={x} value={x}>
                  ×{x}
                </option>
              ))}
            </select>
          </label>
          <label>
            Start level
            <input type="number" min={1} max={50} value={params.startLevel} onChange={(e) => set('startLevel', Number(e.target.value))} />
          </label>
          <label>
            Start tier
            <select value={params.startTier} onChange={(e) => set('startTier', e.target.value as CampaignParameters['startTier'])}>
              {['apprentice', 'adept', 'expert', 'master'].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Start gear
            <select value={params.startGear} onChange={(e) => set('startGear', e.target.value as CampaignParameters['startGear'])}>
              <option value="none">None</option>
              {['common', 'uncommon', 'rare', 'epic', 'legendary'].map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          </label>
          <label>
            First act's enemies
            <select value={params.firstActTier} onChange={(e) => set('firstActTier', e.target.value as CampaignParameters['firstActTier'])}>
              <option value="start">Match the start tier</option>
              {['apprentice', 'adept', 'expert', 'master'].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Start gold
            <input type="number" min={0} max={1000000} step={1000} value={params.startGold} onChange={(e) => set('startGold', Number(e.target.value))} />
          </label>
        </div>
        <label className="check strong">
          <input
            type="checkbox"
            checked={endgameOn}
            onChange={(e) => {
              setParams({ ...params, ...(e.target.checked ? init.endgame : { startLevel: init.defaults.startLevel, startTier: init.defaults.startTier, startGold: init.defaults.startGold, startGear: init.defaults.startGear }) })
              setResult(null)
            }}
          />
          Endgame start
        </label>
        <p className="muted small">
          Level {init.endgame.startLevel}, {init.endgame.startTier} tier, {init.endgame.startGold.toLocaleString()} gold, {init.endgame.startGear} gear: go shopping, then go for the final boss. Start options are given once to
          each new character. An XP multiplier other than ×1 patches the game's <code>Player.as</code> from your Hammerwatch 2 folder when you install or export.
        </p>
      </section>

      <section className="card actions">
        <button className="primary" disabled={busy} onClick={generate}>
          Generate
        </button>
        <button disabled={busy || !generated} onClick={() => run(window.api.installToHammerwatch)}>
          Install to Hammerwatch 2
        </button>
        <button disabled={busy || !generated} onClick={() => run(window.api.exportFolder)}>
          Export folder…
        </button>
        <button disabled={busy || !generated} onClick={() => run(window.api.exportZip)}>
          Export zip…
        </button>
      </section>

      {message !== null && <pre className={`message ${message.ok ? 'ok' : 'err'}`}>{message.message}</pre>}
      {result !== null && !result.ok && <pre className="message err">{result.errors.join('\n')}</pre>}
      {result !== null && result.ok && (
        <section className="card">
          <h2>
            {result.scenarioId} <span className="muted">· seed {result.seed} · {result.fileCount} files</span>
          </h2>
          <p>
            Start on the road to <strong>{result.summary.town}</strong> ({result.summary.questGiver}).
            {result.summary.progression.xpMultiplier !== 1 && <> XP ×{result.summary.progression.xpMultiplier}.</>}
            {result.summary.progression.startKit !== null && (
              <>
                {' '}
                New characters start at level {result.summary.progression.startKit.level}, {result.summary.progression.startKit.tier},{' '}
                {result.summary.progression.startKit.gold.toLocaleString()} gold.
              </>
            )}
          </p>
          <table>
            <thead>
              <tr>
                <th>Act</th>
                <th>Tier</th>
                <th>Enemies</th>
                <th>Boss</th>
                <th>Depths</th>
                <th>Checkpoints</th>
              </tr>
            </thead>
            <tbody>
              {result.summary.acts.map((a) => (
                <tr key={a.number}>
                  <td>
                    {a.number}. {a.name} <span className="muted">({a.theme.replace(/_/g, ' ')})</span>
                  </td>
                  <td>{a.tier}</td>
                  <td>{a.race.replace(/_/g, ' ')}</td>
                  <td>{a.boss}</td>
                  <td>
                    {a.floors[0].depth}–{a.floors[a.floors.length - 1].depth}
                  </td>
                  <td>{a.floors.filter((f) => f.checkpoint).map((f) => f.depth).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  )
}
