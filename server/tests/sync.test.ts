/**
 * Sync-check: garantiza que los valores críticos del dominio (porcentajes, fuentes,
 * categorías, motor de distribución) coincidan entre client y server.
 *
 * Si cambia DISTRIBUTION_PCT, CATEGORY_SOURCE, ALL_EXPENSE_CATEGORIES o el motor
 * `calcularDistribucion` en un lado, este test FALLA hasta que se actualice también
 * en el otro. Esto reemplaza el comentario "se duplican intencionalmente" por una
 * verificación real.
 *
 * Los tipos/interfaces NO se validan (son solo tipos, no tienen runtime effect),
 * pero los valores sí.
 */
import { describe, it, expect } from 'vitest';

import {
  ALL_EXPENSE_CATEGORIES as CLIENT_ALL,
  CATEGORY_SOURCE as CLIENT_SOURCE,
  DISTRIBUTION_CATEGORIES as CLIENT_DIST,
  DISTRIBUTION_PCT as CLIENT_PCT,
  EMPRESA_EGRESS_CATEGORIES as CLIENT_EMPRESA,
  PROFIT_MARGIN as CLIENT_MARGIN,
} from '../../client/src/types';
import {
  ALL_EXPENSE_CATEGORIES as SERVER_ALL,
  CATEGORY_SOURCE as SERVER_SOURCE,
  DISTRIBUTION_CATEGORIES as SERVER_DIST,
  DISTRIBUTION_PCT as SERVER_PCT,
  EMPRESA_EGRESS_CATEGORIES as SERVER_EMPRESA,
  PROFIT_MARGIN as SERVER_MARGIN,
} from '../src/types';
import { calcularDistribucion as serverCalc } from '../src/lib/distribution';
import { calcularDistribucion as clientCalc } from '../../client/src/lib/distribution';

describe('sync client ↔ server', () => {
  it('DISTRIBUTION_CATEGORIES idénticos', () => {
    expect([...CLIENT_DIST]).toEqual([...SERVER_DIST]);
  });

  it('EMPRESA_EGRESS_CATEGORIES idénticos', () => {
    expect([...CLIENT_EMPRESA]).toEqual([...SERVER_EMPRESA]);
  });

  it('ALL_EXPENSE_CATEGORIES idénticos', () => {
    expect([...CLIENT_ALL]).toEqual([...SERVER_ALL]);
  });

  it('DISTRIBUTION_PCT idénticos', () => {
    expect({ ...CLIENT_PCT }).toEqual({ ...SERVER_PCT });
  });

  it('CATEGORY_SOURCE idénticos', () => {
    expect({ ...CLIENT_SOURCE }).toEqual({ ...SERVER_SOURCE });
  });

  it('PROFIT_MARGIN idéntico', () => {
    expect(CLIENT_MARGIN).toBe(SERVER_MARGIN);
  });

  it('motor de distribución produce mismos resultados (caso 1)', () => {
    const ventas = 250_000;
    const gastos = [
      { category: 'sobrevivencia' as const, amount: 12_000 },
      { category: 'ocio' as const, amount: 5_000 },
      { category: 'empresa_reinversion' as const, amount: 30_000 },
    ];
    const a = clientCalc(ventas, gastos);
    const b = serverCalc(ventas, gastos);
    expect(a.profit_bruto).toBe(b.profit_bruto);
    expect(a.profit_neto).toBe(b.profit_neto);
    expect(a.total_gastos_personales).toBe(b.total_gastos_personales);
    expect(a.total_gastos_empresa).toBe(b.total_gastos_empresa);
    for (const cat of CLIENT_ALL) {
      expect(a.reparto[cat]).toBe(b.reparto[cat]);
      expect(a.egreso_por_balde[cat]).toBe(b.egreso_por_balde[cat]);
      expect(a.saldo_neto_por_balde[cat]).toBe(b.saldo_neto_por_balde[cat]);
    }
  });

  it('motor de distribución produce mismos resultados (caso 2: ventas chicas)', () => {
    const ventas = 7_777;
    const gastos = [{ category: 'deudas' as const, amount: 1_234 }];
    const a = clientCalc(ventas, gastos);
    const b = serverCalc(ventas, gastos);
    for (const cat of CLIENT_ALL) {
      expect(a.reparto[cat]).toBe(b.reparto[cat]);
      expect(a.saldo_neto_por_balde[cat]).toBe(b.saldo_neto_por_balde[cat]);
    }
  });
});
