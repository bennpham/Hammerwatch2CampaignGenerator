import { it } from 'vitest'
import { warFronts } from './warFronts'

it('total war makes a battlefield of every wild level, within budget (escape, medium zones)', () => warFronts(77, 'escape', 'medium'))
