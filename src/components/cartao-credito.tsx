import { useId } from "react";
import { brl, diaMes, mesCurto } from "@/lib/format";

/** Luminância relativa (0 = preto, 1 = branco) de "#rrggbb" - para escolher texto claro ou escuro. */
function luminancia(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const canal = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}

/** Chip dourado do cartão (só enfeite). */
function Chip() {
  // Um id por chip: vários cartões na mesma página não podem repetir o id do degradê.
  const id = useId();
  return (
    <svg viewBox="0 0 40 30" className="h-7 w-9" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f8e7a1" />
          <stop offset="0.5" stopColor="#d4af37" />
          <stop offset="1" stopColor="#b8892b" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="39" height="29" rx="5" fill={`url(#${id})`} stroke="#a07a24" strokeWidth="0.6" />
      <path d="M0.5 10h11M0.5 20h11M28.5 10h11M28.5 20h11M11.5 0.5v29M28.5 0.5v29M11.5 15h17" stroke="#9a7424" strokeWidth="0.8" fill="none" />
    </svg>
  );
}

/** Símbolo de pagamento por aproximação (só enfeite). */
function Aproximacao({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M8.5 7.5a6 6 0 0 1 0 9M12 5a9.5 9.5 0 0 1 0 14M15.5 2.5a13 13 0 0 1 0 19" />
    </svg>
  );
}

type Props = {
  nome: string;
  cor: string;
  /** Mês da fatura mostrada ("2026-12"). */
  competencia: string;
  totalMes: number;
  limite: number | null;
  emAberto: number;
  dataFechamento: string;
  dataVencimento: string;
  /** Mostra o leve "levantar" no hover (quando o cartão é um link). */
  clicavel?: boolean;
};

/**
 * Card do painel com cara de cartão de crédito (pedido do Romulo, 11/12): fundo em degradê na cor
 * do cartão, chip, fatura do mês em destaque, limite comprometido e fechamento/vencimento.
 * Cor clara (amarelo, branco) troca o texto para escuro, para continuar legível.
 */
export function CartaoCredito({ nome, cor, competencia, totalMes, limite, emAberto, dataFechamento, dataVencimento, clicavel }: Props) {
  const claro = luminancia(cor) > 0.55;
  const pct = limite != null && limite > 0 ? (emAberto / limite) * 100 : null;
  const corBarra = pct == null ? "" : pct >= 90 ? "#f87171" : pct >= 70 ? "#fbbf24" : claro ? "#0f172a" : "#ffffff";

  return (
    <div
      className={`relative flex h-full min-h-[11.5rem] flex-col justify-between overflow-hidden rounded-2xl p-5 shadow-md ${
        claro ? "text-slate-900" : "text-white"
      } ${clicavel ? "transition duration-200 hover:-translate-y-0.5 hover:shadow-lg" : ""}`}
      style={{ background: `linear-gradient(135deg, ${cor} 0%, color-mix(in srgb, ${cor} 62%, #000) 100%)` }}
    >
      {/* Brilho e círculos de fundo, como nos cartões de verdade. */}
      <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-black/10" />

      <div className="relative flex items-start justify-between gap-3">
        <span className="truncate text-sm font-semibold tracking-wide">{nome}</span>
        <Aproximacao className={`h-5 w-5 shrink-0 ${claro ? "text-slate-900/60" : "text-white/70"}`} />
      </div>

      <div className="relative mt-3 flex items-end justify-between gap-3">
        <Chip />
        <div className="text-right">
          <p className={`text-[11px] uppercase tracking-wider ${claro ? "text-slate-900/60" : "text-white/70"}`}>
            Fatura {mesCurto(competencia)}
          </p>
          <p className="text-2xl font-semibold tabular-nums">{brl(totalMes)}</p>
        </div>
      </div>

      <div className="relative mt-4">
        {pct != null && limite != null ? (
          <>
            <div className={`h-1.5 rounded-full ${claro ? "bg-slate-900/15" : "bg-white/25"}`}>
              <div className="h-1.5 rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: corBarra }} />
            </div>
            <p className={`mt-1 text-xs ${claro ? "text-slate-900/75" : "text-white/80"}`}>
              {Math.round(pct)}% do limite · {brl(Math.max(0, limite - emAberto))} livre
            </p>
          </>
        ) : (
          <p className={`text-xs ${claro ? "text-slate-900/75" : "text-white/80"}`}>{brl(emAberto)} a vencer · sem limite cadastrado</p>
        )}
        <p className={`mt-2 flex justify-between text-[11px] uppercase tracking-wider ${claro ? "text-slate-900/60" : "text-white/70"}`}>
          <span>Fecha {diaMes(dataFechamento)}</span>
          <span>Vence {diaMes(dataVencimento)}</span>
        </p>
      </div>
    </div>
  );
}
