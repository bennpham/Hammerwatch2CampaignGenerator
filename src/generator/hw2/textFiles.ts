import { escapeXml } from './sval'

/**
 * The scenario's non-level text files, each in the shape a probe proved in
 * game (probes/hw2cg_probe_guidance, hw2cg_probe_progression):
 *
 * - `<id>.lang`: localised strings. Code refers to a key with a leading dot.
 * - `tweak/quests/<id>.mas` + `.inc`: the additive quest/dialog pipeline (G1).
 * - `actors/npcs/<name>.unit`: an NPC wrapper over `_npc_base2.inc` with one
 *   `<f>0</f>` Dialog and Schedule entry, so it is there at every hour (G9).
 * - `tweak/<id>_travel.sval`: an additive travel agency (G6, G7).
 */

/** Keys and strings of a `.lang` file, in insertion order. */
export class LangTable {
  private entries = new Map<string, string>()

  /** Add a key (without the dot) and return its reference (with the dot). */
  add(key: string, text: string): string {
    const prev = this.entries.get(key)
    if (prev !== undefined && prev !== text) throw new Error(`lang key ${key} defined twice`)
    this.entries.set(key, text)
    return `.${key}`
  }

  keys(): string[] {
    return [...this.entries.keys()]
  }

  render(): string {
    const lines = ['<lang>']
    for (const [k, v] of this.entries) lines.push(`\t<string name="${escapeXml(k)}">${escapeXml(v)}</string>`)
    lines.push('</lang>', '')
    return lines.join('\n')
  }
}

/** `tweak/quests/<id>.mas`: includes the `.inc` and generates the quest and dialog files. */
export function renderQuestMas(incPath: string, questsOut: string, dialogOut: string): string {
  return [
    '%include "scripts/Quests/GenerationHelper.inc"',
    '',
    'void Execute()',
    '{',
    `\t%include "${incPath}"`,
    '',
    `\tGenerateFiles("${questsOut}", "${dialogOut}");`,
    '}',
    ''
  ].join('\n')
}

/** A call in the quest `.inc`: `Fn(args)` with string args quoted, numbers and booleans bare, string lists as `{"a", "b"}`. */
export type QuestArg = string | number | boolean | readonly string[]

function questArg(x: QuestArg): string {
  if (typeof x === 'string') return `"${x.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
  return typeof x === 'object' ? `{${x.map(questArg).join(', ')}}` : String(x)
}

/** Builds the quest `.inc` body: API calls one per line, comments and blank lines between blocks. */
export class QuestScript {
  private lines: string[] = []

  call(fn: string, ...args: QuestArg[]): this {
    this.lines.push(`\t${fn}(${args.map(questArg).join(', ')});`)
    return this
  }

  comment(text: string): this {
    this.lines.push(`\t// ${text}`)
    return this
  }

  blank(): this {
    this.lines.push('')
    return this
  }

  render(): string {
    return this.lines.join('\n') + '\n'
  }
}

/** `<s>quest</s><s>op</s><s>id</s>` for `AddConditional`. */
export function questConditional(op: 'not finished' | 'finished' | 'active' | 'not active' | 'solved' | 'not solved', questId: string): string {
  return `<s>quest</s><s>${op}</s><s>${questId}</s>`
}

export function flagConditional(flag: string): string {
  return `<s>flag</s><s>is</s><s>${flag}</s>`
}

export interface NpcUnitSpec {
  /** shown over the NPC; a literal, as in the stock wrappers */
  displayName: string
  /** `<dialogPath>:<dialogId>` */
  dialog: string
  /** body sheet under `actors/npcs/`, e.g. `_farmer_man_1` (→ `_idle.png`, `_move.png`) */
  body: string
}

export const NPC_INCLUDES = ['actors/npcs/_npc_sounds.inc', 'actors/npcs/_npc_base2.inc'] as const

export function npcTextures(body: string): string[] {
  return [`actors/npcs/${body}_idle.png`, `actors/npcs/${body}_move.png`]
}

export function renderNpcUnit(spec: NpcUnitSpec): string {
  return [
    `%include "${NPC_INCLUDES[0]}"`,
    '',
    '<unit slot="actor" netsync="position">',
    '',
    `%replace NPCNAME "${spec.displayName.replace(/"/g, '')}"`,
    '',
    '%defblock Dialog',
    `\t<f>0</f><s>${spec.dialog}</s>`,
    '%endblock',
    '',
    '%defblock Schedule',
    '\t<f>0</f><s>none</s>',
    '%endblock',
    '',
    `%replace TEXTUREIDLE ${spec.body}_idle.png`,
    `%replace TEXTUREMOVE ${spec.body}_move.png`,
    '',
    `%include "${NPC_INCLUDES[1]}"`,
    '',
    '</unit>',
    ''
  ].join('\n')
}

export interface TravelDestination {
  /** `.lang` key reference */
  name: string
  level: string
  spawnId: string
  price: number
  /** hours the clock advances; always 0 here */
  time: number
  /** `flag is <flag>` gate; omitted = always listed */
  flag?: string
  /** enter the level fresh (`reset-level`, TravelWindow.as:221), as the stock agency does for fallowfields/cave_a */
  resetLevel?: boolean
}

export interface TravelAgency {
  id: string
  /** `.lang` key reference */
  title: string
  destinations: TravelDestination[]
}

export function renderTravelSval(agencies: TravelAgency[]): string {
  const out = ['<loader>TravelAgency::LoadMultiple</loader>', '<array>']
  for (const a of agencies) {
    out.push('\t<dict>', `\t\t<string name="id">${escapeXml(a.id)}</string>`, `\t\t<string name="title">${escapeXml(a.title)}</string>`)
    out.push('\t\t<array name="destinations">')
    for (const d of a.destinations) {
      out.push(
        '\t\t\t<dict>',
        `\t\t\t\t<string name="name">${escapeXml(d.name)}</string>`,
        `\t\t\t\t<string name="level">${escapeXml(d.level)}</string>`,
        `\t\t\t\t<string name="spawn_id">${escapeXml(d.spawnId)}</string>`,
        `\t\t\t\t<int name="price">${Math.trunc(d.price)}</int>`,
        `\t\t\t\t<float name="time">${d.time}</float>`
      )
      // the stock travel.sval writes this bool as `true`
      if (d.resetLevel === true) out.push('\t\t\t\t<bool name="reset-level">true</bool>')
      if (d.flag !== undefined) {
        out.push('\t\t\t\t<array name="conditional">', `\t\t\t\t\t<s>flag</s><s>is</s><s>${escapeXml(d.flag)}</s>`, '\t\t\t\t</array>')
      }
      out.push('\t\t\t</dict>')
    }
    out.push('\t\t</array>', '\t</dict>')
  }
  out.push('</array>', '')
  return out.join('\n')
}
