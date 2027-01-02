import { useEffect, useState } from 'react'
import type { CampaignParameters } from '../generator'
import type { ActionResult, AppSettings, GenerateResponse, InitialState } from '../shared/ipc'
import { ActChain } from './ActChain'
import { ParameterSheet } from './ParameterSheet'
import { PresetGuide } from './PresetGuide'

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

  // install and export use the last generated campaign, so a change asks for a new one
  const change = (next: CampaignParameters): void => {
    setParams(next)
    setResult(null)
  }
  const changeSeed = (next: string): void => {
    setSeed(next)
    setResult(null)
  }
  const seedNumber = seed.trim() === '' ? undefined : Number(seed)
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
      const r = await window.api.generate(params, seedNumber)
      setResult(r)
      if (r.ok) setSeed(String(r.seed))
    } finally {
      setBusy(false)
    }
  }
  const load = (): Promise<void> =>
    run(async () => {
      const r = await window.api.loadParameters()
      if (r.ok) {
        change(r.params)
        setSeed(r.seed === undefined ? '' : String(r.seed))
      }
      return { ok: r.ok, message: r.message }
    })
  const generated = result?.ok === true

  return (
    <main className="app">
      <header>
        <div className="row">
          <h1 className="grow">Hammerwatch 2 Campaign Generator</h1>
          <PresetGuide
            init={init}
            params={params}
            disabled={busy}
            onLoad={(p) => {
              change(p.params)
              setMessage({ ok: true, message: `Loaded the preset "${p.label}".` })
            }}
          />
        </div>
        <p className="muted">A start, a town, a chain of acts with a boss each, and victory.</p>
      </header>

      <section className="card">
        <h2>Hammerwatch 2</h2>
        <div className="row">
          <input
            className="grow"
            aria-label="Hammerwatch 2 folder"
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

      <div className="columns">
        <ParameterSheet init={init} params={params} onChange={change} />
      </div>

      <section className="card actions">
        <label className="row">
          Seed
          <input className="seed" value={seed} placeholder="random" inputMode="numeric" onChange={(e) => changeSeed(e.target.value.replace(/[^0-9]/g, ''))} />
        </label>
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
        <span className="grow" />
        <button disabled={busy} onClick={load}>
          Load parameters…
        </button>
        <button disabled={busy} onClick={() => run(() => window.api.saveParameters(params, seedNumber))}>
          Save parameters…
        </button>
        <button
          disabled={busy}
          onClick={() => {
            change(init.defaults)
            setSeed('')
          }}
        >
          Defaults
        </button>
      </section>

      {message !== null && message.message !== '' && <pre className={`message ${message.ok ? 'ok' : 'err'}`}>{message.message}</pre>}
      {result !== null && !result.ok && <pre className="message err">{result.errors.join('\n')}</pre>}
      {result !== null && result.ok && (
        <section className="card">
          <h2>
            {result.scenarioId}{' '}
            <span className="muted">
              · seed {result.seed} · {result.fileCount} files
            </span>
          </h2>
          <p>
            {result.summary.questGiver} waits in {result.summary.town}.
            {result.summary.progression.xpMultiplier !== 1 && <> XP ×{result.summary.progression.xpMultiplier}.</>}
            {result.summary.progression.startKit !== null && (
              <>
                {' '}
                New characters start at level {result.summary.progression.startKit.level}, {result.summary.progression.startKit.tier}, with {result.summary.progression.startKit.gold.toLocaleString('en')} gold
                {result.summary.progression.startKit.hidden ? ' and their gear hidden in town.' : '.'}
              </>
            )}
          </p>
          <ActChain summary={result.summary} />
        </section>
      )}
    </main>
  )
}
