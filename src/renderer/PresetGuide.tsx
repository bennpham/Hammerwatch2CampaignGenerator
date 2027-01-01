import { useRef } from 'react'
import type { CampaignParameters, Preset } from '../generator'
import type { InitialState } from '../shared/ipc'

const same = (a: CampaignParameters, b: CampaignParameters): boolean =>
  (Object.keys(b) as Array<keyof CampaignParameters>).every((k) => k === 'name' || String(a[k]) === String(b[k]))

/**
 * The header's preset button and its dialog, as in the Anniversary Edition
 * generator: each preset with what it does, and a Load button, in groups that fold. Loading one
 * replaces every option, so it takes opening the dialog first.
 */
export function PresetGuide({ init, params, disabled, onLoad }: { init: InitialState; params: CampaignParameters; disabled: boolean; onLoad: (p: Preset) => void }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = (): void => dialog.current?.close()
  const current = init.presets.find((p) => same(params, p.params))
  return (
    <>
      <span className="muted">{current?.label ?? 'Your own settings'}</span>
      <button type="button" disabled={disabled} title="See the presets and load one" onClick={() => dialog.current?.showModal()}>
        Load preset…
      </button>
      <dialog
        ref={dialog}
        className="presets"
        aria-labelledby="presets-title"
        onClick={(e) => {
          // a click on the dialog itself is a click on the backdrop
          if (e.target === dialog.current) close()
        }}
      >
        <div className="presets-body">
          <div className="row">
            <h2 id="presets-title" className="grow">
              Presets
            </h2>
            <button type="button" onClick={close} aria-label="Close">
              ✕
            </button>
          </div>
          <p className="muted small">Loading one replaces every option below. Your seed and your Hammerwatch 2 folder stay.</p>
          {init.presetGroups.map((g, i) => (
            <details key={g.id} className="preset-group" open={i === 0}>
              <summary>
                {g.label} <span className="muted small">({init.presets.filter((p) => p.group === g.id).length})</span>
              </summary>
              <dl>
                {init.presets
                  .filter((p) => p.group === g.id)
                  .map((p) => (
                    <div key={p.id} className="preset">
                      <div className="grow">
                        <dt>{p.label}</dt>
                        <dd className="muted">{p.description}</dd>
                      </div>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          onLoad(p)
                          close()
                        }}
                      >
                        Load
                      </button>
                    </div>
                  ))}
              </dl>
            </details>
          ))}
        </div>
      </dialog>
    </>
  )
}
