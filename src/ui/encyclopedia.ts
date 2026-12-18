import { BASE_MATERIALS } from '../crafting/materials';
import { getItemName } from '../i18n';
import type { Locale, PhysicalAction } from '../types';

export interface OperatorDoc {
  action: PhysicalAction;
  name: string;
  description: string;
}

const OPERATORS_PL: OperatorDoc[] = [
  { action: 'strike', name: 'Uderzenie (Strike)', description: 'Rozłupuje twarde skały, krzesze iskry i kształtuje ostrza.' },
  { action: 'rub', name: 'Tarcie (Rub)', description: 'Rozdrabnia hubkę, ściera ziarno na mąkę, wyprawia skórę i skręca włókna.' },
  { action: 'bind', name: 'Wiązanie (Bind)', description: 'Łączy drzewce, ostrza i włókna w narzędzia, broń oraz budowle.' },
  { action: 'heat', name: 'Ogrzewanie (Heat)', description: 'Wypala glinę, produkuje węgiel drzewny oraz suszy/wędzi żywność.' },
  { action: 'cook', name: 'Gotowanie (Cook)', description: 'Przetwarza mięso, mąkę i zioła przy ogniu w pożywne potrawy i napary.' },
  { action: 'smelt', name: 'Wytop (Smelt)', description: 'Redukuje rudy metali i piasek kwarcowy w wysokich temperaturach pieca.' },
];

const OPERATORS_EN: OperatorDoc[] = [
  { action: 'strike', name: 'Strike', description: 'Knaps hard stone, sparks flint, and shapes sharp edges.' },
  { action: 'rub', name: 'Rub', description: 'Shreds dry tinder, grinds grain into flour, cures hides, and twists cordage.' },
  { action: 'bind', name: 'Bind', description: 'Lashes hafts, blades, and fibers into tools, weapons, and structures.' },
  { action: 'heat', name: 'Heat', description: 'Fires clay pottery, chars wood into charcoal, and dries/smokes food.' },
  { action: 'cook', name: 'Cook', description: 'Turns raw meat, dough, and herbs over the hearth into nourishing meals.' },
  { action: 'smelt', name: 'Smelt', description: 'Extracts molten metals and glass from ores and sand inside a kiln.' },
];

export function buildPhysicsEncyclopedia(locale: Locale = 'pl') {
  return {
    locale,
    operators: locale === 'en' ? OPERATORS_EN : OPERATORS_PL,
    materials: BASE_MATERIALS.map((m) => ({
      id: m.id,
      name: getItemName(m.id, locale, m.namePl),
      thermalPoint: m.thermalPoint,
      traits: m.traits,
      properties: m.properties,
    })),
  };
}
