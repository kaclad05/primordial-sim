import { describe, expect, it } from 'vitest';
import {
  BASE_MATERIALS,
  calculateEfficiency,
  createCraftingEngine,
  defaultCraftingEngine,
} from '../index';

describe('CraftingEngine — materiały bazowe i efektywność', () => {
  const engine = createCraftingEngine();

  it('definiuje wszystkie 13 startowych surowców naturalnych (tier 0, właściwości 0–10)', () => {
    const materials = engine.getBaseMaterials();
    expect(materials).toHaveLength(13);
    expect(BASE_MATERIALS).toHaveLength(13);

    const expectedIds = [
      'stick',
      'wood',
      'sharp_stone',
      'flint',
      'vine',
      'clay',
      'berries',
      'meat',
      'hide',
      'copper_ore',
      'tin_ore',
      'iron_ore',
      'coal',
    ];
    expect(materials.map((m) => m.id)).toEqual(expectedIds);

    for (const mat of materials) {
      expect(mat.tier).toBe(0);
      expect(mat.namePl.length).toBeGreaterThan(0);
      expect(mat.thermalPoint).toBeGreaterThanOrEqual(0);
      expect(mat.thermalPoint).toBeLessThanOrEqual(10);

      for (const value of Object.values(mat.properties)) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(10);
      }
    }
  });

  it('zwraca pojedyncze przedmioty przez getMaterialById i createBaseItem oraz obsługuje nieznane ID', () => {
    expect(engine.getMaterialById('nonexistent_material')).toBeUndefined();
    expect(() => engine.createBaseItem('nonexistent_material')).toThrow();

    const flint = engine.getMaterialById('flint');
    expect(flint).toBeDefined();
    expect(flint?.namePl).toBe('krzemień');
    expect(flint?.durability).toBeGreaterThan(0);
    expect(flint?.durability).toBe(flint?.maxDurability);

    let seq = 0;
    const stick = engine.createBaseItem('stick', `inst_${++seq}`);
    expect(stick.instanceId).toBe('inst_1');
    expect(stick.namePl).toBe('patyk');
  });

  it('poprawnie wylicza heatOutput, foodValue i winterSurvival dla zasobów bazowych', () => {
    const coal = engine.createBaseItem('coal');
    const berries = engine.createBaseItem('berries');
    const meat = engine.createBaseItem('meat');
    const hide = engine.createBaseItem('hide');
    const sharpStone = engine.createBaseItem('sharp_stone');

    expect(coal.efficiency.heatOutput).toBe(2.0);
    expect(coal.efficiency.foodValue).toBe(0);
    expect(berries.efficiency.foodValue).toBeCloseTo(4.5 * 6.5, 2);
    expect(meat.efficiency.foodValue).toBeCloseTo(3.5 * 6.5, 2);
    expect(hide.efficiency.winterSurvival).toBeGreaterThanOrEqual(8);
    expect(hide.efficiency.winterSurvival).toBeLessThanOrEqual(14);
    expect(sharpStone.efficiency.hunting).toBeGreaterThanOrEqual(1.2);
    expect(sharpStone.efficiency.hunting).toBeLessThanOrEqual(1.5);
  });
});

describe('CraftingEngine — Epoka Kamienia (tier 1)', () => {
  const engine = createCraftingEngine();

  it('roznieca ogień przez krzesanie iskier (strike) i tarcie (rub) niezależnie od kolejności', () => {
    const flint = engine.createBaseItem('flint');
    const wood = engine.createBaseItem('wood');
    const stick = engine.createBaseItem('stick');

    const sparkA = engine.performAction('strike', [flint, wood]);
    const sparkB = engine.performAction('strike', [wood, flint]);

    expect(sparkA.success).toBe(true);
    expect(sparkA.item?.id).toBe('fire');
    expect(sparkA.item?.namePl).toBe('ogień');
    expect(sparkA.item?.tier).toBe(1);
    expect(sparkA.item?.traits).toContain('thermal_source');
    expect(sparkA.item?.efficiency.heatOutput).toBe(5.5);
    expect(sparkA.item?.efficiency.winterSurvival).toBeGreaterThanOrEqual(18);
    expect(sparkA.item?.efficiency.winterSurvival).toBeLessThanOrEqual(35);
    expect(sparkA.consumedInputIndices).toEqual([1]); // wood zużyte, flint zostaje
    expect(sparkA.recipe?.id).toBe('discover_fire');

    expect(sparkB.success).toBe(true);
    expect(sparkB.consumedInputIndices).toEqual([0]); // wood zużyte
    expect(sparkB.recipe?.inputIds).toEqual(sparkA.recipe?.inputIds);

    const friction = engine.performAction('rub', [stick, wood]);
    expect(friction.success).toBe(true);
    expect(friction.item?.id).toBe('fire');
    expect(friction.recipe?.id).toBe('discover_fire');
    expect(friction.consumedInputIndices).toEqual([0]); // lżejszy patyk zużyty

    const frictionTwoSticks = engine.performAction('rub', [stick, engine.createBaseItem('stick')]);
    expect(frictionTwoSticks.success).toBe(true);
    expect(frictionTwoSticks.item?.id).toBe('fire');
  });

  it('łupie krzemień i ostry kamień (strike) nie zużywając bijaka', () => {
    const sharpStone1 = engine.createBaseItem('sharp_stone');
    const sharpStone2 = engine.createBaseItem('sharp_stone');
    const flint = engine.createBaseItem('flint');

    const flintKnap = engine.performAction('strike', [sharpStone1, flint]);
    expect(flintKnap.success).toBe(true);
    expect(flintKnap.item?.id).toBe('flint_blade');
    expect(flintKnap.item?.namePl).toBe('krzemienne ostrze');
    expect(flintKnap.item?.traits).toContain('blade_head');
    expect(flintKnap.item?.properties.sharpness).toBe(8.5);
    expect(flintKnap.item?.properties.weight).toBe(2.5);
    expect(flintKnap.consumedInputIndices).toEqual([1]); // tylko krzemień zużyty
    expect(flintKnap.recipe?.id).toBe('knap_flint_blade');

    const stoneKnap = engine.performAction('strike', [sharpStone1, sharpStone2]);
    expect(stoneKnap.success).toBe(true);
    expect(stoneKnap.item?.id).toBe('stone_blade');
    expect(stoneKnap.item?.namePl).toBe('ostrze kamienne');
    expect(stoneKnap.recipe?.id).toBe('knap_stone_blade');
  });

  it('skręca sznur roślinny i wyprawia skórę (rub)', () => {
    const vine1 = engine.createBaseItem('vine');
    const vine2 = engine.createBaseItem('vine');
    const cordageRes = engine.performAction('rub', [vine1, vine2]);
    expect(cordageRes.success).toBe(true);
    expect(cordageRes.item?.id).toBe('cordage');
    expect(cordageRes.item?.namePl).toBe('sznur roślinny');
    expect(cordageRes.item?.properties.flexibility).toBe(9.5);
    expect(cordageRes.consumedInputIndices).toEqual([0, 1]);
    expect(cordageRes.recipe?.id).toBe('twist_cordage');

    const hide = engine.createBaseItem('hide');
    const sharpStone = engine.createBaseItem('sharp_stone');
    const cureRes = engine.performAction('rub', [hide, sharpStone]);
    expect(cureRes.success).toBe(true);
    expect(cureRes.item?.id).toBe('cured_hide');
    expect(cureRes.item?.namePl).toBe('wyprawiona skóra');
    expect(cureRes.item?.properties.hardness).toBeGreaterThan(hide.properties.hardness);
    expect(cureRes.item?.properties.flexibility).toBeGreaterThan(hide.properties.flexibility);
    expect(cureRes.item?.efficiency.winterSurvival).toBeGreaterThanOrEqual(8);
    expect(cureRes.item?.efficiency.winterSurvival).toBeLessThanOrEqual(14);
    expect(cureRes.consumedInputIndices).toEqual([0]); // skrobak niezużyty
    expect(cureRes.recipe?.id).toBe('cure_hide');
  });

  it('tworzy oprawiony drzewiec, kamienną włócznię, odzież i schronienie (bind)', () => {
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');
    const sharpStone = engine.createBaseItem('sharp_stone');
    const hide = engine.createBaseItem('hide');
    const wood = engine.createBaseItem('wood');
    const clay = engine.createBaseItem('clay');

    // Półprodukt: oprawiony drzewiec
    const haftRes = engine.performAction('bind', [stick, vine]);
    expect(haftRes.success).toBe(true);
    expect(haftRes.item?.id).toBe('bound_haft');
    expect(haftRes.item?.traits).toContain('bound_haft');

    // Włócznia z półproduktu (2 składniki)
    const spearFromHaft = engine.performAction('bind', [sharpStone, haftRes.item!]);
    expect(spearFromHaft.success).toBe(true);
    expect(spearFromHaft.item?.id).toBe('stone_spear');
    expect(spearFromHaft.item?.namePl).toBe('kamienna włócznia');
    expect(spearFromHaft.item?.traits).toContain('hafted_tool');

    // Włócznia bezpośrednio z 3 składników w dowolnej kolejności
    const spearDirect = engine.performAction('bind', [vine, sharpStone, stick]);
    expect(spearDirect.success).toBe(true);
    expect(spearDirect.item?.id).toBe('stone_spear');
    expect(spearDirect.consumedInputIndices).toEqual([0, 1, 2]);
    expect(spearDirect.recipe?.id).toBe('bind_stone_spear');

    // Skórzane okrycie (surowe i z wyprawionej skóry)
    const garmentRes = engine.performAction('bind', [hide, vine]);
    expect(garmentRes.success).toBe(true);
    expect(garmentRes.item?.id).toBe('hide_garment');
    expect(garmentRes.item?.namePl).toBe('skórzane okrycie');
    expect(garmentRes.item?.traits).toContain('garment');
    expect(garmentRes.item?.efficiency.winterSurvival).toBeGreaterThanOrEqual(22);
    expect(garmentRes.item?.efficiency.winterSurvival).toBeLessThanOrEqual(32);

    const curedHide = engine.performAction('rub', [hide, sharpStone]).item!;
    const curedGarmentRes = engine.performAction('bind', [curedHide, vine]);
    expect(curedGarmentRes.success).toBe(true);
    expect(curedGarmentRes.item?.efficiency.winterSurvival).toBeGreaterThan(
      garmentRes.item!.efficiency.winterSurvival,
    );
    expect(curedGarmentRes.item?.efficiency.winterSurvival).toBeLessThanOrEqual(32);

    // Schronienie z drewna + skóry, drewna + gliny oraz 2x drewno + liana
    const shelterHide = engine.performAction('bind', [wood, hide]);
    expect(shelterHide.success).toBe(true);
    expect(shelterHide.item?.id).toBe('shelter_structure');
    expect(shelterHide.item?.namePl).toBe('schronienie');
    expect(shelterHide.item?.efficiency.winterSurvival).toBeGreaterThanOrEqual(28);
    expect(shelterHide.item?.efficiency.winterSurvival).toBeLessThanOrEqual(40);

    const shelterClay = engine.performAction('bind', [clay, wood]);
    expect(shelterClay.success).toBe(true);
    expect(shelterClay.item?.id).toBe('shelter_structure');

    const shelterWoods = engine.performAction('bind', [wood, engine.createBaseItem('wood'), vine]);
    expect(shelterWoods.success).toBe(true);
    expect(shelterWoods.item?.id).toBe('shelter_structure');
  });
});

describe('CraftingEngine — Epoka Ceramiki i Gotowania (tier 2)', () => {
  const engine = createCraftingEngine();

  it('wypala naczynie ceramiczne, węgiel drzewny i buduje piec hutniczy (heat)', () => {
    const clay = engine.createBaseItem('clay');
    const wood = engine.createBaseItem('wood');
    const flint = engine.createBaseItem('flint');
    const fire = engine.performAction('strike', [flint, wood]).item!;

    // Witryfikacja gliny przy użyciu ognia w inputs (ogień nie jest zużywany)
    const ceramicRes = engine.performAction('heat', [clay, fire]);
    expect(ceramicRes.success).toBe(true);
    expect(ceramicRes.item?.id).toBe('ceramic_vessel');
    expect(ceramicRes.item?.namePl).toBe('naczynie ceramiczne');
    expect(ceramicRes.item?.tier).toBe(2);
    expect(ceramicRes.item?.traits).toContain('ceramic');
    expect(ceramicRes.item?.traits).toContain('container');
    expect(ceramicRes.consumedInputIndices).toEqual([0]); // tylko glina zużyta
    expect(ceramicRes.recipe?.id).toBe('bake_ceramic_vessel');

    // Piroliza drewna -> węgiel drzewny
    const charcoalRes = engine.performAction('heat', [wood], { availableHeat: 5.5 });
    expect(charcoalRes.success).toBe(true);
    expect(charcoalRes.item?.id).toBe('charcoal');
    expect(charcoalRes.item?.namePl).toBe('węgiel drzewny');
    expect(charcoalRes.item?.tier).toBe(2);
    expect(charcoalRes.item?.traits).toContain('carbon_fuel');
    expect(charcoalRes.item?.properties.flammability).toBe(9.5);
    expect(charcoalRes.item?.efficiency.heatOutput).toBe(2.5);
    expect(charcoalRes.recipe?.id).toBe('pyrolyze_charcoal');

    // Budowa pieca hutniczego (ceramika + glina)
    const kilnRes = engine.performAction('heat', [ceramicRes.item!, clay], { availableHeat: 5.0 });
    expect(kilnRes.success).toBe(true);
    expect(kilnRes.item?.id).toBe('kiln_furnace');
    expect(kilnRes.item?.namePl).toBe('piec hutniczy');
    expect(kilnRes.item?.tier).toBe(2);
    expect(kilnRes.item?.traits).toContain('thermal_source');
    expect(kilnRes.item?.traits).toContain('ceramic');
    expect(kilnRes.item?.efficiency.heatOutput).toBe(8.0);
    expect(kilnRes.recipe?.id).toBe('build_kiln_furnace');

    // Budowa pieca hutniczego (2x glina + kamień przy żarze >= 5.5)
    const sharpStone = engine.createBaseItem('sharp_stone');
    const kilnFailLowHeat = engine.performAction('heat', [clay, clay, sharpStone], {
      availableHeat: 5.0,
    });
    expect(kilnFailLowHeat.success).toBe(false);

    const kilnClayStone = engine.performAction('heat', [clay, clay, sharpStone, fire]);
    expect(kilnClayStone.success).toBe(true);
    expect(kilnClayStone.item?.id).toBe('kiln_furnace');
    expect(kilnClayStone.consumedInputIndices).toEqual([0, 1, 2]); // fire pozostaje

    // Wypalanie gliny wewnątrz istniejącego pieca nie buduje drugiego pieca, lecz wypala naczynie
    const bakeInKiln = engine.performAction('heat', [clay, kilnRes.item!]);
    expect(bakeInKiln.success).toBe(true);
    expect(bakeInKiln.item?.id).toBe('ceramic_vessel');
    expect(bakeInKiln.consumedInputIndices).toEqual([0]);
  });

  it('piecze mięso, praży jagody i gotuje gulasz nie zużywając naczynia (cook)', () => {
    const meat = engine.createBaseItem('meat');
    const berries = engine.createBaseItem('berries');
    const clay = engine.createBaseItem('clay');
    const ceramicVessel = engine.performAction('heat', [clay], { availableHeat: 5.5 }).item!;

    const roastedMeat = engine.performAction('cook', [meat], { availableHeat: 4.5 });
    expect(roastedMeat.success).toBe(true);
    expect(roastedMeat.item?.id).toBe('roasted_meat');
    expect(roastedMeat.item?.namePl).toBe('pieczone mięso');
    expect(roastedMeat.item?.efficiency.foodValue).toBeGreaterThanOrEqual(40);
    expect(roastedMeat.item?.efficiency.foodValue).toBeLessThanOrEqual(65);
    expect(roastedMeat.recipe?.id).toBe('cook_meat');

    const roastedBerries = engine.performAction('cook', [berries], { availableHeat: 4.5 });
    expect(roastedBerries.success).toBe(true);
    expect(roastedBerries.item?.id).toBe('roasted_berries');
    expect(roastedBerries.item?.namePl).toBe('prażone jagody');
    expect(roastedBerries.item?.efficiency.foodValue).toBeGreaterThanOrEqual(40);
    expect(roastedBerries.item?.efficiency.foodValue).toBeLessThanOrEqual(65);

    const stewBasic = engine.performAction('cook', [meat, berries], { availableHeat: 4.5 });
    expect(stewBasic.success).toBe(true);
    expect(stewBasic.item?.id).toBe('hearty_stew');
    expect(stewBasic.item?.namePl).toBe('pożywny gulasz');
    expect(stewBasic.item?.tier).toBe(1);
    expect(stewBasic.item?.efficiency.foodValue).toBe(65);
    expect(stewBasic.consumedInputIndices).toEqual([0, 1]);

    const stewPot = engine.performAction('cook', [meat, berries, ceramicVessel], {
      availableHeat: 5.0,
    });
    expect(stewPot.success).toBe(true);
    expect(stewPot.item?.id).toBe('hearty_stew');
    expect(stewPot.item?.tier).toBe(2);
    expect(stewPot.item?.efficiency.foodValue).toBe(65);
    expect(stewPot.consumedInputIndices).toEqual([0, 1]); // naczynie ceramiczne niezużyte
    expect(stewPot.recipe?.id).toBe('cook_stew');
  });
});

describe('CraftingEngine — Epoka Brązu i Żelaza (tier 3 i 4) oraz progresja narzędzi', () => {
  const engine = createCraftingEngine();

  it('przetapia miedź, cynę, tworzy stop brązu twardszy od składników, kuje ostrza i wiąże włócznie', () => {
    const copperOre = engine.createBaseItem('copper_ore');
    const tinOre = engine.createBaseItem('tin_ore');
    const sharpStone = engine.createBaseItem('sharp_stone');
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');
    const coal = engine.createBaseItem('coal');
    const flint = engine.createBaseItem('flint');
    const fire = engine.performAction('strike', [flint, engine.createBaseItem('wood')]).item!;

    // Wytop miedzi na ognisku wzmocnionym węglem (5.5 + 2.0 = 7.5 >= 7.0)
    const copperBoosted = engine.performAction('smelt', [copperOre, fire, coal]);
    expect(copperBoosted.success).toBe(true);
    expect(copperBoosted.item?.id).toBe('copper_ingot');
    expect(copperBoosted.consumedInputIndices).toEqual([0, 2]); // ruda + węgiel zużyte, ogień zostaje

    const copperRes = engine.performAction('smelt', [copperOre], { availableHeat: 7.5 });
    expect(copperRes.success).toBe(true);
    expect(copperRes.item?.id).toBe('copper_ingot');
    expect(copperRes.item?.namePl).toBe('miedź');
    expect(copperRes.item?.tier).toBe(3);

    const tinRes = engine.performAction('smelt', [tinOre], { availableHeat: 6.5 });
    expect(tinRes.success).toBe(true);
    expect(tinRes.item?.id).toBe('tin_ingot');
    expect(tinRes.item?.namePl).toBe('cyna');
    expect(tinRes.item?.tier).toBe(3);

    // Stop brązu z rud i z gotowych sztabek
    const bronzeFromOres = engine.performAction('smelt', [copperOre, tinOre], {
      availableHeat: 7.5,
    });
    expect(bronzeFromOres.success).toBe(true);
    expect(bronzeFromOres.item?.id).toBe('bronze_ingot');
    expect(bronzeFromOres.item?.namePl).toBe('brąz');
    expect(bronzeFromOres.item?.tier).toBe(3);
    expect(bronzeFromOres.item!.properties.hardness).toBeGreaterThan(copperOre.properties.hardness);
    expect(bronzeFromOres.item!.properties.hardness).toBeGreaterThan(tinOre.properties.hardness);
    expect(bronzeFromOres.recipe?.id).toBe('alloy_bronze');

    const bronzeFromIngots = engine.performAction('smelt', [tinRes.item!, copperRes.item!], {
      availableHeat: 7.5,
    });
    expect(bronzeFromIngots.success).toBe(true);
    expect(bronzeFromIngots.item?.id).toBe('bronze_ingot');

    // Kucie ostrzy (młot kamienny niezużywany)
    const copperBlade = engine.performAction('strike', [sharpStone, copperRes.item!]);
    expect(copperBlade.success).toBe(true);
    expect(copperBlade.item?.id).toBe('copper_blade');
    expect(copperBlade.item?.namePl).toBe('kute ostrze miedziane');
    expect(copperBlade.consumedInputIndices).toEqual([1]);

    const bronzeBlade = engine.performAction('strike', [sharpStone, bronzeFromOres.item!]);
    expect(bronzeBlade.success).toBe(true);
    expect(bronzeBlade.item?.id).toBe('bronze_blade');
    expect(bronzeBlade.item?.namePl).toBe('kute ostrze z brązu');
    expect(bronzeBlade.item?.tier).toBe(3);
    expect(bronzeBlade.consumedInputIndices).toEqual([1]);

    // Czysta cyna jest zbyt miękka na ostrze
    const tinForge = engine.performAction('strike', [sharpStone, tinRes.item!]);
    expect(tinForge.success).toBe(false);

    // Oprawa włóczni miedzianej i z brązu
    const copperSpear = engine.performAction('bind', [copperBlade.item!, stick, vine]);
    expect(copperSpear.success).toBe(true);
    expect(copperSpear.item?.id).toBe('copper_spear');
    expect(copperSpear.item?.namePl).toBe('miedziana włócznia');
    expect(copperSpear.item?.tier).toBe(3);

    const bronzeSpear = engine.performAction('bind', [bronzeBlade.item!, stick, vine]);
    expect(bronzeSpear.success).toBe(true);
    expect(bronzeSpear.item?.id).toBe('bronze_spear');
    expect(bronzeSpear.item?.namePl).toBe('włócznia z brązu');
    expect(bronzeSpear.item?.tier).toBe(3);
  });

  it('wytop żelaza wymaga żaru >= 9 (piec hutniczy + węgiel), po czym powstaje żelazna włócznia (tier 4)', () => {
    const ironOre = engine.createBaseItem('iron_ore');
    const coal = engine.createBaseItem('coal');
    const clay = engine.createBaseItem('clay');
    const wood = engine.createBaseItem('wood');
    const sharpStone = engine.createBaseItem('sharp_stone');
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');

    // Zbyt niska temperatura na ognisku (5.5) i samym piecu (8.0)
    const failCampfire = engine.performAction('smelt', [ironOre], { availableHeat: 5.5 });
    expect(failCampfire.success).toBe(false);
    expect(failCampfire.consumedInputIndices).toEqual([]);

    const failKilnOnly = engine.performAction('smelt', [ironOre], { availableHeat: 8.0 });
    expect(failKilnOnly.success).toBe(false);
    expect(failKilnOnly.consumedInputIndices).toEqual([]);

    // Zbudowanie pieca + węgiel drzewny/kamienny przekracza próg 9.0
    const vessel = engine.performAction('heat', [clay], { availableHeat: 5.5 }).item!;
    const kiln = engine.performAction('heat', [vessel, clay], { availableHeat: 5.5 }).item!;
    const charcoal = engine.performAction('heat', [wood], { availableHeat: 5.5 }).item!;

    const ironWithCoal = engine.performAction('smelt', [ironOre, kiln, coal]);
    expect(ironWithCoal.success).toBe(true);
    expect(ironWithCoal.item?.id).toBe('iron_bloom');
    expect(ironWithCoal.item?.namePl).toBe('żelazo dymarskie');
    expect(ironWithCoal.item?.tier).toBe(4);
    expect(ironWithCoal.consumedInputIndices).toEqual([0, 2]); // ruda + węgiel zużyte, piec zostaje!
    expect(ironWithCoal.recipe?.id).toBe('smelt_iron');

    const ironWithCharcoal = engine.performAction('smelt', [ironOre, kiln, charcoal]);
    expect(ironWithCharcoal.success).toBe(true);
    expect(ironWithCharcoal.item?.id).toBe('iron_bloom');

    const ironBlade = engine.performAction('strike', [sharpStone, ironWithCoal.item!]);
    expect(ironBlade.success).toBe(true);
    expect(ironBlade.item?.id).toBe('iron_blade');
    expect(ironBlade.item?.namePl).toBe('kute ostrze żelazne');
    expect(ironBlade.item?.tier).toBe(4);

    const ironSpear = engine.performAction('bind', [ironBlade.item!, stick, vine]);
    expect(ironSpear.success).toBe(true);
    expect(ironSpear.item?.id).toBe('iron_spear');
    expect(ironSpear.item?.namePl).toBe('żelazna włócznia');
    expect(ironSpear.item?.tier).toBe(4);
  });

  it('zachowuje ścisłą monotoniczność efektywności: stone_spear < copper_spear < bronze_spear < iron_spear', () => {
    const sharpStone = engine.createBaseItem('sharp_stone');
    const flint = engine.createBaseItem('flint');
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');
    const copperOre = engine.createBaseItem('copper_ore');
    const tinOre = engine.createBaseItem('tin_ore');
    const ironOre = engine.createBaseItem('iron_ore');

    const flintBlade = engine.performAction('strike', [sharpStone, flint]).item!;
    const stoneSpearRaw = engine.performAction('bind', [sharpStone, stick, vine]).item!;
    const stoneSpearFlint = engine.performAction('bind', [flintBlade, stick, vine]).item!;

    const copperIngot = engine.performAction('smelt', [copperOre], { availableHeat: 7.5 }).item!;
    const copperBlade = engine.performAction('strike', [sharpStone, copperIngot]).item!;
    const copperSpear = engine.performAction('bind', [copperBlade, stick, vine]).item!;

    const bronzeIngot = engine.performAction('smelt', [copperOre, tinOre], {
      availableHeat: 7.5,
    }).item!;
    const bronzeBlade = engine.performAction('strike', [sharpStone, bronzeIngot]).item!;
    const bronzeSpear = engine.performAction('bind', [bronzeBlade, stick, vine]).item!;

    const ironBloom = engine.performAction('smelt', [ironOre], { availableHeat: 9.5 }).item!;
    const ironBlade = engine.performAction('strike', [sharpStone, ironBloom]).item!;
    const ironSpear = engine.performAction('bind', [ironBlade, stick, vine]).item!;

    // Zakresy docelowe polowania
    expect(stoneSpearRaw.efficiency.hunting).toBeGreaterThanOrEqual(1.7);
    expect(stoneSpearRaw.efficiency.hunting).toBeLessThanOrEqual(2.0);
    expect(stoneSpearFlint.efficiency.hunting).toBeGreaterThanOrEqual(1.7);
    expect(stoneSpearFlint.efficiency.hunting).toBeLessThanOrEqual(2.0);
    expect(copperSpear.efficiency.hunting).toBeGreaterThanOrEqual(2.1);
    expect(copperSpear.efficiency.hunting).toBeLessThanOrEqual(2.4);
    expect(bronzeSpear.efficiency.hunting).toBeGreaterThanOrEqual(2.5);
    expect(bronzeSpear.efficiency.hunting).toBeLessThanOrEqual(2.8);
    expect(ironSpear.efficiency.hunting).toBeGreaterThanOrEqual(3.2);

    // Monotoniczność dla polowania, drwalnictwa i górnictwa
    for (const stoneSpear of [stoneSpearRaw, stoneSpearFlint]) {
      expect(stoneSpear.efficiency.hunting).toBeLessThan(copperSpear.efficiency.hunting);
      expect(copperSpear.efficiency.hunting).toBeLessThan(bronzeSpear.efficiency.hunting);
      expect(bronzeSpear.efficiency.hunting).toBeLessThan(ironSpear.efficiency.hunting);

      expect(stoneSpear.efficiency.mining).toBeLessThan(copperSpear.efficiency.mining);
      expect(copperSpear.efficiency.mining).toBeLessThan(bronzeSpear.efficiency.mining);
      expect(bronzeSpear.efficiency.mining).toBeLessThan(ironSpear.efficiency.mining);

      expect(stoneSpear.efficiency.woodcutting).toBeLessThan(copperSpear.efficiency.woodcutting);
      expect(copperSpear.efficiency.woodcutting).toBeLessThan(bronzeSpear.efficiency.woodcutting);
      expect(bronzeSpear.efficiency.woodcutting).toBeLessThan(ironSpear.efficiency.woodcutting);
    }
  });
});

describe('CraftingEngine — obsługa błędnych kombinacji i kontekstu', () => {
  it('odrzuca bezsensowne lub niepełne kombinacje z pustą tablicą consumedInputIndices', () => {
    const engine = defaultCraftingEngine;
    const berries = engine.createBaseItem('berries');
    const meat = engine.createBaseItem('meat');
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');
    const clay = engine.createBaseItem('clay');
    const ironOre = engine.createBaseItem('iron_ore');
    const coal = engine.createBaseItem('coal');
    const sharpStone = engine.createBaseItem('sharp_stone');

    const invalidCases = [
      engine.performAction('strike', []),
      engine.performAction('strike', [berries, meat]),
      engine.performAction('rub', [berries, meat]),
      engine.performAction('rub', [stick, vine]),
      engine.performAction('bind', [stick]),
      engine.performAction('bind', [berries, meat]),
      engine.performAction('heat', [clay], { availableHeat: 4.0 }),
      engine.performAction('heat', [sharpStone], { availableHeat: 9.0 }),
      engine.performAction('cook', [meat], { availableHeat: 3.5 }),
      engine.performAction('cook', [sharpStone], { availableHeat: 8.0 }),
      engine.performAction('smelt', [ironOre, coal]), // zimny węgiel bez źródła żaru nie zapala się sam
      engine.performAction('smelt', [berries], { availableHeat: 10 }),
    ];

    for (const res of invalidCases) {
      expect(res.success).toBe(false);
      expect(res.consumedInputIndices).toEqual([]);
      expect(res.item).toBeUndefined();
      expect(res.reason).toBeTruthy();
    }
  });

  it('przekazuje nextInstanceId oraz wylicza calculateEfficiency bezpośrednio', () => {
    const engine = createCraftingEngine();
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');

    let counter = 10;
    const res = engine.performAction('bind', [stick, vine], {
      availableHeat: 0,
      nextInstanceId: () => `custom_${++counter}`,
    });

    expect(res.success).toBe(true);
    expect(res.item?.instanceId).toBe('custom_11');
    expect(res.item?.recipeId).toBe(res.recipe?.id);

    const eff = calculateEfficiency(
      res.item!.properties,
      res.item!.traits,
      res.item!.tier,
    );
    expect(eff).toEqual(res.item!.efficiency);
  });
});
