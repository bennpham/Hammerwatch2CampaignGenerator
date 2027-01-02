import { CHOICES } from '../../src/generator'
import { campaignSweep } from './campaignSweep'

campaignSweep('our own looks', { themes: CHOICES.themes.filter((c) => c.extra).map((c) => c.id) })
