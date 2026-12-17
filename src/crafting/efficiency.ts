import type { ItemEfficiency, MaterialTrait, PhysicalProperties, TechTier } from '../types';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Ciągła fizyczna formuła użyteczności przedmiotu wynikająca z wektora właściwości,
 * cech strukturalnych oraz poziomu technologicznego.
 */
export function calculateEfficiency(
  properties: PhysicalProperties,
  traits: MaterialTrait[],
  tier: TechTier,
): ItemEfficiency {
  const isHafted = traits.includes('hafted_tool');
  const isRanged = traits.includes('ranged_weapon');
  const isBlade = traits.includes('blade_head');
  const isThermal = traits.includes('thermal_source');
  const isHearth = traits.includes('hearth');
  const isFuel = traits.includes('carbon_fuel');
  const isShelter = traits.includes('shelter');
  const isMasonry = traits.includes('masonry');
  const isWheeled = traits.includes('wheeled_transport');
  const isGarment = traits.includes('garment');
  const isLighting = traits.includes('lighting');
  const isHide = traits.includes('hide');
  const isCeramic = traits.includes('ceramic');

  // 1. Ciepło (0–10)
  let heatOutput = 0;
  if (isThermal) {
    const baseThermal = isCeramic ? 6.0 : isHearth ? 5.5 : 4.5;
    heatOutput = clamp(round2(baseThermal + tier * 1.0), 0, 10);
  } else if (isFuel) {
    const baseBoost = properties.flammability >= 8 ? 2.0 : properties.flammability * 0.2;
    const tierBoost = tier >= 2 ? 0.5 : 0;
    heatOutput = clamp(round2(baseBoost + tierBoost), 0, 10);
  }

  // 2. Wartość odżywcza (0–70)
  const foodValue =
    properties.edibility <= 0 ? 0 : clamp(round2(properties.edibility * 6.5), 0, 70);

  // 3. Ochrona zimowa (0–45)
  let winterSurvival = 0;
  if (isMasonry) {
    winterSurvival = 45;
  } else if (isShelter) {
    winterSurvival = clamp(
      round2(24 + properties.hardness * 1.5 + (10 - properties.flexibility) * 0.5 + tier * 2),
      0,
      45,
    );
  } else if (isGarment) {
    winterSurvival = clamp(
      round2(14 + properties.flexibility * 1.4 + properties.hardness * 1.0 + tier * 1.5),
      0,
      45,
    );
  } else if (isLighting) {
    winterSurvival = clamp(round2(12 + tier * 3 + (isCeramic ? 3 : 0)), 0, 45);
  } else if (isThermal) {
    winterSurvival = clamp(round2(heatOutput * 3.5 + tier * 2), 0, 45);
  } else if (isHide) {
    winterSurvival = clamp(
      round2(2 + properties.flexibility * 1.0 + properties.hardness * 0.5 + tier * 1.2),
      0,
      45,
    );
  }

  // 4. Polowanie (>= 1.0)
  let hunting = 1.0;
  if (isRanged) {
    hunting = round2(
      Math.max(1.5, 1.4 + properties.flexibility * 0.08 + properties.sharpness * 0.06 + tier * 0.2),
    );
  } else if (isHafted) {
    hunting = round2(
      Math.max(
        1.0,
        0.48 + properties.hardness * 0.13 + properties.sharpness * 0.03 + tier * 0.04 + tier * tier * 0.075,
      ),
    );
  } else if (isBlade || properties.sharpness >= 3.5) {
    hunting = round2(
      Math.max(
        1.0,
        1.0 + properties.sharpness * 0.03 + properties.hardness * 0.015 + (isBlade ? 0.05 : 0) + tier * 0.07,
      ),
    );
  }

  // 5. Pozyskiwanie drewna (>= 1.0)
  let woodcutting = 1.0;
  if (isWheeled) {
    woodcutting = round2(1.8 + tier * 0.15);
  } else if (isHafted && !isRanged) {
    woodcutting = round2(
      Math.max(
        1.0,
        1.15 +
          properties.hardness * 0.08 +
          properties.weight * 0.05 +
          properties.sharpness * 0.03 +
          tier * 0.04 +
          tier * tier * 0.06,
      ),
    );
  } else if (isBlade || (properties.hardness >= 4 && properties.sharpness >= 3)) {
    woodcutting = round2(
      Math.max(
        1.0,
        1.0 +
          properties.hardness * 0.025 +
          properties.weight * 0.025 +
          properties.sharpness * 0.02 +
          (isBlade ? 0.05 : 0) +
          tier * 0.04,
      ),
    );
  }

  // 6. Wydobycie rud i minerałów (>= 1.0)
  let mining = 1.0;
  if (isWheeled) {
    mining = round2(1.75 + tier * 0.15);
  } else if (isHafted && !isRanged) {
    mining = round2(
      Math.max(
        1.0,
        0.55 +
          properties.hardness * 0.1 +
          properties.weight * 0.05 +
          properties.sharpness * 0.02 +
          tier * 0.05 +
          tier * tier * 0.075,
      ),
    );
  } else if (isBlade || (properties.hardness >= 6 && properties.sharpness >= 4)) {
    mining = round2(
      Math.max(
        1.0,
        1.0 +
          properties.hardness * 0.03 +
          properties.weight * 0.02 +
          properties.sharpness * 0.015 +
          (isBlade ? 0.04 : 0) +
          tier * 0.05,
      ),
    );
  }

  // 7. Rolnictwo (>= 1.0)
  let farming = 1.0;
  if (isWheeled) {
    farming = round2(1.75 + tier * 0.12);
  } else if (isHafted && !isRanged) {
    farming = round2(Math.max(1.0, 1.05 + properties.hardness * 0.06 + tier * 0.15));
  } else if (isBlade) {
    farming = round2(Math.max(1.0, 1.0 + properties.sharpness * 0.04 + tier * 0.08));
  }

  return {
    hunting,
    woodcutting,
    mining,
    farming,
    winterSurvival,
    foodValue,
    heatOutput,
  };
}

/**
 * Wylicza maksymalną trwałość przedmiotu na podstawie jego twardości, cech i poziomu.
 */
export function calculateMaxDurability(
  properties: PhysicalProperties,
  traits: MaterialTrait[],
  tier: TechTier,
): number {
  if (traits.includes('masonry')) {
    return 180;
  }
  if (traits.includes('shelter') || traits.includes('granary')) {
    return Math.round(80 + properties.hardness * 5);
  }
  if (traits.includes('thermal_source')) {
    return traits.includes('ceramic') ? 100 : 20;
  }
  if (traits.includes('organic_flesh') || traits.includes('organic_plant')) {
    return 10;
  }

  return Math.max(
    5,
    Math.round(
      12 +
        properties.hardness * 4 +
        tier * 10 +
        (traits.includes('hafted_tool') ? 8 : 0) +
        (traits.includes('refined_metal') ? 10 : 0) +
        (traits.includes('garment') ? 25 : 0) +
        (traits.includes('written_record') ? 60 : 0),
    ),
  );
}
