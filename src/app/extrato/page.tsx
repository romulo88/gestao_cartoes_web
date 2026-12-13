"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell, Titulo } from "@/components/app-shell";
import { NOME_TIPO_CONTA, ValorComSinal } from "@/components/orcamento";
import { SeletorMes } from "@/components/seletor-mes";
import { Bolinha, Button, Campo, Cartao, Erro, Input, InputValor, Modal } from "@/components/ui";
import { ajustarSaldo, excluirAjuste, excluirTransferencia, Extrato, extratoConta, LinhaExtrato } from "@/lib/api";
import { brl, dataBr, hojeIso, lerValor, mesAtual, valorParaInput } from "@/lib/format";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

/** ?conta=ID vindo de Contas/Orçamento/Painel. Via useSearchParams (com Suspense): numa
 * navegação pelo Link, window.location ainda tem a URL da página anterior. */
function contaValida(v: string | null): number | null {
  return v && /^\d+$/.test(v) ? Number(v) : null;
}

export default function ExtratoPage() {
  return (
    <Suspense>
      <ExtratoConteudo />
    </Suspense>
  );
}

/** Extrato de uma conta no mês, com saldo linha a linha e ajuste de saldo. */
function ExtratoConteudo() {
  const sessao = useSessaoObrigatoria();
  const contaId = contaValida(useSearchParams().get("conta"));
  const [mes, setMes] = useState(mesAtual);
  const [dados, setDados] = useState<Extrato | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ajustando, setAjustando] = useState(false);

  const carregar = useCallback(() => {
    if (contaId == null) return;
    extratoConta(contaId, mes)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
  }, [contaId, mes]);

  useEffect(() => {
    if (sessao) carregar();
  }, [sessao, carregar]);

  if (!sessao) return null;

  async function desfazer(l: LinhaExtrato) {
    const transf = l.tipo === "TRANSFERENCIA_ENTRADA" || l.tipo === "TRANSFERENCIA_SAIDA";
    if (l.id == null || !confirm(`Excluir ${transf ? "a transferência" : "o ajuste"} de ${dataBr(l.data)} (${brl(Math.abs(l.valor))})?`)) return;
    try {
      await (transf ? excluirTransferencia(l.id) : excluirAjuste(l.id));
      carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível excluir.");
    }
  }

  const conta = dados?.conta;
  return (
    <AppShell sessao={sessao}>
      <Titulo
        acoes={
          <>
            <SeletorMes mes={mes} atual={mesAtual()} onChange={setMes} />
            {conta && (
              <Button variant="secondary" onClick={() => setAjustando(true)}>
                Ajustar saldo
              </Button>
            )}
          </>
        }
      >
        {conta ? (
          <span className="flex items-center gap-2">
            <Bolinha cor={conta.cor} className="h-3 w-3" /> Extrato · {conta.nome}
          </span>
        ) : (
          "Extrato"
        )}
      </Titulo>
      <Erro mensagem={erro} />
      {contaId == null && (
        <Cartao>
          <p className="text-sm text-slate-600">
            Escolha uma conta em{" "}
            <Link href="/contas" className="text-blue-700 hover:underline">
              Contas
            </Link>
            .
          </p>
        </Cartao>
      )}

      {dados && conta && (
        <>
          <p className="mb-4 text-sm text-slate-500">
            {NOME_TIPO_CONTA[conta.tipo]}
            {conta.titular && ` · ${conta.titular}`} · saldo hoje <strong className="text-slate-900">{brl(conta.saldo)}</strong>
          </p>
          <Cartao className="!p-0">
            <table className="w-full table-fixed text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400">
                  <th className="w-14 px-4 py-2 font-medium sm:w-20">Data</th>
                  <th className="px-2 py-2 font-medium">Descrição</th>
                  <th className="w-24 px-2 py-2 text-right font-medium sm:w-32">Valor</th>
                  <th className="hidden w-32 px-4 py-2 text-right font-medium sm:table-cell">Saldo</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-100 text-slate-500">
                  <td className="px-4 py-2" />
                  <td className="px-2 py-2 text-xs">Saldo anterior</td>
                  <td className="px-2 py-2" />
                  <td className="hidden px-4 py-2 text-right sm:table-cell">{brl(dados.saldoAnterior)}</td>
                </tr>
                {dados.linhas.map((l, i) => {
                  const desfazivel = l.tipo === "AJUSTE" || l.tipo === "TRANSFERENCIA_ENTRADA" || l.tipo === "TRANSFERENCIA_SAIDA";
                  return (
                    <tr key={`${l.tipo}-${l.id}-${i}`} className="border-t border-slate-100">
                      <td className="px-4 py-2 text-slate-500">{dataBr(l.data).slice(0, 5)}</td>
                      <td className="px-2 py-2">
                        <span className="block truncate text-slate-900">{l.descricao}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {l.detalhe}
                          <span className="sm:hidden">{l.detalhe ? " · " : ""}saldo {brl(l.saldo)}</span>
                          {desfazivel && (
                            <button onClick={() => desfazer(l)} className="ml-2 text-red-600 hover:underline">
                              excluir
                            </button>
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right">
                        {l.tipo === "SALDO_INICIAL" ? brl(l.valor) : <ValorComSinal valor={l.valor} />}
                      </td>
                      <td className="hidden px-4 py-2 text-right text-slate-700 sm:table-cell">{brl(l.saldo)}</td>
                    </tr>
                  );
                })}
                {dados.linhas.length === 0 && (
                  <tr className="border-t border-slate-100">
                    <td colSpan={4} className="px-4 py-3 text-sm text-slate-400">
                      Nada nesta conta neste mês.
                    </td>
                  </tr>
                )}
                <tr className="border-t border-slate-200 font-medium">
                  <td className="px-4 py-2" />
                  <td className="px-2 py-2 text-xs text-slate-500">Saldo no fim do mês</td>
                  <td className="px-2 py-2 text-right sm:hidden">{brl(dados.saldoFinal)}</td>
                  <td className="hidden px-2 py-2 sm:table-cell" />
                  <td className="hidden px-4 py-2 text-right text-slate-900 sm:table-cell">{brl(dados.saldoFinal)}</td>
                </tr>
              </tbody>
            </table>
          </Cartao>
        </>
      )}

      {ajustando && conta && contaId != null && (
        <ModalAjuste
          contaNome={conta.nome}
          saldoAtual={conta.saldo}
          onFechar={() => setAjustando(false)}
          onConfirmar={async (valor, data) => {
            await ajustarSaldo(contaId, valor, data);
            setAjustando(false);
            carregar();
          }}
        />
      )}
    </AppShell>
  );
}

function ModalAjuste({
  contaNome,
  saldoAtual,
  onFechar,
  onConfirmar,
}: {
  contaNome: string;
  saldoAtual: number;
  onFechar: () => void;
  onConfirmar: (valor: number, data: string) => Promise<void>;
}) {
  const [valor, setValor] = useState(valorParaInput(saldoAtual));
  const [data, setData] = useState(hojeIso());
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const negativo = valor.trim().startsWith("-");
    const v = lerValor(valor.replace("-", ""));
    if (v == null) return setErro("Informe o saldo do banco.");
    try {
      await onConfirmar(negativo ? -v : v, data);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível ajustar.");
    }
  }

  return (
    <Modal titulo={`Ajustar saldo · ${contaNome}`} aberto onFechar={onFechar}>
      <form onSubmit={salvar} className="space-y-4">
        <p className="text-sm text-slate-600">
          Saldo calculado hoje: <strong>{brl(saldoAtual)}</strong>. Informe o que o banco mostra; a diferença entra como ajuste (não conta
          como receita nem despesa).
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Saldo no banco (R$)">
            <InputValor value={valor} onChange={setValor} permitirNegativo required autoFocus />
          </Campo>
          <Campo label="No fim do dia">
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          </Campo>
        </div>
        <Erro mensagem={erro} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit">Ajustar</Button>
        </div>
      </form>
    </Modal>
  );
}
