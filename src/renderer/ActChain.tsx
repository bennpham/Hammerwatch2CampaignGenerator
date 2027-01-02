import type { CampaignSummary } from '../generator'

const words = (id: string): string => id.replace(/_/g, ' ')

/** The generated campaign as a flow: start, town, then each act's stops down to its arena, and victory. */
export function ActChain({ summary }: { summary: CampaignSummary }): React.JSX.Element {
  const { start, acts } = summary
  return (
    <ol className="chain">
      <li className="stop">
        <strong>Start</strong>
        <span>{start.kind === 'escape' ? 'prison escape' : start.kind}</span>
        {start.biome !== null && start.biome !== start.kind && <span className="muted">{start.biome}</span>}
      </li>
      <li className="stop town">
        <strong>{summary.town}</strong>
        <span>town</span>
        <span className="muted">{summary.townLook === 'square' ? 'plain square' : `looks like ${words(summary.townLook)}`}</span>
      </li>
      {acts.map((a) => (
        <li key={a.number} className="act">
          <h3>
            Act {a.number}: {a.name} <span className={`tier ${a.tier}`}>{a.tier}</span>
          </h3>
          <p className="muted small">
            {words(a.theme)} · {words(a.race)}
            {a.mixed.length > 0 && ` with ${a.mixed.map(words).join(' and ')}`}
            {a.invaders !== null && ` against ${words(a.invaders)}`}
          </p>
          <ol className="chain">
            {a.town !== null && (
              <li className="stop town">
                <strong>{a.town}</strong>
                <span>town</span>
              </li>
            )}
            {a.zone !== null && (
              <li className="stop zone">
                <strong>Outdoors</strong>
                <span>{a.zone}</span>
              </li>
            )}
            {a.floors.map((f) => (
              <li key={f.depth} className={f.checkpoint ? 'stop checkpoint' : 'stop'}>
                <strong>Depth {f.depth}</strong>
                <span>{f.size}</span>
                {f.checkpoint && <span className="muted">checkpoint</span>}
              </li>
            ))}
            <li className="stop boss">
              <strong>{a.boss}</strong>
              {a.companions.map((b) => (
                <span key={b}>+ {b}</span>
              ))}
              <span className="muted">{a.number === acts.length ? 'final boss' : 'act boss'}</span>
            </li>
          </ol>
          {a.sideQuests.length > 0 && <p className="muted small">Jobs: {a.sideQuests.join(' · ')}</p>}
        </li>
      ))}
      <li className="stop victory">
        <strong>Victory</strong>
      </li>
    </ol>
  )
}
