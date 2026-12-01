export interface QuickScrapType {
  id: string;
  label: string;
  icon: string;
  imageUrl?: string;
}

export const QUICK_SCRAP_TYPES: QuickScrapType[] = [
  { id: 'paper_cardboard_plastic', label: 'Paper / Cardboard / Plastic', icon: '📦' },
  { id: 'small_appliances', label: 'Small Appliances', icon: '🌀' },
  { id: 'iron', label: 'Iron', icon: '🔩' },
  { id: 'fridge_washing_microwave', label: 'Fridge / Washing Machine / Microwave', icon: '🧊' },
  { id: 'aluminium_copper_brass', label: 'Aluminium / Copper / Brass', icon: '🔧' },
  { id: 'bike_scooter_car', label: 'Bike / Scooter / Car', icon: '🛵' },
  { id: 'stainless_steel', label: 'Stainless Steel', icon: '🥣' },
  { id: 'clothes_glass', label: 'Clothes / Glass', icon: '🪟' },
  { id: 'ac', label: 'AC', icon: '❄️' },
  { id: 'laptop_cpu', label: 'Laptop / CPU', icon: '💻' },
  { id: 'water_taps', label: 'Water Taps', icon: '🚰' },
  { id: 'inverter_battery', label: 'Inverter Battery', icon: '🔋' },
  { id: 'others', label: 'Others', icon: '♻️' },
];

export const QUICK_SCRAP_TYPE_BY_ID: Record<string, QuickScrapType> = Object.fromEntries(
  QUICK_SCRAP_TYPES.map((item) => [item.id, item]),
);

export function resolveQuickScrapType(idOrLabel: string): QuickScrapType {
  if (QUICK_SCRAP_TYPE_BY_ID[idOrLabel]) {
    return QUICK_SCRAP_TYPE_BY_ID[idOrLabel];
  }
  const byLabel = QUICK_SCRAP_TYPES.find(
    (item) => item.label.toLowerCase() === idOrLabel.trim().toLowerCase(),
  );
  if (byLabel) return byLabel;
  return { id: idOrLabel, label: idOrLabel, icon: '♻️' };
}
