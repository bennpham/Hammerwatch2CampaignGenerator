import { it } from 'vitest'
import { warFronts } from './warFronts'

it('total war makes a battlefield of every wild level, within budget (beach, large zones)', () => warFronts(42, 'beach', 'large'))
