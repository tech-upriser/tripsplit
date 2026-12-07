import {
  Bike,
  Bus,
  Car,
  Footprints,
  Plane,
  TrainFront,
  type LucideIcon,
} from 'lucide-react'

import type { TravelMode } from '@/lib/types/trip'

export const TRAVEL_MODES: Record<TravelMode, { label: string; icon: LucideIcon }> = {
  car: { label: 'Car / cab', icon: Car },
  bus: { label: 'Bus', icon: Bus },
  train: { label: 'Train', icon: TrainFront },
  flight: { label: 'Flight', icon: Plane },
  bike: { label: 'Bike / two-wheeler', icon: Bike },
  walk: { label: 'Walking', icon: Footprints },
}
