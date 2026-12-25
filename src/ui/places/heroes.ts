import type { ClassId } from '../../data/classes';

/** One large standing picture per class (scripts/class_portraits.py makes them). */
const FILES = import.meta.glob('../../assets/heroes/*.webp', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;

export const heroArt = (id: ClassId): string => FILES[`../../assets/heroes/${id}.webp`] ?? '';
