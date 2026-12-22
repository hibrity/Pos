import { useEffect, useRef, useState } from "react";
import { useStore } from "./useStore";
import type { ProductJson } from "./products";

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

/** Categorias do seed: 1 bebidas · 2 padaria · 3 mercearia. */
const CATS = [
  { id: 0, name: "Todos", emoji: "🍽️" },
  { id: 1, name: "Bebidas", emoji: "🥤" },
  { id: 2, name: "Padaria", emoji: "🥖" },
  { id: 3, name: "Mercearia", emoji: "🛒" },
];

const EMOJI: Record<string, string> = {
  "7890000000017": "💧",
  "7890000000024": "🥤",
  "7890000000031": "🍺",
  "7890000000048": "🥖",
  "7890000000055": "🍰",
  "7890000000062": "🍚",
  "7890000000079": "🫘",
  "7890000000086": "☕",
  "7890000000093": "🍬",
  "7890000000109": "🥛",
};

/**
 * Autoatendimento (totem) — modo quiosque em tela cheia, navegação por toque,
 * layout tipo quiosque de fast-food: header vermelho, barra de categorias,
 * grade de cards e rodapé fixo com cancelar/pagamento.
 */
export function Totem() {
  const s = useStore("TOTEM");
  const [cat, setCat] = useState(0);
  const [bag, setBag] = useState(false);
  const [paying, setPaying] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  async function toggleScan() {
    if (scanning) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setScanning(false);
      return;
    }
    const w = window as unknown as { BarcodeDetector?: new (o?: { formats?: string[] }) => BarcodeDetectorLike };
    if (!w.BarcodeDetector) {
      setScanMsg("Câmera indisponível — toque nos produtos ou digite o SKU");
      setTimeout(() => setScanMsg(null), 3500);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setScanning(true);
      setScanMsg(null);
      const detector = new w.BarcodeDetector({ formats: ["ean_13", "ean_8", "qr_code"] });
      const loop = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes[0]?.rawValue;
          if (raw) {
            const p = s.products.find((x) => x.sku === raw);
            if (p) {
              s.add(p);
              setScanMsg("Adicionado: " + p.name);
              setTimeout(() => setScanMsg(null), 2000);
            } else {
              setScanMsg("Código não catalogado: " + raw);
            }
          }
        } catch { /* frame inválido — segue */ }
        requestAnimationFrame(() => void loop());
      };
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        void loop();
      }
    } catch {
      setScanMsg("Permissão de câmera negada");
    }
  }

  const finish = async () => {
    setPaying(true);
    await new Promise((r) => setTimeout(r, 900));
    await s.checkout("cartao-sandbox");
    setPaying(false);
    setBag(false);
  };

  const newOrder = () => s.clear();

  const shown = cat === 0 ? s.products : s.products.filter((p) => p.categoryId === cat);
  const confirmed = s.receipt?.status === "confirmado";

  return (
    <div className="kiosk">
      <header className="kiosk-header">
        <a className="kiosk-back" href="#/pdv" aria-label="Sair">‹</a>
        <h1>Escolha seus produtos</h1>
        <span style={{ marginLeft: "auto", fontSize: 12, background: "rgba(255,255,255,.2)", padding: "4px 10px", borderRadius: 999 }}>demo v3</span>
      </header>

      <nav className="kiosk-cats">
        {CATS.map((c) => (
          <button key={c.id} className={cat === c.id ? "active" : ""} onClick={() => setCat(c.id)}>
            {c.emoji} {c.name}
          </button>
        ))}
        <button className={scanning ? "active" : ""} onClick={() => void toggleScan()} title="Escanear código de barras">
          📷 Código
        </button>
      </nav>

      {scanning && (
        <div className="kiosk-scan">
          <video ref={videoRef} playsInline muted autoPlay />
          {scanMsg && <p>{scanMsg}</p>}
        </div>
      )}

      <main className="kiosk-main">
        <div className="kiosk-grid">
          {shown.map((p: ProductJson) => (
            <button key={p.id} className="kiosk-card" onClick={() => s.add(p)}>
              <div className="kiosk-thumb">{EMOJI[p.sku] ?? "🍽️"}</div>
              <div className="kiosk-name">{p.name}</div>
              <div className="kiosk-price">{s.formatBRL(p.priceCents)}</div>
            </button>
          ))}
        </div>
        {shown.length === 0 && <p className="kiosk-empty">Nenhum produto nesta categoria.</p>}
        {s.offlineCatalog && <p className="kiosk-note">⚠ Catálogo em cache offline</p>}
      </main>

      <footer className="kiosk-footer">
        <span className="kiosk-status">
          {s.cart.length === 0 ? "Nenhum item adicionado" : `${s.cart.reduce((a, l) => a + l.qty, 0)} item(ns) · Total ${s.formatBRL(s.totals.totalCents)}`}
        </span>
        <div className="kiosk-actions">
          <button className="kiosk-cancel" onClick={s.clear} disabled={s.cart.length === 0}>✕ Cancelar</button>
          <button className="kiosk-bag" onClick={() => setBag(true)} disabled={s.cart.length === 0}>
            ✓ Sacola {s.totals.totalCents > 0 && s.formatBRL(s.totals.totalCents)}
          </button>
        </div>
      </footer>

      {bag && (
        <div className="kiosk-overlay" onClick={(e) => e.target === e.currentTarget && setBag(false)}>
          <div className="kiosk-modal">
            <h2>Seu pedido</h2>
            {s.cart.map((l) => (
              <div className="kiosk-line" key={l.product.id}>
                <span className="kiosk-line-emoji">{EMOJI[l.product.sku] ?? "🍽️"}</span>
                <div className="kiosk-line-info">
                  <strong>{l.product.name}</strong>
                  <small>{s.formatBRL(l.product.priceCents)} un.</small>
                </div>
                <div className="kiosk-line-qty">
                  <button onClick={() => s.setQty(l.product.id, l.qty - 1)}>−</button>
                  <span>{l.qty}</span>
                  <button onClick={() => s.setQty(l.product.id, l.qty + 1)}>+</button>
                </div>
              </div>
            ))}
            <div className="kiosk-totals">
              <div><span>Subtotal</span><span>{s.formatBRL(s.totals.subtotalCents)}</span></div>
              <div><span>Descontos</span><span>−{s.formatBRL(s.totals.discountCents)}</span></div>
              <div className="kiosk-grand"><span>Total</span><span>{s.formatBRL(s.totals.totalCents)}</span></div>
            </div>
            <button className="kiosk-pay" disabled={paying} onClick={() => void finish()}>
              {paying ? "Processando pagamento…" : `💳 Pagar aqui · ${s.formatBRL(s.totals.totalCents)}`}
            </button>
            <button className="kiosk-keep" onClick={() => setBag(false)}>Continuar comprando</button>
          </div>
        </div>
      )}

      {(paying || confirmed) && (
        <div className="kiosk-overlay kiosk-centered">
          <div className="kiosk-modal kiosk-done">
            {paying ? (
              <>
                <div className="kiosk-spinner" />
                <h2>Aproxime ou insira o cartão…</h2>
                <p className="kiosk-note">pagamento sandbox — nada é cobrado</p>
              </>
            ) : (
              <>
                <div className="kiosk-check">✓</div>
                <h2>Pedido confirmado!</h2>
                <p className="kiosk-note">Recibo {s.receipt?.receiptCode} · Total {s.formatBRL(s.receipt?.totalCents ?? 0)}</p>
                <button className="kiosk-pay" onClick={newOrder}>Fazer novo pedido</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
