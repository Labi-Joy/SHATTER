export type Rarity = 'Common' | 'Rare' | 'Epic' | 'Legendary'

export interface Skin {
  id: string
  name: string
  color: string
  price: number
  rarity: Rarity
}

/** Paint jobs for your robot. Coins come from playing; nothing here changes the odds. */
export const SKINS: Skin[] = [
  { id: 'frost', name: 'Frost', color: '#e8f6ff', price: 0, rarity: 'Common' },
  { id: 'cyber', name: 'Cyber', color: '#4fe3f0', price: 250, rarity: 'Rare' },
  { id: 'venom', name: 'Venom', color: '#3ddc84', price: 400, rarity: 'Rare' },
  { id: 'demon', name: 'Demon', color: '#ff3b4e', price: 650, rarity: 'Epic' },
  { id: 'hunter', name: 'Hunter', color: '#a98bff', price: 650, rarity: 'Epic' },
  { id: 'shadow', name: 'Shadow', color: '#3c4652', price: 900, rarity: 'Epic' },
  { id: 'gilded', name: 'Gilded', color: '#f5c24c', price: 1500, rarity: 'Legendary' },
]

export const skinOf = (id: string) => SKINS.find((s) => s.id === id) ?? SKINS[0]
