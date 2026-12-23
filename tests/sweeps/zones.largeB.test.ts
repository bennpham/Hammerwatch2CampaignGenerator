import { BIOME_IDS } from '../../src/generator/outdoor/biomes'
import { bigZoneSweep } from './bigZoneSweep'

bigZoneSweep('large', [1, 2, 3], BIOME_IDS.filter((b) => b !== 'coast' && b !== 'highlands'))
