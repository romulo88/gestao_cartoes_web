import type { ReactNode } from "react";

type Acao = "cartao" | "saida" | "entrada" | "transferir";

const ICONES: Record<Acao, ReactNode> = {
  cartao: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </>
  ),
  saida: <path d="M12 5v14M6 13l6 6 6-6" />,
  entrada: <path d="M12 19V5M6 11l6-6 6 6" />,
  transferir: <path d="M21 17H3M6 10L3 7l3-3M3 7h18M18 20l3-3-3-3" />,
};

/** Verde subindo = entra; vermelho descendo = sai (escolha do Romulo, 28/12). */
const CORES: Record<Acao, string> = {
  cartao: "",
  saida: "text-red-600",
  entrada: "text-emerald-600",
  transferir: "text-blue-600",
};

/** Só o ícone: título do formulário que o botão abre. */
export function IconeAcao({ acao }: { acao: Acao }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-[18px] w-[18px] shrink-0 ${CORES[acao]}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {ICONES[acao]}
    </svg>
  );
}

/** Ícone + texto dos botões de lançar (Painel, Gastos, Meu mês, Bancos). */
export function RotuloAcao({ acao, children }: { acao: Acao; children: ReactNode }) {
  return (
    <span className="flex items-center justify-center gap-2 whitespace-nowrap">
      <IconeAcao acao={acao} />
      {children}
    </span>
  );
}
