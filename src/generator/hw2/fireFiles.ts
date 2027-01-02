import type { GeneratedFile } from '../files'

/**
 * The fire of a burning town: a unit of our own, because the game has no
 * burning house. It is flames and light only: no collision, no damage, so it
 * can't block a way or hurt anybody.
 *
 * The flames are the frames the game's `fire_burning_medium.effect` draws,
 * bigger and side by side; that effect itself (embers, smoke and flickering
 * light, as on the pirates' fire beacon) is the heart of the big scenes. It
 * spawns particles, so a house gets it once.
 */
export type FireScene = 'wall' | 'heart' | 'tree'

export const fireUnit = (id: string): string => `doodads/${id}/fire.unit`
const flamesEffect = (id: string): string => `doodads/${id}/flames.effect`

const SHEET = 'effects/generic/spritesheets/effects.png'
/** the eight frames of a flame on the sheet, 13×18 each, one px apart */
const FRAMES = Array.from({ length: 8 }, (_, i) => 1 + 14 * i)

/** one flame, its foot at (x, 0), starting at another frame than its neighbours */
function flame(x: number, scale: number, first: number): string {
  const frames = FRAMES.map((_, i) => FRAMES[(i + first) % FRAMES.length])
  return `	<sprite origin="7 18" random-start="true" looping="true" texture="${SHEET}" material="system/default.mats:bright-glow"
		scale-x="size*(${scale}+sin(t*pow(pi,2))/12)"
		scale-y="size*(${scale}+sin(t*pow(pi,2))/8)"
		pos-x="size*${x}"
		pos-y="0"
	>
${frames.map((f) => `		<frame time="100">${f} 156 13 18</frame>`).join('\n')}
	</sprite>`
}

export function renderFireFiles(id: string): GeneratedFile[] {
  const flames = (x: number, y: number, size: number): string => `			<effect pos="${x} ${y}" ulayer="3" src="${flamesEffect(id)}?size=${size}"/>`
  const heart = (x: number, y: number): string => `			<effect pos="${x} ${y}" ulayer="4" src="effects/particles/fire/fire_burning_medium.effect"/>`
  const scene = (name: FireScene, lines: string[]): string => `		<scene name="${name}">\n${lines.join('\n')}\n		</scene>`
  return [
    {
      path: flamesEffect(id),
      content: `<effect random-start="true" looping="true" bounds="128 128">
	<param name="size" default="1" />
${[flame(-9, 1.1, 0), flame(9, 1.2, 3), flame(0, 1.6, 5)].join('\n')}
</effect>
`
    },
    {
      path: fireUnit(id),
      content: `<unit slot="doodad">
	<scenes default="wall" wall="wall" heart="heart" tree="tree">
${[
  // a wall's top is drawn 32 to 16 px above its foot
  scene('wall', [flames(0, -32, 1.3)]),
  scene('heart', [flames(0, -32, 1.9), heart(0, -58)]),
  scene('tree', [flames(-8, -8, 1.2), flames(8, -40, 1.5), flames(-2, -76, 1.2), heart(0, -50)])
].join('\n')}
	</scenes>
</unit>
`
    }
  ]
}
