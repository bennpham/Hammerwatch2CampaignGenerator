import { it } from 'vitest'
import { warFronts } from './warFronts'

it('total war makes a battlefield of every wild level, within budget (road, small zones)', () => warFronts(5, 'road', 'small'))
