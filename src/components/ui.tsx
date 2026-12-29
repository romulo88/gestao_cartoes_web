import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { mascararValor } from "@/lib/format";

/** Mesmo padrão visual do Commander: campo preenchido slate-100, sem borda. */
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className, ...rest } = props;
  return (
    <input
      {...rest}
      className={[
        "block w-full rounded-lg border-0 bg-slate-100 px-4 py-3 text-sm text-slate-900",
        "placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

/**
 * Campo de dinheiro com máscara: digita só números e os centavos se ajeitam sozinhos
 * ("2500" vira "25,00"), com "R$" na frente e teclado numérico no celular. O valor continua
 * texto ("1.234,56"), lido com `lerValor`. `permitirNegativo`: botão +/− (o teclado numérico
 * do celular não tem o sinal; digitar "-" também troca).
 */
export function InputValor({
  value,
  onChange,
  permitirNegativo = false,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode"> & {
  value: string;
  onChange: (valor: string) => void;
  permitirNegativo?: boolean;
}) {
  const negativo = permitirNegativo && value.startsWith("-");
  return (
    <div className="relative">
      {permitirNegativo && (
        <button
          type="button"
          onClick={() => onChange(mascararValor(value, !negativo))}
          title={negativo ? "Valor negativo (toque para positivo)" : "Valor positivo (toque para negativo)"}
          aria-label={negativo ? "Tornar positivo" : "Tornar negativo"}
          className={`absolute inset-y-1.5 left-1.5 w-8 rounded-md text-sm font-semibold ${
            negativo ? "bg-red-100 text-red-700" : "bg-white text-slate-500"
          }`}
        >
          {negativo ? "−" : "+"}
        </button>
      )}
      <span
        className={`pointer-events-none absolute inset-y-0 flex items-center text-sm text-slate-400 ${permitirNegativo ? "left-11" : "left-4"}`}
      >
        R$
      </span>
      <Input
        placeholder="0,00"
        {...rest}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          // Quantidade ímpar de "-" = negativo: digitar "-" troca o sinal, apagar o "-" tira.
          const tracos = (e.target.value.match(/-/g) ?? []).length;
          onChange(mascararValor(e.target.value, permitirNegativo && tracos % 2 === 1));
        }}
        className={[permitirNegativo ? "!pl-[4.5rem]" : "!pl-11", "tabular-nums", className].filter(Boolean).join(" ")}
      />
    </div>
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className, ...rest } = props;
  return (
    <select
      {...rest}
      className={[
        "block w-full rounded-lg border-0 bg-slate-100 px-4 py-3 text-sm text-slate-900",
        "focus:outline-none focus:ring-2 focus:ring-blue-500",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" };

export function Button({ variant = "primary", className, ...rest }: ButtonProps) {
  const base = "rounded-full px-6 py-2.5 text-sm font-medium transition disabled:opacity-50";
  const cores = {
    primary: "bg-slate-900 text-white hover:bg-slate-800",
    secondary: "border border-slate-300 text-slate-900 hover:border-slate-400 hover:bg-slate-50",
    danger: "border border-red-200 text-red-600 hover:bg-red-50",
  }[variant];
  return <button {...rest} className={[base, cores, className].filter(Boolean).join(" ")} />;
}

export function Campo({ label, children, dica }: { label: string; children: ReactNode; dica?: ReactNode }) {
  return (
    // min-w-0: dentro de grid, o campo pode encolher até a largura da coluna (senão estoura a tela).
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-slate-600">{label}</span>
      {children}
      {dica && <span className="mt-1 block text-xs text-slate-400">{dica}</span>}
    </label>
  );
}

export function Modal({
  titulo,
  aberto,
  onFechar,
  children,
  largo,
  icone,
  aoLadoDoTitulo,
}: {
  titulo: string;
  aberto: boolean;
  onFechar: () => void;
  children: ReactNode;
  largo?: boolean;
  /** Antes do título: o mesmo ícone do botão que abre o formulário. */
  icone?: ReactNode;
  /** Selo/aviso ao lado do título (quebra para baixo no celular). */
  aoLadoDoTitulo?: ReactNode;
}) {
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:px-4" onClick={onFechar}>
      <div
        className={`max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-lg sm:rounded-2xl ${largo ? "sm:max-w-2xl" : "sm:max-w-md"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              {icone}
              {titulo}
            </h2>
            {aoLadoDoTitulo}
          </div>
          <button type="button" onClick={onFechar} className="text-slate-400 hover:text-slate-600" aria-label="Fechar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Cartao({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={["rounded-2xl border border-slate-200 bg-white p-5", className].filter(Boolean).join(" ")}>{children}</div>;
}

export function Erro({ mensagem }: { mensagem: string | null }) {
  if (!mensagem) return null;
  return <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{mensagem}</p>;
}

export function Bolinha({ cor, className }: { cor: string; className?: string }) {
  return <span className={["inline-block h-2.5 w-2.5 shrink-0 rounded-full", className].filter(Boolean).join(" ")} style={{ backgroundColor: cor }} />;
}

/** Bolinha = cartão (na cor dele); quadradinho = conta (Lançamentos e "Últimos 7 dias" do painel). */
export function Quadradinho({ cor }: { cor: string }) {
  return <span className="inline-block h-3 w-3 shrink-0 rounded-[3px]" style={{ backgroundColor: cor }} />;
}
export const COR_DEBITO = "#dc2626";
export const COR_TRANSFERENCIA = "#16a34a";
export const COR_RECEITA = "#2563eb";
export const COR_FATURA_PAGA = "#475569";

/** Cores de cartão/categoria. Ordem fixa e validada para daltonismo (as 8 primeiras, nessa
 * ordem, passam no validador de paleta categórica); cada cartão novo pega a próxima livre,
 * então o gráfico empilhado do painel continua legível. Cinza = "outros"/neutro. */
export const CORES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948", "#64748b"];

/** Primeira cor da paleta ainda não usada (cai no cinza se todas estiverem em uso). */
export function proximaCor(usadas: string[]): string {
  return CORES.find((c) => !usadas.includes(c)) ?? CORES[CORES.length - 1];
}

export function EscolhaCor({ valor, onChange }: { valor: string; onChange: (cor: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CORES.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-label={`Cor ${c}`}
          className={`h-7 w-7 rounded-full ring-offset-2 transition ${valor === c ? "ring-2 ring-slate-900" : ""}`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}
