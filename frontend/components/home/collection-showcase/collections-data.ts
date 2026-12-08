export interface CollectionShowcaseItem {
  id: string;
  indexLabel: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  feel: string;
  occasion: string;
  image: string;
  href: string;
}

export const COLLECTION_AUTOPLAY_MS = 5000;
export const COLLECTION_INTERACTION_RESUME_MS = 2500;

export const SIGNATURE_COLLECTIONS: readonly CollectionShowcaseItem[] = [
  {
    id: "kanjivaram",
    indexLabel: "01",
    name: "Kanjivaram Silk",
    shortName: "Kanjivaram",
    tagline: "The Queen of Silks",
    description:
      "A masterpiece of heritage craftsmanship, Kanjivaram sarees are hand-woven in gold-dipped silver threads. Known for their structured drape, vibrant double-shades, and majestic contrast borders, they embody the pinnacle of South Indian bridal couture.",
    feel: "Heavy, crisp, and structured",
    occasion: "Bridal Wear, Grand Celebrations",
    image: "/images/saree_wedding.png",
    href: "/collections?fabric=Kanjivaram",
  },
  {
    id: "banarasi",
    indexLabel: "02",
    name: "Banarasi Brocade",
    shortName: "Banarasi",
    tagline: "Imperial Mughal Legacy",
    description:
      "Originating from the sacred ghats of Varanasi, Banarasi sarees feature intricate gold and silver brocades (Zari). Woven on traditional wooden looms, their signature floral trails and bootis carry a royal Mughal legacy.",
    feel: "Lustrous, heavy, and ornate",
    occasion: "Weddings, Heritage Receptions",
    image: "/images/saree_festive.png",
    href: "/collections?fabric=Banarasi",
  },
  {
    id: "organza",
    indexLabel: "03",
    name: "Pure Organza",
    shortName: "Organza",
    tagline: "Whisper of Modern Elegance",
    description:
      "Delicate, sheer, and styled with a subtle ethereal sheen, pure organza brings a contemporary lightness to heritage silhouettes. Hand-embroidered with fine details, it drapes like a soft whisper of wind.",
    feel: "Crisp, sheer, and feather-light",
    occasion: "Elegant Parties, Evening Soirées",
    image: "/images/saree_organza.png",
    href: "/collections?fabric=Organza",
  },
  {
    id: "cotton-silk",
    indexLabel: "04",
    name: "Cotton Silk",
    shortName: "Cotton Silk",
    tagline: "Everyday Masterpiece",
    description:
      "The ultimate harmony of comfort and understated luxury. Combining the breathability of premium cotton with the soft sheen of hand-spun silk, this weave ensures all-day comfort without losing its regal poise.",
    feel: "Soft, breathable, and slightly crisp",
    occasion: "Day Soirées, Executive Wear",
    image: "/images/saree_office.png",
    href: "/collections?fabric=Silk",
  },
] as const;
