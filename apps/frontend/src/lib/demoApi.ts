import type { ProductJson } from "../pages/products";
import type {
  api as RealApiShape,
} from "./api";

/**
 * Implementação de demo para hospedagem estática (GitHub Pages):
 * todo o "backend" vive no localStorage do navegador. Mesmo catálogo,
 * promoções e regras do seed do backend real.
 */
type ApiShape = typeof RealApiShape;

const KEY = "superpos.demo";
const TOKEN = "demo-token";

interface DemoSale {
  id: number;
  clientSaleId: string;
  origin: "PDV" | "TOTEM" | "SCAN";
  items: { sku: string; qty: number; priceCents: number }[];
  totalCents: number;
  discountCents: number;
  status: "CONFIRMED" | "CONFLICT";
  receiptCode: string;
  submittedAt: string;
}

interface DemoData {
  products: ProductJson[];
  sales: DemoSale[];
  clientSaleIds: string[];
  audit: { id: number; at: string; userEmail: string | null; action: string; detail: string | null }[];
  visionAttempts: { id: number; sku: string | null; name: string | null; confidence: number; provider: string; accepted: boolean | null }[];
  iotEvents: { id: number; at: string; deviceId: string; type: string; sku: string | null; qty: number; sessionId: number | null }[];
  iotSessionSeq: number;
  seq: number;
}

function seedProducts(): ProductJson[] {
  const rows: [string, string, number, number, number][] = [
    ["7890000000017", "Água Mineral 500ml", 299, 120, 1],
    ["7890000000024", "Refrigerante Cola 350ml", 549, 80, 1],
    ["7890000000031", "Cerveja Lata 350ml", 799, 60, 1],
    ["7890000000048", "Pão Francês (un)", 125, 200, 2],
    ["7890000000055", "Bolo de Cenoura (fatia)", 890, 30, 2],
    ["7890000000062", "Arroz 5kg", 2790, 40, 3],
    ["7890000000079", "Feijão 1kg", 899, 55, 3],
    ["7890000000086", "Café 500g", 1890, 45, 3],
    ["7890000000093", "Açúcar 1kg", 549, 70, 3],
    ["7890000000109", "Leite Integral 1L", 649, 90, 3],
  ];
  return rows.map(([sku, name, priceCents, stock, categoryId], i) => ({
    id: i + 1, sku, name, categoryId, priceCents, stock, active: true,
  }));
}

function fresh(): DemoData {
  return {
    products: seedProducts(),
    sales: [],
    clientSaleIds: [],
    audit: [],
    visionAttempts: [],
    iotEvents: [],
    iotSessionSeq: 0,
    seq: 1000,
  };
}

function load(): DemoData {
  const raw = localStorage.getItem(KEY);
  if (raw) return JSON.parse(raw) as DemoData;
  const data = fresh();
  save(data);
  return data;
}
function save(data: DemoData): void {
  localStorage.setItem(KEY, JSON.stringify(data));
}
function nextId(data: DemoData): number {
  data.seq += 1;
  return data.seq;
}
function receiptCode(n: number): string {
  return `SP-${String(n).padStart(6, "0")}`;
}

/** LEVE_X_PAGUE_Y + PERCENT_OFF do seed, aplicados de forma simplificada para o demo. */
function computeDiscount(items: { sku: string; qty: number; priceCents: number }[]): number {
  let discount = 0;
  const cola = items.find((i) => i.sku === "7890000000024");
  if (cola) discount += Math.floor(cola.qty / 3) * cola.priceCents;
  const cafe = items.find((i) => i.sku === "7890000000086");
  if (cafe) discount += Math.floor((cafe.qty * cafe.priceCents) * 0.1);
  return discount;
}

export function makeDemoApi(): ApiShape {
  return {
    async login(email: string, _password: string) {
      return { token: TOKEN, user: { email, name: email.split("@")[0] ?? "Operador", role: "ADMIN" } };
    },
    async stores() {
      return [{ id: 1, name: "Loja Centro (demo)", planId: 1, active: true }];
    },
    async totems() {
      return [
        { id: 1, name: "Totem 1", storeId: 1, active: true, lastSeenAt: new Date().toISOString() },
        { id: 2, name: "Totem 2", storeId: 1, active: true, lastSeenAt: null },
      ];
    },
    async users() {
      return [{ id: 1, email: "demo@superpos.local", name: "Operador Demo", role: "ADMIN", storeId: 1 }];
    },
    async dashboard() {
      const data = load();
      const ok = data.sales.filter((s) => s.status === "CONFIRMED");
      const porOrigem = { PDV: 0, TOTEM: 0, SCAN: 0 };
      for (const s of ok) porOrigem[s.origin] += 1;
      return {
        vendasConfirmadas: ok.length,
        faturamentoCents: ok.reduce((a, s) => a + s.totalCents, 0),
        descontosCents: ok.reduce((a, s) => a + s.discountCents, 0),
        conflitos: data.sales.filter((s) => s.status === "CONFLICT").length,
        porOrigem,
        totemsAtivos: 1,
        totemsTotal: 2,
      };
    },
    async audit() {
      return load().audit.slice(-50).reverse();
    },
    async iotEvents() {
      return load().iotEvents.slice(-50).reverse();
    },
    async iotSessions() {
      return [];
    },
    async iotValidate(_sessionId: number) {
      throw new Error("sem sessões IoT no demo");
    },
    async visionRecognize(_imageBase64: string, _storeId?: number) {
      const data = load();
      const attempt = {
        id: nextId(data),
        sku: null,
        name: null,
        confidence: 0.35,
        provider: "demo",
        accepted: null,
      };
      data.visionAttempts.push(attempt);
      save(data);
      return { attemptId: attempt.id, sku: null, name: null, confidence: attempt.confidence, provider: "demo" };
    },
    async visionConfirm(attemptId: number, accepted: "yes" | "no", sku?: string) {
      const data = load();
      const a = data.visionAttempts.find((x) => x.id === attemptId);
      if (a) {
        a.accepted = accepted === "yes";
        if (accepted === "yes" && sku) a.sku = sku;
      }
      save(data);
    },
    async visionMetrics() {
      const data = load();
      const total = data.visionAttempts.length;
      const aceitos = data.visionAttempts.filter((a) => a.accepted === true).length;
      const rejeitados = data.visionAttempts.filter((a) => a.accepted === false).length;
      return { total, aceitos, rejeitados, pendentes: total - aceitos - rejeitados, taxaAceitacao: total ? aceitos / total : 0 };
    },
    async photoStatus() {
      return [];
    },
    async products() {
      return load().products;
    },
    async promotions() {
      return [
        { id: 1, name: "Leve 3 pague 2 — Refrigerante", type: "LEVE_X_PAGUE_Y" as const, config: { x: 3, y: 2, sku: "7890000000024" }, active: true, priority: 10 },
        { id: 2, name: "10% off — Café", type: "PERCENT_OFF" as const, config: { percent: 10, sku: "7890000000086" }, active: true, priority: 5 },
      ];
    },
    async createSale(sale: unknown) {
      const data = load();
      const s = sale as { origin?: string; items?: { sku: string; qty: number; priceCents: number }[]; discountCents?: number };
      const items = (s.items ?? []).map((i) => ({ ...i }));
      const gross = items.reduce((a, i) => a + i.qty * i.priceCents, 0);
      const discount = s.discountCents ?? computeDiscount(items);
      const id = nextId(data);
      const record: DemoSale = {
        id,
        clientSaleId: (s as { clientSaleId?: string }).clientSaleId ?? `demo-${id}`,
        origin: (s.origin as DemoSale["origin"]) ?? "PDV",
        items,
        totalCents: gross - discount,
        discountCents: discount,
        status: "CONFIRMED",
        receiptCode: receiptCode(id),
        submittedAt: new Date().toISOString(),
      };
      for (const i of items) {
        const p = data.products.find((x) => x.sku === i.sku);
        if (p) p.stock = Math.max(0, p.stock - i.qty);
      }
      data.sales.push(record);
      data.clientSaleIds.push(record.clientSaleId);
      data.audit.push({ id, at: record.submittedAt, userEmail: "demo@superpos.local", action: "SALE_CONFIRMED", detail: record.receiptCode });
      save(data);
      return { id, status: "CONFIRMED", receiptCode: record.receiptCode, totalCents: record.totalCents };
    },
    async syncBatch(sales: unknown[]) {
      const data = load();
      const results = (sales as { clientSaleId: string; origin?: string; items?: { sku: string; qty: number; priceCents: number }[] }[]).map((s) => {
        if (data.clientSaleIds.includes(s.clientSaleId)) {
          return { clientSaleId: s.clientSaleId, status: "DUPLICATED" as const };
        }
        const items = (s.items ?? []).map((i) => ({ ...i }));
        const gross = items.reduce((a, i) => a + i.qty * i.priceCents, 0);
        const discount = computeDiscount(items);
        const id = nextId(data);
        const record: DemoSale = {
          id,
          clientSaleId: s.clientSaleId,
          origin: (s.origin as DemoSale["origin"]) ?? "PDV",
          items,
          totalCents: gross - discount,
          discountCents: discount,
          status: "CONFIRMED",
          receiptCode: receiptCode(id),
          submittedAt: new Date().toISOString(),
        };
        for (const i of items) {
          const p = data.products.find((x) => x.sku === i.sku);
          if (p) p.stock = Math.max(0, p.stock - i.qty);
        }
        data.sales.push(record);
        data.clientSaleIds.push(record.clientSaleId);
        return { clientSaleId: s.clientSaleId, status: "CONFIRMED" as const, saleId: id, receiptCode: record.receiptCode };
      });
      save(data);
      return { results };
    },
    async resolveConflict(saleId: number) {
      const data = load();
      const s = data.sales.find((x) => x.id === saleId);
      if (s) s.status = "CONFIRMED";
      save(data);
    },
    async sales() {
      return load().sales;
    },
  };
}
