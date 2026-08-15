import { describe, it, expect } from 'vitest';
import { calcularDistribucion } from '../src/lib/distribution';
import type { ExpenseCategory } from '../src/types';
import {
  ALL_EXPENSE_CATEGORIES,
  DISTRIBUTION_CATEGORIES,
  EMPRESA_EGRESS_CATEGORIES,
} from '../src/types';

describe('calcularDistribucion (cliente)', () => {
  it('caso del README (Día 1): ventas 200000 → profit_bruto 94000 → reparto exacto', () => {
    const r = calcularDistribucion(200000, []);
    expect(r.profit_bruto).toBe(94000);
    expect(r.reparto.deudas).toBe(32900); // 35%
    expect(r.reparto.reinversion).toBe(18800); // 20%
    expect(r.reparto.sobrevivencia).toBe(18800); // 20%
    expect(r.reparto.ahorro).toBe(14100); // 15%
    expect(r.reparto.ocio).toBe(9400); // 10%
    // El balde de empresa no recibe reparto
    expect(r.reparto.empresa_reinversion).toBe(0);
  });

  it('suma del reparto ≈ profit_bruto (dif por redondeo ≤1)', () => {
    const r = calcularDistribucion(123456, []);
    const sum = DISTRIBUTION_CATEGORIES.reduce((acc, c) => acc + r.reparto[c], 0);
    expect(Math.abs(sum - r.profit_bruto)).toBeLessThanOrEqual(1);
  });

  it('descuenta gastos del balde correcto (personales)', () => {
    const r = calcularDistribucion(500000, [
      { category: 'sobrevivencia' as ExpenseCategory, amount: 25000 },
      { category: 'ocio' as ExpenseCategory, amount: 5000 },
    ]);
    expect(r.total_gastos_personales).toBe(30000);
    expect(r.total_gastos_empresa).toBe(0);
    expect(r.total_gastos).toBe(30000);
    expect(r.saldo_neto_por_balde.sobrevivencia).toBe(r.reparto.sobrevivencia - 25000);
    expect(r.saldo_neto_por_balde.ocio).toBe(r.reparto.ocio - 5000);
    // baldes sin gastos no se tocan
    expect(r.saldo_neto_por_balde.deudas).toBe(r.reparto.deudas);
  });

  it('maneja ventas 0', () => {
    const r = calcularDistribucion(0, []);
    expect(r.profit_bruto).toBe(0);
    for (const c of DISTRIBUTION_CATEGORIES) {
      expect(r.reparto[c]).toBe(0);
      expect(r.saldo_neto_por_balde[c]).toBe(0);
    }
    expect(r.saldo_neto_por_balde.empresa_reinversion).toBe(0);
    expect(r.profit_neto).toBe(0);
  });

  it('ignora gastos de monto 0', () => {
    const r = calcularDistribucion(100000, [
      { category: 'ocio' as ExpenseCategory, amount: 0 },
    ]);
    expect(r.total_gastos).toBe(0);
    expect(r.total_gastos_personales).toBe(0);
  });

  it('egreso de empresa NO toca el profit personal', () => {
    const r = calcularDistribucion(1_000_000, [
      { category: 'empresa_reinversion', amount: 200000 },
    ]);
    // Profit personal = 47% ventas, intacto
    expect(r.profit_neto).toBe(470000);
    expect(r.total_gastos_empresa).toBe(200000);
    expect(r.total_gastos_personales).toBe(0);
    expect(r.saldo_neto_por_balde.empresa_reinversion).toBe(200000);
  });
});

describe('categorías (cliente)', () => {
  it('EMPRESA_EGRESS_CATEGORIES contiene solo empresa_reinversion', () => {
    expect(EMPRESA_EGRESS_CATEGORIES).toEqual(['empresa_reinversion']);
  });

  it('ALL_EXPENSE_CATEGORIES = DISTRIBUTION + EMPRESA_EGRESS sin duplicados', () => {
    const all = ALL_EXPENSE_CATEGORIES as readonly string[];
    const set = new Set(all);
    expect(set.size).toBe(all.length);
    expect(all.length).toBe(DISTRIBUTION_CATEGORIES.length + EMPRESA_EGRESS_CATEGORIES.length);
  });
});
