import Link from "next/link";
import { NOME_TIPO_CONTA } from "@/components/orcamento";
import { Bolinha, Cartao } from "@/components/ui";
import { Conta, TipoConta } from "@/lib/api";
import { brl } from "@/lib/format";

const ORDEM_TIPO: Record<TipoConta, number> = { CORRENTE: 0, DINHEIRO: 1, INVESTIMENTO: 2, POUPANCA: 3 };

/** Padrão, demais correntes, dinheiro, investimentos, poupanças; inativas no fim. Empate: nome. */
export function ordenarContas(contas: Conta[]): Conta[] {
  return [...contas].sort(
    (a, b) =>
      Number(b.ativa) - Number(a.ativa) ||
      Number(b.padrao) - Number(a.padrao) ||
      ORDEM_TIPO[a.tipo] - ORDEM_TIPO[b.tipo] ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );
}

/** Uma linha por conta: tocar na linha abre o extrato; "Editar" fica à parte. */
export function ListaContas({ contas, onEditar }: { contas: Conta[]; onEditar: (c: Conta) => void }) {
  return (
    <Cartao className="overflow-hidden !p-0">
      <ul className="divide-y divide-slate-100">
        {ordenarContas(contas).map((c) => (
          <li key={c.id} className="flex items-center pr-2 hover:bg-slate-50 sm:pr-4">
            <Link
              href={`/extrato?conta=${c.id}`}
              title="Ver extrato"
              className={`flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-2 sm:pl-5 ${c.ativa ? "" : "opacity-60"}`}
            >
              <Bolinha cor={c.cor} className="h-3 w-3" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-slate-900">{c.nome}</span>
                  {c.padrao && <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] text-blue-700">Padrão</span>}
                  {!c.ativa && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">Inativa</span>}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {[NOME_TIPO_CONTA[c.tipo], c.titular].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className={`shrink-0 text-sm font-semibold tabular-nums ${c.saldo < 0 ? "text-red-700" : "text-slate-900"}`}>{brl(c.saldo)}</span>
            </Link>
            <button
              type="button"
              onClick={() => onEditar(c)}
              aria-label={`Editar ${c.nome}`}
              className="shrink-0 rounded-full px-3 py-2 text-xs text-blue-600 hover:bg-slate-100"
            >
              Editar
            </button>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
