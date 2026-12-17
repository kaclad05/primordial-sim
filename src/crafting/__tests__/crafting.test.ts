import { describe, expect, it } from 'vitest';
import {
  BASE_MATERIALS,
  calculateEfficiency,
  createCraftingEngine,
  defaultCraftingEngine,
} from '../index';

describe('CraftingEngine — materiały bazowe i efektywność', () => {
  const engine = createCraftingEngine();

  it('definiuje wszystkie 18 startowych surowców naturalnych (tier 0, właściwości 0–10)', () => {
    const materials = engine.getBaseMaterials();
    expect(materials).toHaveLength(18);
    expect(BASE_MATERIALS).toHaveLength(18);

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
      'bone',
      'wild_grain',
      'quartz_sand',
      'herbs',
      'milk',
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

  it('roznieca ogień przez hubkę (tinder), krzesanie iskier (strike) i tarcie (rub)', () => {
    const flint = engine.createBaseItem('flint');
    const wood = engine.createBaseItem('wood');
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');

    // Bez hubki samo krzesanie lub tarcie drewna nie daje ognia
    expect(engine.performAction('strike', [flint, wood]).success).toBe(false);
    expect(engine.performAction('rub', [stick, wood]).success).toBe(false);

    const tinderRes = engine.performAction('rub', [stick, vine]);
    expect(tinderRes.success).toBe(true);
    expect(tinderRes.item?.id).toBe('tinder');
    const tinderA = tinderRes.item!;
    const tinderB = engine.performAction('rub', [stick, vine]).item!;
    const tinderC = engine.performAction('rub', [stick, vine]).item!;

    const sparkA = engine.performAction('strike', [flint, tinderA]);
    const sparkB = engine.performAction('strike', [tinderB, flint]);

    expect(sparkA.success).toBe(true);
    expect(sparkA.item?.id).toBe('fire');
    expect(sparkA.item?.namePl).toBe('ogień');
    expect(sparkA.item?.tier).toBe(1);
    expect(sparkA.item?.traits).toContain('thermal_source');
    expect(sparkA.item?.efficiency.heatOutput).toBe(5.5);
    expect(sparkA.item?.efficiency.winterSurvival).toBeGreaterThanOrEqual(18);
    expect(sparkA.item?.efficiency.winterSurvival).toBeLessThanOrEqual(35);
    expect(sparkA.consumedInputIndices).toEqual([1]); // hubka zużyta, flint zostaje
    expect(sparkA.recipe?.id).toBe('discover_fire');

    expect(sparkB.success).toBe(true);
    expect(sparkB.consumedInputIndices).toEqual([0]); // hubka zużyta
    expect(sparkB.recipe?.inputIds).toEqual(sparkA.recipe?.inputIds);

    const friction = engine.performAction('rub', [tinderC, wood]);
    expect(friction.success).toBe(true);
    expect(friction.item?.id).toBe('fire');
    expect(friction.recipe?.id).toBe('discover_fire');
    expect(friction.consumedInputIndices).toEqual([0]); // hubka zużyta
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
    expect(spearFromHaft.item?.id).toBe('stone_pickaxe');
    expect(spearFromHaft.item?.namePl).toBe('kamienny kilof');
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
    expect(curedGarmentRes.item?.efficiency.winterSurvival).toBeLessThanOrEqual(35);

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

  it('lepi i wypala naczynie ceramiczne, węgiel drzewny oraz buduje piec hutniczy z miechem (heat)', () => {
    const clay = engine.createBaseItem('clay');
    const wood = engine.createBaseItem('wood');
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');
    const flint = engine.createBaseItem('flint');
    const hide = engine.createBaseItem('hide');

    const tinder = engine.performAction('rub', [stick, vine]).item!;
    const fire = engine.performAction('strike', [flint, tinder]).item!;

    // Uformowanie gliny przed wypaleniem
    const shapedClay = engine.performAction('rub', [clay, stick]);
    expect(shapedClay.success).toBe(true);
    expect(shapedClay.item?.id).toBe('shaped_clay');

    // Witryfikacja uformowanej gliny przy użyciu ognia w inputs (ogień nie jest zużywany)
    const ceramicRes = engine.performAction('heat', [shapedClay.item!, fire]);
    expect(ceramicRes.success).toBe(true);
    expect(ceramicRes.item?.id).toBe('ceramic_vessel');
    expect(ceramicRes.item?.namePl).toBe('naczynie ceramiczne');
    expect(ceramicRes.item?.tier).toBe(2);
    expect(ceramicRes.item?.traits).toContain('ceramic');
    expect(ceramicRes.item?.traits).toContain('container');
    expect(ceramicRes.consumedInputIndices).toEqual([0]); // tylko uformowana glina zużyta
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

    // Miech skórzany -> Budowa pieca hutniczego (ceramika + miech skórzany)
    const curedHide = engine.performAction('rub', [hide, flint]).item!;
    const bellows = engine.performAction('bind', [curedHide, wood]);
    expect(bellows.success).toBe(true);
    expect(bellows.item?.id).toBe('leather_bellows');

    const kilnRes = engine.performAction('heat', [ceramicRes.item!, bellows.item!], { availableHeat: 5.0 });
    expect(kilnRes.success).toBe(true);
    expect(kilnRes.item?.id).toBe('kiln_furnace');
    expect(kilnRes.item?.namePl).toBe('piec hutniczy');
    expect(kilnRes.item?.tier).toBe(2);
    expect(kilnRes.item?.traits).toContain('thermal_source');
    expect(kilnRes.item?.traits).toContain('ceramic');
    expect(kilnRes.item?.efficiency.heatOutput).toBe(8.0);
    expect(kilnRes.recipe?.id).toBe('build_kiln_furnace');

    // Wypalanie uformowanej gliny wewnątrz istniejącego pieca nie buduje drugiego pieca, lecz wypala naczynie
    const shapedClay2 = engine.performAction('rub', [clay, stick]).item!;
    const bakeInKiln = engine.performAction('heat', [shapedClay2, kilnRes.item!]);
    expect(bakeInKiln.success).toBe(true);
    expect(bakeInKiln.item?.id).toBe('ceramic_vessel');
    expect(bakeInKiln.consumedInputIndices).toEqual([0]);
  });

  it('piecze mięso, praży jagody i gotuje gulasz nie zużywając naczynia (cook)', () => {
    const meat = engine.createBaseItem('meat');
    const berries = engine.createBaseItem('berries');
    const clay = engine.createBaseItem('clay');
    const stick = engine.createBaseItem('stick');
    const shaped = engine.performAction('rub', [clay, stick]).item!;
    const ceramicVessel = engine.performAction('heat', [shaped], { availableHeat: 5.5 }).item!;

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
    const tinder = engine.performAction('rub', [stick, vine]).item!;
    const fire = engine.performAction('strike', [flint, tinder]).item!;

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

    // Surowe rudy nie łączą się bezpośrednio w brąz — wymagane przetopione sztabki
    const bronzeFromOresFail = engine.performAction('smelt', [copperOre, tinOre], {
      availableHeat: 7.5,
    });
    expect(bronzeFromOresFail.success).toBe(false);

    const bronzeFromIngots = engine.performAction('smelt', [tinRes.item!, copperRes.item!], {
      availableHeat: 7.5,
    });
    expect(bronzeFromIngots.success).toBe(true);
    expect(bronzeFromIngots.item?.id).toBe('bronze_ingot');
    expect(bronzeFromIngots.item?.namePl).toBe('brąz');
    expect(bronzeFromIngots.item?.tier).toBe(3);
    expect(bronzeFromIngots.item!.properties.hardness).toBeGreaterThan(copperOre.properties.hardness);
    expect(bronzeFromIngots.item!.properties.hardness).toBeGreaterThan(tinOre.properties.hardness);
    expect(bronzeFromIngots.recipe?.id).toBe('alloy_bronze');

    // Kucie ostrzy (młot kamienny niezużywany)
    const copperBlade = engine.performAction('strike', [sharpStone, copperRes.item!]);
    expect(copperBlade.success).toBe(true);
    expect(copperBlade.item?.id).toBe('copper_blade');
    expect(copperBlade.item?.namePl).toBe('kute ostrze miedziane');
    expect(copperBlade.consumedInputIndices).toEqual([1]);

    const bronzeBlade = engine.performAction('strike', [sharpStone, bronzeFromIngots.item!]);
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

    // Zbudowanie pieca z uformowanej ceramiki i miecha skórzanego + węgiel drzewny/kamienny przekracza próg 9.0
    const hide = engine.createBaseItem('hide');
    const flint = engine.createBaseItem('flint');
    const shaped = engine.performAction('rub', [clay, stick]).item!;
    const vessel = engine.performAction('heat', [shaped], { availableHeat: 5.5 }).item!;
    const curedHide = engine.performAction('rub', [hide, flint]).item!;
    const bellows = engine.performAction('bind', [curedHide, wood]).item!;
    const kiln = engine.performAction('heat', [vessel, bellows], { availableHeat: 5.5 }).item!;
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
    const copperIngot2 = engine.performAction('smelt', [copperOre], { availableHeat: 7.5 }).item!;
    const tinIngot = engine.performAction('smelt', [tinOre], { availableHeat: 6.5 }).item!;
    const copperBlade = engine.performAction('strike', [sharpStone, copperIngot]).item!;
    const copperSpear = engine.performAction('bind', [copperBlade, stick, vine]).item!;

    const bronzeIngot = engine.performAction('smelt', [copperIngot2, tinIngot], {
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
      engine.performAction('rub', [ironOre, berries]),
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

describe('CraftingEngine — Faza 1: konserwacja żywności, rolnictwo, kość, łuk i Tier 5', () => {
  const engine = createCraftingEngine();

  it('wędzi mięso, suszy jagody, miele ziarno na mąkę i wypieka chleb', () => {
    const meat = engine.createBaseItem('meat');
    const berries = engine.createBaseItem('berries');
    const grain = engine.createBaseItem('wild_grain');
    const stone = engine.createBaseItem('sharp_stone');

    const smoked = engine.performAction('heat', [meat], { availableHeat: 4.5 });
    expect(smoked.success).toBe(true);
    expect(smoked.item?.id).toBe('smoked_meat');
    expect(smoked.item?.traits).toContain('preserved_food');

    const dried = engine.performAction('heat', [berries], { availableHeat: 4.5 });
    expect(dried.success).toBe(true);
    expect(dried.item?.id).toBe('dried_berries');
    expect(dried.item?.traits).toContain('preserved_food');

    const flour = engine.performAction('rub', [grain, stone], { availableHeat: 0 });
    expect(flour.success).toBe(true);
    expect(flour.item?.id).toBe('flour');
    expect(flour.item?.traits).toContain('preserved_food');

    const dough = engine.performAction('rub', [flour.item!, berries], { availableHeat: 0 });
    expect(dough.success).toBe(true);
    expect(dough.item?.id).toBe('bread_dough');

    const bread = engine.performAction('cook', [dough.item!], { availableHeat: 5.0 });
    expect(bread.success).toBe(true);
    expect(bread.item?.id).toBe('bread');
    expect(bread.item?.tier).toBe(2);
    expect(bread.item?.traits).toContain('preserved_food');
  });

  it('tworzy kościane ostrze, łuk z strzałami oraz spichlerz', () => {
    const bone = engine.createBaseItem('bone');
    const flint = engine.createBaseItem('flint');
    const stick = engine.createBaseItem('stick');
    const vine = engine.createBaseItem('vine');
    const wood = engine.createBaseItem('wood');
    const clay = engine.createBaseItem('clay');

    const boneBlade = engine.performAction('strike', [bone, flint]);
    expect(boneBlade.success).toBe(true);
    expect(boneBlade.item?.id).toBe('bone_blade');

    const cordage = engine.performAction('rub', [vine, vine]).item!;
    const bow = engine.performAction('bind', [stick, cordage, boneBlade.item!]);
    expect(bow.success).toBe(true);
    expect(bow.item?.id).toBe('hunting_bow');
    expect(bow.item?.traits).toContain('ranged_weapon');
    expect(bow.item?.efficiency.hunting).toBeGreaterThan(1.5);

    const shaped = engine.performAction('rub', [clay, stick]).item!;
    const vessel = engine.performAction('heat', [shaped], { availableHeat: 5.5 }).item!;
    const granary = engine.performAction('bind', [vessel, wood]);
    expect(granary.success).toBe(true);
    expect(granary.item?.id).toBe('granary_structure');
    expect(granary.item?.traits).toContain('granary');
  });

  it('odkrywa Tier 5: szkło, koło i wóz kołowy, ciosany kamień i budowlę oraz rylec, tabliczkę i zwój', () => {
    const sand = engine.createBaseItem('quartz_sand');
    const wood = engine.createBaseItem('wood');
    const clay = engine.createBaseItem('clay');
    const flint = engine.createBaseItem('flint');
    const hide = engine.createBaseItem('hide');
    const copperOre = engine.createBaseItem('copper_ore');
    const tinOre = engine.createBaseItem('tin_ore');

    const glassFail = engine.performAction('smelt', [sand], { availableHeat: 7.0 });
    expect(glassFail.success).toBe(false);

    const glass = engine.performAction('smelt', [sand], { availableHeat: 9.5 });
    expect(glass.success).toBe(true);
    expect(glass.item?.id).toBe('glass_vessel');
    expect(glass.item?.tier).toBe(5);

    const copper = engine.performAction('smelt', [copperOre], { availableHeat: 7.5 }).item!;
    const copper2 = engine.performAction('smelt', [copperOre], { availableHeat: 7.5 }).item!;
    const tin = engine.performAction('smelt', [tinOre], { availableHeat: 6.5 }).item!;
    const bronze = engine.performAction('smelt', [copper, tin], { availableHeat: 8.0 }).item!;
    const bronzeBlade = engine.performAction('strike', [flint, bronze]).item!;

    const wheel1 = engine.performAction('strike', [wood, bronzeBlade]);
    expect(wheel1.success).toBe(true);
    expect(wheel1.item?.id).toBe('wooden_wheel');
    const wheel2 = engine.performAction('strike', [wood, bronzeBlade]).item!;

    const cart = engine.performAction('bind', [wheel1.item!, wheel2, copper2]);
    expect(cart.success).toBe(true);
    expect(cart.item?.id).toBe('wheeled_cart');
    expect(cart.item?.tier).toBe(5);

    const dressed1 = engine.performAction('strike', [flint, bronzeBlade]);
    expect(dressed1.success).toBe(true);
    expect(dressed1.item?.id).toBe('dressed_stone');
    const dressed2 = engine.performAction('strike', [flint, bronzeBlade]).item!;
    const mortar = engine.performAction('rub', [clay, sand]);
    expect(mortar.success).toBe(true);
    expect(mortar.item?.id).toBe('lime_mortar');

    const stoneBuilding = engine.performAction('bind', [dressed1.item!, dressed2, mortar.item!]);
    expect(stoneBuilding.success).toBe(true);
    expect(stoneBuilding.item?.id).toBe('stone_building');
    expect(stoneBuilding.item?.tier).toBe(5);

    const whetstone = engine.performAction('rub', [flint, sand]).item!;
    const stylus = engine.performAction('strike', [copper2, whetstone]);
    expect(stylus.success).toBe(true);
    expect(stylus.item?.id).toBe('stylus');

    const tablet = engine.performAction('strike', [clay, stylus.item!]);
    expect(tablet.success).toBe(true);
    expect(tablet.item?.id).toBe('clay_tablet');
    expect(tablet.item?.tier).toBe(5);
    expect(tablet.item?.traits).toContain('written_record');

    const curedHide = engine.performAction('rub', [hide, flint]).item!;
    const scroll = engine.performAction('bind', [curedHide, tablet.item!]);
    expect(scroll.success).toBe(true);
    expect(scroll.item?.id).toBe('leather_scroll');
    expect(scroll.item?.tier).toBe(5);
    expect(scroll.item?.traits).toContain('written_record');
  });

  it('wytwarza poboczne technologie poprawiające jakość życia (pochodnia, kosz, płaszcz, osełka, zioła, cegła, stal, lampka, palenisko, żarna, sidła, wino)', () => {
    const stick = engine.createBaseItem('stick');
    const wood = engine.createBaseItem('wood');
    const coal = engine.createBaseItem('coal');
    const vine = engine.createBaseItem('vine');
    const flint = engine.createBaseItem('flint');
    const sand = engine.createBaseItem('quartz_sand');
    const clay = engine.createBaseItem('clay');
    const meat = engine.createBaseItem('meat');
    const hide = engine.createBaseItem('hide');
    const herbs = engine.createBaseItem('herbs');
    const berries = engine.createBaseItem('berries');
    const bone = engine.createBaseItem('bone');
    const ironOre = engine.createBaseItem('iron_ore');

    const torch = engine.performAction('bind', [stick, coal]);
    expect(torch.success).toBe(true);
    expect(torch.item?.id).toBe('torch');
    expect(torch.item?.efficiency.winterSurvival).toBeGreaterThan(10);

    const basket = engine.performAction('bind', [vine, vine, stick]);
    expect(basket.success).toBe(true);
    expect(basket.item?.id).toBe('woven_basket');

    const whetstone = engine.performAction('rub', [flint, sand]);
    expect(whetstone.success).toBe(true);
    expect(whetstone.item?.id).toBe('whetstone');

    const poultice = engine.performAction('rub', [herbs, flint]);
    expect(poultice.success).toBe(true);
    expect(poultice.item?.id).toBe('herbal_poultice');

    const shaped = engine.performAction('rub', [clay, stick]).item!;
    const vessel = engine.performAction('heat', [shaped], { availableHeat: 5.5 }).item!;
    const tea = engine.performAction('cook', [herbs, vessel], { availableHeat: 4.5 });
    expect(tea.success).toBe(true);
    expect(tea.item?.id).toBe('herbal_tea');

    const brick = engine.performAction('heat', [clay, sand], { availableHeat: 6.0 });
    expect(brick.success).toBe(true);
    expect(brick.item?.id).toBe('fired_brick');

    const lamp = engine.performAction('bind', [vessel, meat]);
    expect(lamp.success).toBe(true);
    expect(lamp.item?.id).toBe('oil_lamp');

    const curedHide = engine.performAction('rub', [hide, flint]).item!;
    const cloak = engine.performAction('bind', [curedHide, vine]);
    expect(cloak.success).toBe(true);
    expect(cloak.item?.id).toBe('fur_cloak');
    expect(cloak.item?.tier).toBe(2);

    const ironBloom = engine.performAction('smelt', [ironOre], { availableHeat: 9.5 }).item!;
    const steel = engine.performAction('smelt', [ironBloom, coal], { availableHeat: 9.5 });
    expect(steel.success).toBe(true);
    expect(steel.item?.id).toBe('steel_ingot');
    expect(steel.item?.tier).toBe(5);

    const hearth = engine.performAction('bind', [flint, flint, wood]);
    expect(hearth.success).toBe(true);
    expect(hearth.item?.id).toBe('stone_hearth');

    const quern = engine.performAction('bind', [flint, flint, stick]);
    expect(quern.success).toBe(true);
    expect(quern.item?.id).toBe('stone_quern');

    const cordage = engine.performAction('rub', [vine, vine]).item!;
    const snare = engine.performAction('bind', [stick, cordage]);
    expect(snare.success).toBe(true);
    expect(snare.item?.id).toBe('snare_trap');

    const wine = engine.performAction('rub', [berries, vessel]);
    expect(wine.success).toBe(true);
    expect(wine.item?.id).toBe('fermented_berries');

    const amulet = engine.performAction('bind', [bone, vine]);
    expect(amulet.success).toBe(true);
    expect(amulet.item?.id).toBe('bone_amulet');

    const glass = engine.performAction('smelt', [sand], { availableHeat: 9.5 }).item!;
    const beads = engine.performAction('bind', [glass, vine]);
    expect(beads.success).toBe(true);
    expect(beads.item?.id).toBe('glass_beads');
  });

  it('wytwarza wyspecjalizowane narzędzia (włócznia, siekiera, kilof, sierp) dla różnych materiałów', () => {
    const flint = engine.createBaseItem('flint');
    const sharpStone = engine.createBaseItem('sharp_stone');
    const stick = engine.createBaseItem('stick');
    const wood = engine.createBaseItem('wood');
    const vine = engine.createBaseItem('vine');
    const bone = engine.createBaseItem('bone');

    const blade = engine.performAction('strike', [sharpStone, flint]).item!;
    const boundHaft = engine.performAction('bind', [stick, vine]).item!;

    const spear = engine.performAction('bind', [blade, stick, vine]);
    expect(spear.success).toBe(true);
    expect(spear.item?.id).toBe('stone_spear');

    const axe = engine.performAction('bind', [blade, wood, vine]);
    expect(axe.success).toBe(true);
    expect(axe.item?.id).toBe('stone_axe');

    const pickaxe = engine.performAction('bind', [blade, boundHaft]);
    expect(pickaxe.success).toBe(true);
    expect(pickaxe.item?.id).toBe('stone_pickaxe');

    const sickle = engine.performAction('bind', [blade, bone, vine]);
    expect(sickle.success).toBe(true);
    expect(sickle.item?.id).toBe('stone_sickle');

    const hoe = engine.performAction('bind', [wood, bone]);
    expect(hoe.success).toBe(true);
    expect(hoe.item?.id).toBe('wooden_hoe');
    expect(hoe.item?.efficiency.farming).toBeGreaterThan(1.4);

    const clay = engine.createBaseItem('clay');
    const shaped = engine.performAction('rub', [clay, stick]).item!;
    const vessel = engine.performAction('heat', [shaped], { availableHeat: 5.5 }).item!;
    const milk = engine.createBaseItem('milk');
    const cheese = engine.performAction('rub', [milk, vessel]);
    expect(cheese.success).toBe(true);
    expect(cheese.item?.id).toBe('cheese');
    expect(cheese.item?.traits).toContain('preserved_food');
    expect(cheese.consumedInputIndices).toEqual([0]); // tylko mleko zużyte, naczynie zostaje
  });
});


