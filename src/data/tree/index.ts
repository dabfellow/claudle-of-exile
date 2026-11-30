import type { ClassRegion } from '../passiveTree';
import { DUELIST } from './duelist';
import { MAGE } from './mage';
import { RANGER } from './ranger';
import type { RegionContent } from './schema';
import { SHADOW } from './shadow';
import { TEMPLAR } from './templar';
import { WARRIOR } from './warrior';

export const REGIONS: Record<ClassRegion, RegionContent> = { str: WARRIOR, duelist: DUELIST, dex: RANGER, shadow: SHADOW, int: MAGE, templar: TEMPLAR };
