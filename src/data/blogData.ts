import { CategoryName } from '../types';
import { BRAND_ASSETS } from './brandAssets';

export interface BlogArticle {
  slug: string;
  title: string;
  category: string;
  readTime: string;
  publishedAt: string;
  author: string;
  coverImage: string;
  coverAlt: string;
  excerpt: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
  }>;
  relatedCategory: CategoryName;
}

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    slug: 'how-to-style-everyday-luxury-fashion-in-lagos',
    title: 'How to Style Everyday Luxury Fashion in Lagos: Effortless Pink & Gold Confidence',
    category: 'Style Guide',
    readTime: '4 min read',
    publishedAt: 'November 2026',
    author: 'Omotuns Editorial Team',
    coverImage: BRAND_ASSETS.heroFashionEditorial,
    coverAlt: 'House of Omotuns luxury fashion styling edit',
    excerpt:
      'Discover practical ways to build an elevated Nigerian wardrobe that moves effortlessly from work meetings in Victoria Island or Ikeja to weekend celebrations without overspending.',
    relatedCategory: 'Fashion & Accessories',
    sections: [
      {
        heading: 'Start with Structured Silhouettes That Hold Their Shape',
        paragraphs: [
          'Dressing well in Lagos requires balancing timeless polish with breathable comfort suited to warm coastal weather. Instead of filling your closet with one-time outfits, focus on tailored pieces that anchor multiple looks across the week. A crisp two-piece blazer set or an A-line silk wrap dress works just as comfortably for a Tuesday client presentation as it does for a Saturday brunch.',
          'Pay close attention to fabric drape and finishing at the seams. Lightweight woven blends, soft matte satin, and structured cottons move gracefully without clinging during long commutes across town. Choosing classic cuts in blush pink, ivory, black, or champagne makes mixing and matching simple even on busy mornings.',
        ],
      },
      {
        heading: 'Let Gold-Tone Hardware and Bags Elevate Simple Outfits',
        paragraphs: [
          'The quickest way to make a minimalist outfit look intentional is thoughtful accessorizing. Pairing a plain wrap dress or tailored trousers with a structured tote or quilted crossbody bag immediately sharpens your silhouette. Stick to one metallic family—warm gold-tone buckles, rose-gold wristwatches, and subtle cat-eye sunglasses create a cohesive signature finish.',
          'At House of Omotuns, we curate handbags and footwear that hold up to everyday movement while keeping an unmistakably refined look. A medium-sized structured handbag fits your phone, charger, lipstick, and daily essentials neatly without feeling bulky.',
        ],
      },
      {
        heading: 'Transition Seamlessly from Daytime Work to Evening Celebrations',
        paragraphs: [
          'Nigerian social calendars rarely pause between office hours and evening dinners. Keep a sleek pair of strappy block heels and a statement timepiece in your tote so you can switch out of daytime flats in two minutes flat. Swap daytime frames for bold sunglasses or add a soft spritz of long-lasting floral parfum before stepping out.',
          'Smart wardrobe planning is never about owning the highest number of clothes; it is about investing in versatile pieces that make you feel confident every time you step through the door. Browse our Fashion & Accessories collection whenever you are ready to refresh your staples.',
        ],
      },
    ],
  },
  {
    slug: 'how-to-care-for-handbags-heels-and-watches',
    title: 'How to Care for Your Handbags, Strappy Heels, and Gold-Tone Watches in Humid Weather',
    category: 'Care & Maintenance',
    readTime: '5 min read',
    publishedAt: 'November 2026',
    author: 'Omotuns Editorial Team',
    coverImage: BRAND_ASSETS.prodStructuredHandbag,
    coverAlt: 'Structured luxury handbag and gold accent accessories care guide',
    excerpt:
      'Protect your structured bags, footwear, and rose-gold wristwatches from humidity, dust, and scuffs so your favorite House of Omotuns accessories stay showroom-fresh for years.',
    relatedCategory: 'Fashion & Accessories',
    sections: [
      {
        heading: 'Preventing Creases and Moisture Damage on Structured Handbags',
        paragraphs: [
          'Lagos humidity and seasonal downpours can dull leather-look finishes and weaken bag structure if items are stored carelessly. After every outing, empty receipts and loose items, then wipe the exterior gently with a dry microfiber cloth. Never leave heavy power banks or water bottles resting inside an unattended bag overnight, as uneven weight stretches stitched handles.',
          'Before placing your handbag on a shelf, stuff the interior lightly with clean acid-free tissue paper or soft cotton cloth so the corners retain their crisp architectural shape. Store each bag upright inside a breathable dust pouch rather than sealed plastic wraps that trap damp air.',
        ],
      },
      {
        heading: 'Keeping Heels and Platform Sneakers Clean After Every Wear',
        paragraphs: [
          'Dusty streets and sudden rain showers quickly wear down shoe soles and straps when dirt settles into stitching. Gently brush dry dust from soles and wipe straps with a slightly damp cloth immediately after returning home. Let damp shoes air-dry naturally away from direct afternoon sunlight or heat sources, which can warp adhesives and stiffen soft linings.',
          'For white or pastel platform sneakers, use mild soapy water on a soft toothbrush along the rubber midsole only, then pat dry with a clean towel. Rotating between two pairs during the workweek allows each pair to breathe properly between wears.',
        ],
      },
      {
        heading: 'Preserving Shine on Gold-Tone Jewelry and Wristwatches',
        paragraphs: [
          'Perfumes, body oils, and hand lotions are the top culprits behind cloudy metal hardware and faded plating. Make it a habit to apply skincare and fragrance first, allow three minutes for absorption, and put on your wristwatch, bracelets, and earrings last.',
          'Once a week, polish watch cases and clasps with an ultra-soft dry lens cloth to remove natural skin oils. Store jewelry and watches in separate compartments so buckles and bracelets never scratch glass watch faces. Avoid wearing delicate plated pieces during dishwashing, swimming, or strenuous workouts where sweat and harsh detergents speed up tarnishing.',
          'When traveling across Nigeria, pack rings, earrings, and wristwatches inside padded velvet travel cases instead of tossing them loosely into side pockets. Five minutes of thoughtful care after each outing keeps your House of Omotuns accessories looking crisp, radiant, and ready for any celebration.',
        ],
      },
    ],
  },
  {
    slug: 'complete-lagos-and-nigeria-delivery-guide',
    title: 'Complete Lagos & Nationwide Nigeria Delivery Guide: Doorstep Dispatch, Waybill & Store Pickup',
    category: 'Shopping Guide',
    readTime: '4 min read',
    publishedAt: 'November 2026',
    author: 'Omotuns Logistics Desk',
    coverImage: BRAND_ASSETS.prodPinkBlazerSet,
    coverAlt: 'House of Omotuns packaged fashion order ready for Lagos and nationwide delivery',
    excerpt:
      'Everything you need to know about ordering from House of Omotuns across Lagos, Ogun State, Abuja, Port Harcourt, and beyond — including timelines, bank transfer verification, and free store pickup.',
    relatedCategory: 'New Arrivals',
    sections: [
      {
        heading: 'Fast Doorstep Delivery Across Lagos & Neighboring Ogun Routes',
        paragraphs: [
          'Whether you live on Lagos Island, Ikeja, Lekki, Surulere, Ojokoro, or nearby Ifo and Sango-Ota corridors, our dispatch network makes receiving your order effortless. Standard Lagos & Ifo/Sango doorstep delivery arrives within 1 to 2 business days after your bank transfer payment is verified, at a flat rate of ₦3,000.',
          'Orders placed above our free delivery threshold qualify automatically for ₦0 shipping at checkout. Before our rider heads out, our team confirms your phone number and landmark directions so handover is smooth and punctual.',
        ],
      },
      {
        heading: 'How Interstate Waybill Delivery Works Outside Lagos',
        paragraphs: [
          'Shoppers in Abuja (FCT), Rivers, Oyo, Enugu, Kano, Anambra, Delta, and other Nigerian states receive orders securely within 2 to 4 business days via trusted park waybill partners. Interstate shipping is structured transparently at checkout (₦5,500 standard delivery plus ₦500 park handling fee), with full packaging protection around fragile items, eyewear, and appliances.',
          'Once your package is handed over at the dispatch terminal, we update your live order status to Shipped inside your Account & Order Tracking page and share waybill details so you know exactly when to expect arrival.',
        ],
      },
      {
        heading: 'Free Store Pickup in Ojokoro, Lagos & Bank Transfer Verification',
        paragraphs: [
          'Prefer picking up your parcel in person or saving completely on shipping fees? Choose Store Pickup at checkout for ₦0 and collect your verified order at our showroom: No. 10, Oke Street, Ahmadiyah Bus-Stop, Ojokoro LCDA, Lagos State (Monday to Saturday, 10:00 AM to 5:00 PM). Simply present your Order Reference number when arriving so our staff can hand over your sealed parcel promptly.',
          'To keep every order secure and free from hidden card surcharges, all payments are made via direct Bank Transfer to Moniepoint (OMOTUNS BEAUTY WORLD · 5362806791). Upload a clear screenshot or PDF of your transfer receipt at checkout, and our team verifies and confirms your order promptly. Once confirmed, you can track every milestone in real time from Processing through Shipped and Delivered directly on our Track Order page.',
          'If you ever need urgent help updating your delivery phone number or switching from doorstep dispatch to store pickup before your rider leaves, reach us straight away on WhatsApp at +234 802 666 4757 or call +234 808 372 3275.',
        ],
      },
    ],
  },
  {
    slug: 'smart-kitchen-upgrade-guide-nigerian-homes',
    title: 'Smart Kitchen Upgrade Guide: Choosing Air Fryers, Blenders & Vacuum Flasks for Nigerian Homes',
    category: 'Home & Living',
    readTime: '5 min read',
    publishedAt: 'November 2026',
    author: 'Omotuns Editorial Team',
    coverImage: BRAND_ASSETS.prodAirFryerKitchen,
    coverAlt: 'Modern kitchen air fryer and countertop appliances from House of Omotuns',
    excerpt:
      'Save cooking time, reduce oil usage, and keep family meals hot all day by picking durable kitchen appliances and insulated flasks suited to busy Nigerian households.',
    relatedCategory: 'Home & Kitchen Utensils & Appliances',
    sections: [
      {
        heading: 'Why Digital Air Fryers Have Become a Nigerian Kitchen Essential',
        paragraphs: [
          'From crisp plantain and roasted yam to golden spiced chicken and suya-inspired skewers, modern air fryers deliver restaurant-style crunch with up to 80 percent less cooking oil. Rapid hot-air circulation cuts preparation time significantly compared to traditional ovens, helping families get dinner ready faster after long workdays.',
          'When shopping for an air fryer, look for a non-stick detachable basket that cleans cleanly in warm soapy water, clear digital temperature presets, and an automatic shut-off timer. Always leave at least four inches of clearance behind the exhaust vent on your kitchen counter for safe airflow.',
        ],
      },
      {
        heading: 'Investing in Blenders, Breakfast Makers, and Everyday Utensils',
        paragraphs: [
          'Reliable Nigerian kitchens rely on high-torque blenders capable of handling pepper mixes, smoothies, and whole grains without overheating. Check for stainless steel multi-blade assemblies and sturdy locking lids so blending stays clean and spill-free.',
          'Pairing heavy-duty prep appliances with practical toaster machines, compact breakfast makers, and balanced stainless cutlery turns hurried weekday mornings into calm, organized routines.',
        ],
      },
      {
        heading: 'Insulated Food Flasks and Water Bottles That Keep Temperatures Locked',
        paragraphs: [
          'Whether packing warm rice and stew for school or carrying chilled water through Lagos traffic, double-walled vacuum flasks make all the difference. Stainless steel interiors resist flavor transfer between meals and keep food piping hot for hours without needing a microwave.',
          'Before filling a food flask with hot meals, pre-warm the inside with hot water for two minutes and pour it out—this simple trick noticeably extends heat retention until lunchtime. Wash silicone lid rings gently with warm water and baking soda once a week so seals stay odor-free and completely leak-proof inside bags.',
          'Finally, keep heavy kitchen electronics connected through a reliable surge protector and wipe exterior stainless finishes with a soft cloth after daily cooking. Investing in well-built appliances and utensils from House of Omotuns turns everyday family cooking into a faster, cleaner, and far more enjoyable routine.',
        ],
      },
    ],
  },
  {
    slug: 'beauty-wellness-and-kiddies-shopping-checklist',
    title: 'Beauty, Wellness & Kiddies Shopping Checklist: Finding Everyday Value Without Compromise',
    category: 'Family & Lifestyle',
    readTime: '4 min read',
    publishedAt: 'November 2026',
    author: 'Omotuns Editorial Team',
    coverImage: BRAND_ASSETS.prodBeautyPerfumeJewelry,
    coverAlt: 'Beauty perfumes, jewelry, and wellness essentials curated by House of Omotuns',
    excerpt:
      'A smart family shopping checklist covering long-lasting fragrances, home health monitors, rechargeable cooling power, and durable kids essentials all in one trusted boutique.',
    relatedCategory: 'Beauty & Wellness',
    sections: [
      {
        heading: 'Elevate Self-Care with Long-Lasting Scents & Home Wellness Tools',
        paragraphs: [
          'Personal care goes far beyond dressing up for special occasions. Having a signature fragrance, relaxing neck or body massagers after long commutes, and an easy-to-read blood pressure monitor at home supports everyday peace of mind for adults and parents alike.',
          'Apply eau de parfum lightly on pulse points—wrists, behind the ears, and collarbones—rather than rubbing wrists together, which breaks down top fragrance notes prematurely. Store bottles away from bathroom steam to keep scents rich and balanced.',
        ],
      },
      {
        heading: 'Practical Back-to-School & Baby Gear Parents Rely On',
        paragraphs: [
          'Children grow quickly and put school bags, lunch boxes, water bottles, and outfits through daily stress tests. Choosing leak-proof food flasks, reinforced school packs, educational kiddies tablets, and breathable cotton outfits saves parents from mid-term replacements.',
          'Look for rounded safety edges on kids bottles, easy-snap latches small hands can open independently at break time, and soft breathable fabrics gentle on active skin.',
        ],
      },
      {
        heading: 'Prepare for Uninterrupted Home Comfort & Backup Power',
        paragraphs: [
          'Comfort at home also means staying cool and connected regardless of power schedules. High-capacity power banks, bright rechargeable lamps, and quiet rechargeable standing fans give households dependable backup for study time, remote work, and restful nights.',
          'Look for rechargeable fans with multi-speed airflow controls and built-in USB charging ports so phones stay topped up overnight, and charge backup batteries fully before storms or heavy usage days. Keeping one compact rechargeable lamp per bedroom ensures homework and evening routines never stall.',
          'At House of Omotuns, bringing fashion, beauty, kitchen essentials, kiddies gear, and home power together under one roof means you can bundle everything in one verified cart and qualify more easily for free delivery. Whether shopping for your home in Lagos or sending thoughtful family gifts anywhere across Nigeria, smart planning stretches every Naira further without compromising on quality. Visit our Ojokoro showroom or message our team anytime for friendly stock advice before you place your order.',
        ],
      },
    ],
  },
];
