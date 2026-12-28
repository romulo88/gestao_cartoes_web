import { Bolinha, Cartao } from "@/components/ui";
import { Recorrencia } from "@/lib/api";
import { brl, dataBr, mesCurto } from "@/lib/format";

const parada = (r: Recorrencia) => !r.ativa || r.encerrada;

/** Próxima cobrança primeiro; pausadas e encerradas no fim. Empate: descrição. */
function ordenar(itens: Recorrencia[]): Recorrencia[] {
  return [...itens].sort(
    (a, b) =>
      Number(parada(a)) - Number(parada(b)) ||
      (parada(a) ? 0 : a.proximaCobranca.localeCompare(b.proximaCobranca)) ||
      a.descricao.localeCompare(b.descricao, "pt-BR"),
  );
}

/** Uma linha por assinatura; tocar abre a edição (onde estão a data de fim e a observação). */
export function ListaAssinaturas({ itens, onEditar }: { itens: Recorrencia[]; onEditar: (r: Recorrencia) => void }) {
  return (
    <Cartao className="overflow-hidden !p-0">
      <ul className="divide-y divide-slate-100">
        {ordenar(itens).map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onEditar(r)}
              title="Editar"
              className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 sm:px-5 ${parada(r) ? "opacity-60" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-slate-900">{r.descricao}</span>
                  {r.fixa && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">Fixa</span>}
                  {parada(r) && (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                      {r.ativa ? "Encerrada" : "Pausada"}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                  <Bolinha cor={r.cartao.cor} />
                  <span className="truncate">{[r.cartao.nome, r.categoria?.nome].filter(Boolean).join(" · ")}</span>
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-semibold tabular-nums text-slate-900">
                  {brl(r.valor)}
                  <span className="text-xs font-normal text-slate-500">
                    {r.periodicidade === "ANUAL" ? "/ano" : "/mês"}
                    {r.qtdParcelas > 1 && ` em ${r.qtdParcelas}x`}
                  </span>
                </span>
                {!parada(r) && (
                  <span className="mt-0.5 block text-xs text-slate-500">
                    cobra em {dataBr(r.proximaCobranca)}
                    <span className="hidden sm:inline"> · fatura de {mesCurto(r.proximaFatura)}</span>
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
