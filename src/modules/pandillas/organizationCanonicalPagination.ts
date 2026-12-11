/** Canonical pagination extracted literally from the tactical renderer. No runtime dependencies. */
export interface PaginationMember { id?: string; rol?: string; estatusPandilla?: string; }
export type Tier = 0 | 1 | 2;
export type Node<T extends PaginationMember = PaginationMember> = { member: T; key: string; tier: Tier; index: number };
export type Page<T extends PaginationMember = PaginationMember> = { nodes: Node<T>[]; number: number };
const LIMITS = [1, 4, 5] as const;
export function tierFor(member: PaginationMember): Tier {
  const role = (member.estatusPandilla || member.rol || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (role === 'lider' || role === 'cabecilla' || role === 'jefe') return 0;
  if (['segundo al mando', 'lugarteniente', 'mando medio', 'coordinador', 'encargado de punto'].includes(role)) return 1;
  return 2;
}
export function pagesFor<T extends PaginationMember>(members: readonly T[]): Page<T>[] {
  const tiers: Node<T>[][] = [[], [], []];
  members.forEach((member, index) => {
    const tier = tierFor(member);
    tiers[tier].push({ member, tier, index, key: member.id?.trim() || `display-${index}` });
  });
  const count = Math.max(1, ...tiers.map((nodes, tier) => Math.ceil(nodes.length / LIMITS[tier])));
  return Array.from({ length: count }, (_, number) => ({
    number,
    nodes: tiers.flatMap((nodes, tier) => nodes.slice(number * LIMITS[tier], (number + 1) * LIMITS[tier])),
  }));
}
