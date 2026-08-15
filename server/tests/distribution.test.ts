import { describe, it, expect } from 'vitest';
import { calcularDistribucion, acumularBalances } from '../src/lib/distribution.js';
import type { DistributionCategory, ExpenseCategory } from '../src/types.js';
import {
  ALL_EXPENSE_CATEGORIES,
  DISTRIBUTION_CATEGORIES,
  EMPRESA_EGRESS_CATEGORIES,
} from '../src/types.js';

describe('calcularDistribucion', () => {
  it('caso del README: ventas 200000 → profit 94000 → reparto correcto', () => {
    const r = calcularDistribucion(200000, []);
    expect(r.ventas).toBe(200000);
    expect(r.profit_bruto).toBe(94000);

    // Suma del reparto debe == profit_bruto (o diferir por rounding)
    const sumaReparto = DISTRIBUTION_CATEGORIES.reduce(
      (acc, c) => acc + r.reparto[c],
      0,
    );
    expect(Math.abs(sumaReparto - r.profit_bruto)).toBeLessThanOrEqual(1);

    // Cada balde con su porcentaje
    expect(r.reparto.deudas).toBe(32900); // 35% de 94000
    expect(r.reparto.reinversion).toBe(18800); // 20%
    expect(r.reparto.sobrevivencia).toBe(18800); // 20%
    expect(r.reparto.ahorro).toBe(14100); // 15%
    expect(r.reparto.ocio).toBe(9400); // 10%

    // El balde de egreso de empresa NO recibe reparto
    expect(r.reparto.empresa_reinversion).toBe(0);
  });

  it('aplica los porcentajes exactos de la regla', () => {
    const r = calcularDistribucion(1_000_000, []);
    expect(r.profit_bruto).toBe(470000);
    // total de pct: 0.35 + 0.2 + 0.2 + 0.15 + 0.1 = 1.00
    const suma = DISTRIBUTION_CATEGORIES.reduce((acc, c) => acc + r.reparto[c], 0);
    expect(Math.abs(suma - 470000)).toBeLessThanOrEqual(1);
  });

  it('resta gastos del balde etiquetado (personales)', () => {
    const gastos: Array<{ category: ExpenseCategory; amount: number }> = [
      { category: 'reinversion', amount: 5000 }, // Reinversión essence
      { category: 'sobrevivencia', amount: 10000 }, // Sobrevivir
      { category: 'ocio', amount: 2000 }, // Ocio
    ];
    const r = calcularDistribucion(200000, gastos);

    expect(r.total_gastos_personales).toBe(17000);
    expect(r.total_gastos_empresa).toBe(0);
    expect(r.total_gastos).toBe(17000);
    expect(r.profit_neto).toBe(94000 - 17000);

    // Saldo de cada balde
    expect(r.saldo_neto_por_balde.deudas).toBe(32900); // sin gastos
    expect(r.saldo_neto_por_balde.reinversion).toBe(18800 - 5000);
    expect(r.saldo_neto_por_balde.sobrevivencia).toBe(18800 - 10000);
    expect(r.saldo_neto_por_balde.ahorro).toBe(14100); // sin gastos
    expect(r.saldo_neto_por_balde.ocio).toBe(9400 - 2000);

    // egreso_por_balde
    expect(r.egreso_por_balde.deudas).toBe(0);
    expect(r.egreso_por_balde.reinversion).toBe(5000);
    expect(r.egreso_por_balde.sobrevivencia).toBe(10000);
    expect(r.egreso_por_balde.ahorro).toBe(0);
    expect(r.egreso_por_balde.ocio).toBe(2000);
  });

  it('ignora gastos con monto 0 o negativo', () => {
    const r = calcularDistribucion(100000, [
      { category: 'ocio', amount: 0 },
      { category: 'ocio', amount: -5000 },
    ]);
    expect(r.total_gastos).toBe(0);
    expect(r.total_gastos_personales).toBe(0);
    expect(r.total_gastos_empresa).toBe(0);
    expect(r.profit_neto).toBe(47000);
  });

  it('maneja ventas cero', () => {
    const r = calcularDistribucion(0, []);
    expect(r.profit_bruto).toBe(0);
    for (const c of DISTRIBUTION_CATEGORIES) {
      expect(r.reparto[c]).toBe(0);
    }
    expect(r.reparto.empresa_reinversion).toBe(0);
  });

  it('balde empresa_reinversion NO reparte del 47% y suma al total_gastos_empresa', () => {
    const r = calcularDistribucion(1_000_000, [
      { category: 'empresa_reinversion', amount: 200000 },
    ]);

    expect(r.reparto.empresa_reinversion).toBe(0);
    expect(r.egreso_por_balde.empresa_reinversion).toBe(200000);
    expect(r.saldo_neto_por_balde.empresa_reinversion).toBe(200000); // positivo: lo reinvertido
    expect(r.total_gastos_empresa).toBe(200000);
    expect(r.total_gastos_personales).toBe(0);
    expect(r.total_gastos).toBe(200000);

    // profit_neto (47% ventas) NO se ve afectado por el egreso de empresa
    expect(r.profit_neto).toBe(470000);
  });

  it('mezcla gastos personales + egreso de empresa en el mismo día', () => {
    const r = calcularDistribucion(1_000_000, [
      { category: 'ocio', amount: 50000 },
      { category: 'empresa_reinversion', amount: 200000 },
    ]);

    expect(r.total_gastos_personales).toBe(50000);
    expect(r.total_gastos_empresa).toBe(200000);
    expect(r.total_gastos).toBe(250000);

    // Profit personal: 47% ventas − solo gastos personales
    expect(r.profit_neto).toBe(470000 - 50000);

    // Balde ocio descuenta del personal
    expect(r.saldo_neto_por_balde.ocio).toBe(47000 - 50000); // queda negativo
    // Balde empresa_reinversion acumula lo reinvertido (positivo)
    expect(r.saldo_neto_por_balde.empresa_reinversion).toBe(200000);
  });
});

describe('acumularBalances', () => {
  it('suma correctamente los balances entre días', () => {
    const dia1 = calcularDistribucion(200000, [
      { category: 'reinversion', amount: 5000 },
    ]);
    const dia2 = calcularDistribucion(150000, []);

    const acc = acumularBalances([dia1, dia2]);

    // total_in deudas: 32900 + (150000*0.47*0.35 = 24675)
    expect(acc.total_in.deudas).toBe(dia1.reparto.deudas + dia2.reparto.deudas);

    // total_out reinversion: solo día 1
    expect(acc.total_out.reinversion).toBe(5000);

    // balance sobrevivencia: día1 (18800) + día2 (14100 sin redondear exacto)
    expect(acc.balance.sobrevivencia).toBe(
      dia1.saldo_neto_por_balde.sobrevivencia + dia2.saldo_neto_por_balde.sobrevivencia,
    );

    // El balde empresa_reinversion debe estar presente en el acumulado aunque no reciba reparto
    expect(acc.total_in.empresa_reinversion).toBe(0);
  });

  it('lista vacía devuelve todo en cero', () => {
    const acc = acumularBalances([]);
    for (const c of ALL_EXPENSE_CATEGORIES) {
      expect(acc.total_in[c]).toBe(0);
      expect(acc.total_out[c]).toBe(0);
      expect(acc.balance[c]).toBe(0);
    }
  });

  it('acumula reinversión de empresa entre múltiples días', () => {
    const d1 = calcularDistribucion(500000, [{ category: 'empresa_reinversion', amount: 100000 }]);
    const d2 = calcularDistribucion(800000, [{ category: 'empresa_reinversion', amount: 250000 }]);
    const acc = acumularBalances([d1, d2]);
    expect(acc.total_out.empresa_reinversion).toBe(350000);
    expect(acc.balance.empresa_reinversion).toBe(350000);
  });
});

describe('categorías', () => {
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
