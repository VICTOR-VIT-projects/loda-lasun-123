'use client';

import { MapPin, Armchair, Utensils, Tv, Sprout, Flower2, Archive, Refrigerator, DoorOpen } from 'lucide-react';
import type { Cat } from '@/lib/venue';

const map = {
  seating: Armchair,
  dining: Utensils,
  display: Tv,
  plant: Sprout,
  decor: Flower2,
  storage: Archive,
  appliance: Refrigerator,
  access: DoorOpen,
  pin: MapPin,
};

export const catLabel: Record<Cat, string> = {
  seating: 'Seating',
  dining: 'Dining',
  display: 'Screens',
  plant: 'Plants',
  decor: 'Decor',
  storage: 'Storage',
  appliance: 'Appliances',
  access: 'Doors & stairs',
  pin: 'Custom',
};

export function CatIcon({ cat, size = 16 }: { cat: Cat; size?: number }) {
  const I = map[cat];
  return <I size={size} strokeWidth={2.2} />;
}
