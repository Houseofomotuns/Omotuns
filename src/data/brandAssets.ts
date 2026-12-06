import heroFashionEditorial from '../assets/images/hero_fashion_editorial_1795724914577.jpg';
import logoLightPink from '../assets/images/logo_light_pink_1795728688180.jpg';
import prodAirFryerKitchen from '../assets/images/prod_air_fryer_kitchen_1795807526587.jpg';
import prodBeautyPerfumeJewelry from '../assets/images/prod_beauty_perfume_jewelry_1795807527025.jpg';
import prodCateyeSunglasses from '../assets/images/prod_cateye_sunglasses_1795724915981.jpg';
import prodGoldWireGlasses from '../assets/images/prod_gold_wire_glasses_1795724916453.jpg';
import prodKiddiesOutfit from '../assets/images/prod_kiddies_outfit_1795724947997.jpg';
import prodKiddiesTabletSchool from '../assets/images/prod_kiddies_tablet_school_1795807527720.jpg';
import prodMonogramCap from '../assets/images/prod_monogram_cap_1795724917092.jpg';
import prodPinkBlazerSet from '../assets/images/prod_pink_blazer_set_1795724914660.jpg';
import prodPlatformSneakers from '../assets/images/prod_platform_sneakers_1795724917871.jpg';
import prodQuiltedToteBag from '../assets/images/prod_quilted_tote_bag_1795724915448.jpg';
import prodRechargeableFanPower from '../assets/images/prod_rechargeable_fan_power_1795807527123.jpg';
import prodRosegoldWatch from '../assets/images/prod_rosegold_watch_1795724918712.jpg';
import prodSilkWrapDress from '../assets/images/prod_silk_wrap_dress_1795724915458.jpg';
import prodStrappyHeels from '../assets/images/prod_strappy_heels_1795724917957.jpg';
import prodStructuredHandbag from '../assets/images/prod_structured_handbag_1795724917148.jpg';

export const BRAND_ASSETS = {
  heroFashionEditorial,
  logoLightPink,
  prodAirFryerKitchen,
  prodBeautyPerfumeJewelry,
  prodCateyeSunglasses,
  prodGoldWireGlasses,
  prodKiddiesOutfit,
  prodKiddiesTabletSchool,
  prodMonogramCap,
  prodPinkBlazerSet,
  prodPlatformSneakers,
  prodQuiltedToteBag,
  prodRechargeableFanPower,
  prodRosegoldWatch,
  prodSilkWrapDress,
  prodStrappyHeels,
  prodStructuredHandbag,
} as const;

const LEGACY_SRC_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/hero_fashion_editorial_1795724914577.jpg': heroFashionEditorial,
  '/src/assets/images/logo_light_pink_1795728688180.jpg': logoLightPink,
  '/src/assets/images/prod_air_fryer_kitchen_1795807526587.jpg': prodAirFryerKitchen,
  '/src/assets/images/prod_beauty_perfume_jewelry_1795807527025.jpg': prodBeautyPerfumeJewelry,
  '/src/assets/images/prod_cateye_sunglasses_1795724915981.jpg': prodCateyeSunglasses,
  '/src/assets/images/prod_gold_wire_glasses_1795724916453.jpg': prodGoldWireGlasses,
  '/src/assets/images/prod_kiddies_outfit_1795724947997.jpg': prodKiddiesOutfit,
  '/src/assets/images/prod_kiddies_tablet_school_1795807527720.jpg': prodKiddiesTabletSchool,
  '/src/assets/images/prod_monogram_cap_1795724917092.jpg': prodMonogramCap,
  '/src/assets/images/prod_pink_blazer_set_1795724914660.jpg': prodPinkBlazerSet,
  '/src/assets/images/prod_platform_sneakers_1795724917871.jpg': prodPlatformSneakers,
  '/src/assets/images/prod_quilted_tote_bag_1795724915448.jpg': prodQuiltedToteBag,
  '/src/assets/images/prod_rechargeable_fan_power_1795807527123.jpg': prodRechargeableFanPower,
  '/src/assets/images/prod_rosegold_watch_1795724918712.jpg': prodRosegoldWatch,
  '/src/assets/images/prod_silk_wrap_dress_1795724915458.jpg': prodSilkWrapDress,
  '/src/assets/images/prod_strappy_heels_1795724917957.jpg': prodStrappyHeels,
  '/src/assets/images/prod_structured_handbag_1795724917148.jpg': prodStructuredHandbag,
};

export function resolveBrandAssetUrl(rawUrl?: string | null): string {
  const clean = (rawUrl || '').trim();
  if (!clean) return prodPinkBlazerSet;
  return LEGACY_SRC_ASSET_MAP[clean] || clean;
}
