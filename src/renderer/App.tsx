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
            Floors before the boss
            <input type="number" min={1} max={5} value={params.floorsPerAct} onChange={(e) => set('floorsPerAct', Number(e.target.value))} />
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
            Start on the road to <strong>{result.summary.town}</strong> ({result.summary.questGiver}), then <strong>{result.summary.act}</strong> (
            {result.summary.theme.replace(/_/g, ' ')}, {result.summary.race.replace(/_/g, ' ')}) and the <strong>{result.summary.boss}</strong>.
          </p>
          <table>
            <thead>
              <tr>
                <th>Floor</th>
                <th>Room</th>
                <th>Size</th>
                <th>Deeper exit</th>
              </tr>
            </thead>
            <tbody>
              {result.summary.floors.map((f) => (
                <tr key={f.index}>
                  <td>{f.index}</td>
                  <td>{f.room.split('/').pop()}</td>
                  <td>{f.size}</td>
                  <td>{f.exit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  )
}
