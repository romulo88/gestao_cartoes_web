"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppShell, Titulo } from "@/components/app-shell";
import { ChipSituacao, FormMovimento, ModalPagar, ModalTransferir } from "@/components/orcamento";
import { SeletorMes } from "@/components/seletor-mes";
import { Bolinha, Button, Cartao, Erro } from "@/components/ui";
import {
  desfazerPagamentoFatura,
  desfazerPagamentoMovimento,
  FaturaOrcamento,
  Movimento,
  Orcamento,
  orcamentoDoMes,
  pagarFatura,
  pagarMovimento,
  TIPOS_DIA_A_DIA,
  TipoMovimento,
} from "@/lib/api";
import { brl, dataBr, diaMes, hojeIso, mesAtual, mesCurto } from "@/lib/format";
import { useDadosBase } from "@/lib/use-dados-base";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

/** Mês ?mes=2026-12 vindo do painel. Via useSearchParams (com Suspense): numa navegação pelo
 * Link, window.location ainda tem a URL anterior quando a página é desenhada. */
function mesValido(m: string | null): string | null {
  return m && /^\d{4}-\d{2}$/.test(m) ? m : null;
}

type Pagando =
  | { tipo: "movimento"; m: Movimento }
  | { tipo: "fatura"; f: FaturaOrcamento };

/** Tela do mês: receitas, despesas e faturas (previsto x realizado), saldo de hoje e previsto. */
/**
 * Despesas fixas no cartão (seguro, assinaturas) + custo fixo do mês. Só para ver: o valor já
 * está na fatura, então não entra em "Despesas + faturas" nem no saldo previsto.
 */
function FixasNoCartao({ o }: { o: Orcamento }) {
  const despesasMensais = o.despesas.filter((d) => d.recorrenteId != null).reduce((s, d) => s + d.valor, 0);
  // `??`: o front pode entrar no ar antes do backend com a V8 (deploys separados).
  const fixas = o.fixasCartao ?? [];
  const totalFixas = o.fixasCartaoTotal ?? 0;
  return (
    <Cartao className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className="text-sm font-semibold text-slate-900">Fixas no cartão</h2>
        <span className="text-xs text-slate-500">{brl(totalFixas)} · já incluso nas faturas</span>
      </div>
      {fixas.length ? (
        <ul className="mt-2">
          {fixas.map((f) => (
            <li key={`${f.compraId != null ? `c${f.compraId}` : `r${f.recorrenciaId}`}-${f.numero}`} className="flex items-center justify-between gap-3 border-t border-slate-100 py-2 text-sm first:border-t-0">
              <span className="min-w-0">
                <span className="block truncate text-slate-900">
                  {f.descricao}
                  {f.qtdParcelas > 1 && <span className="text-slate-500"> ({f.numero}/{f.qtdParcelas})</span>}
                </span>
                <span className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Bolinha cor={f.cartao.cor} /> {f.cartao.nome}
                  {f.previsto && <span className="text-slate-400">· previsto</span>}
                </span>
              </span>
              <span className="shrink-0 text-slate-900">{brl(f.valor)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-400">
          Nenhuma. Marque “Despesa fixa” na compra no cartão ou na recorrência (seguro, assinaturas...).
        </p>
      )}
      <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-medium text-slate-900">Custo fixo do mês</span>
          <span className="font-semibold text-slate-900">{brl(despesasMensais + totalFixas)}</span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          despesas mensais da conta {brl(despesasMensais)} + fixas no cartão {brl(totalFixas)}
        </p>
      </div>
    </Cartao>
  );
}

export default function OrcamentoPage() {
  return (
    <Suspense>
      <OrcamentoPageConteudo />
    </Suspense>
  );
}

function OrcamentoPageConteudo() {
  const mesDaUrl = mesValido(useSearchParams().get("mes"));
  const sessao = useSessaoObrigatoria();
  const { categorias, recarregar: recarregarBase } = useDadosBase(!!sessao);
  const [mes, setMes] = useState(() => mesDaUrl ?? mesAtual());
  const [dados, setDados] = useState<Orcamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState<{ tipo: TipoMovimento; m: Movimento | null } | null>(null);
  const [pagando, setPagando] = useState<Pagando | null>(null);
  const [transferindo, setTransferindo] = useState(false);

  const carregar = useCallback(() => {
    orcamentoDoMes(mes)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
  }, [mes]);

  useEffect(() => {
    if (sessao) carregar();
  }, [sessao, carregar]);

  if (!sessao) return null;

  const contas = dados?.contas ?? [];
  // O saldo do orçamento é só das contas do dia a dia; poupança e investimento ficam de fora.
  const correntes = contas.filter((c) => c.ativa && TIPOS_DIA_A_DIA.includes(c.tipo));
  const fimDoMes = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  const avulsas = (dados?.despesas ?? []).filter((d) => d.recorrenteId == null);

  async function desfazer(acao: () => Promise<unknown>, texto: string) {
    if (!confirm(texto)) return;
    try {
      await acao();
      carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível desfazer.");
    }
  }

  const linhaMovimento = (m: Movimento) => {
    const receita = m.tipo === "RECEITA";
    return (
      <li key={m.id} className="flex items-center gap-3 border-t border-slate-100 py-2.5 text-sm">
        <span className="w-11 shrink-0 text-xs text-slate-500">{diaMes(m.vencimento)}</span>
        <button onClick={() => setForm({ tipo: m.tipo, m })} className="min-w-0 flex-1 text-left hover:underline">
          <span className="block truncate text-slate-900">
            {m.descricao}
            {m.recorrenteId != null && <span className="ml-1.5 text-xs text-slate-400">↻</span>}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {m.situacao === "ATRASADO" && <span className="mr-1.5 text-red-700">⚠ atrasado ·</span>}
            {[m.categoria?.nome, m.conta?.nome].filter(Boolean).join(" · ") || "sem categoria"}
          </span>
        </button>
        <span className={`shrink-0 text-right ${receita ? "text-emerald-700" : "text-slate-900"}`}>{brl(m.valor)}</span>
        <span className="w-16 shrink-0 text-right sm:w-28">
          {m.situacao === "PAGO" && m.recorrenteId == null ? (
            // Avulso: entrou na própria data; para mudar, edita ou exclui (toque na descrição).
            <ChipSituacao situacao="PAGO" pagoEm={m.pagoEm} receita={receita} />
          ) : m.situacao === "PAGO" ? (
            <button
              title="Desfazer o pagamento"
              onClick={() => desfazer(() => desfazerPagamentoMovimento(m.id), `Desfazer o ${receita ? "recebimento" : "pagamento"} de "${m.descricao}"?`)}
            >
              <ChipSituacao situacao="PAGO" pagoEm={m.pagoEm} receita={receita} />
            </button>
          ) : (
            <button
              onClick={() => setPagando({ tipo: "movimento", m })}
              className={`rounded-full border px-2.5 py-0.5 text-xs hover:bg-slate-50 ${m.situacao === "ATRASADO" ? "border-red-300 text-red-700" : "border-slate-300 text-slate-900"}`}
            >
              {receita ? "Recebi" : "Paguei"}
            </button>
          )}
        </span>
      </li>
    );
  };

  const linhaFatura = (f: FaturaOrcamento) => (
    <li key={f.cartao.id!} className="flex items-center gap-3 border-t border-slate-100 py-2.5 text-sm">
      <span className="w-11 shrink-0 text-xs text-slate-500">{diaMes(f.dataVencimento)}</span>
      <Link href={`/faturas?mes=${f.competencia}`} className="min-w-0 flex-1 hover:underline">
        <span className="flex items-center gap-1.5 truncate text-slate-900">
          <Bolinha cor={f.cartao.cor} /> {f.cartao.nome}
        </span>
        <span className="block truncate text-xs text-slate-500">
          {f.situacao === "ATRASADO" && !f.pagamento && <span className="mr-1.5 text-red-700">⚠ atrasada ·</span>}
          {f.aberta ? `fecha ${diaMes(f.dataFechamento)} · ainda aberta, pode mudar` : `fechou ${diaMes(f.dataFechamento)}`}
          {f.pagamento && f.pagamento.valor !== f.total && ` · fatura ${brl(f.total)}`}
        </span>
      </Link>
      <span className="shrink-0 text-right text-slate-900">{brl(f.pagamento ? f.pagamento.valor : f.total)}</span>
      <span className="w-16 shrink-0 text-right sm:w-28">
        {f.pagamento ? (
          <button
            title={`Pago pela conta ${f.pagamento.conta.nome}. Clique para desfazer.`}
            onClick={() =>
              desfazer(() => desfazerPagamentoFatura(f.cartao.id!, f.competencia), `Desfazer o pagamento da fatura ${f.cartao.nome}?`)
            }
          >
            <ChipSituacao situacao="PAGO" pagoEm={f.pagamento.data} />
          </button>
        ) : f.situacao === "ANTERIOR" ? (
          <ChipSituacao situacao="ANTERIOR" />
        ) : (
          <button
            onClick={() => setPagando({ tipo: "fatura", f })}
            className={`rounded-full border px-2.5 py-0.5 text-xs hover:bg-slate-50 ${f.situacao === "ATRASADO" ? "border-red-300 text-red-700" : "border-slate-300 text-slate-900"}`}
          >
            Pagar
          </button>
        )}
      </span>
    </li>
  );

  const secao = (titulo: string, realizado: number, previsto: number, vazio: string, itens: React.ReactNode[]) => (
    // min-w-0: item de grid não encolhe sozinho - sem isso a lista estoura a largura no celular.
    <Cartao className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className="text-sm font-semibold text-slate-900">{titulo}</h2>
        <span className="text-xs text-slate-500">
          {brl(realizado)} de {brl(previsto)}
        </span>
      </div>
      {itens.length ? <ul className="mt-2">{itens}</ul> : <p className="mt-3 text-sm text-slate-400">{vazio}</p>}
    </Cartao>
  );

  const totalFaturasPrevisto = dados?.faturas.reduce((s, f) => s + (f.pagamento ? f.pagamento.valor : f.total), 0) ?? 0;
  const totalFaturasPago = dados?.faturas.reduce((s, f) => s + (f.pagamento ? f.pagamento.valor : 0), 0) ?? 0;

  return (
    <AppShell sessao={sessao}>
      <Titulo
        acoes={
          <>
            <SeletorMes mes={mes} atual={mesAtual()} onChange={setMes} />
            <Button variant="secondary" onClick={() => setForm({ tipo: "RECEITA", m: null })}>
              + Receita
            </Button>
            <Button variant="secondary" onClick={() => setForm({ tipo: "DESPESA", m: null })}>
              + Despesa
            </Button>
            <Button variant="secondary" onClick={() => setTransferindo(true)}>
              ⇄ Transferir
            </Button>
          </>
        }
      >
        Orçamento
      </Titulo>
      <Erro mensagem={erro} />

      {dados && contas.length === 0 && (
        <Cartao className="mb-6 border-blue-200 bg-blue-50">
          <p className="text-sm text-slate-700">
            Comece cadastrando suas contas (banco, poupança, dinheiro) com o saldo de hoje - é a partir dele que o saldo é calculado.{" "}
            <Link href="/contas" className="font-medium text-blue-700 hover:underline">
              Cadastrar contas →
            </Link>
          </p>
        </Cartao>
      )}

      {dados && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Cartao>
              <p className="text-xs font-medium text-slate-500">Saldo nas contas correntes</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{brl(dados.saldoHoje)}</p>
              <p className="mt-1 text-xs text-slate-500">hoje · {correntes.length} conta(s), sem poupança/investimento</p>
            </Cartao>
            <Cartao>
              <p className="text-xs font-medium text-slate-500">Receitas de {mesCurto(mes)}</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{brl(dados.receitasPrevisto)}</p>
              <p className="mt-1 text-xs text-slate-500">recebido {brl(dados.receitasRealizado)}</p>
            </Cartao>
            <Cartao>
              <p className="text-xs font-medium text-slate-500">Despesas + faturas</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{brl(dados.despesasPrevisto)}</p>
              <p className="mt-1 text-xs text-slate-500">pago {brl(dados.despesasRealizado)}</p>
            </Cartao>
            <Cartao>
              <p className="text-xs font-medium text-slate-500">
                Saldo previsto em {String(fimDoMes).padStart(2, "0")}/{mes.slice(5, 7)}
              </p>
              <p className={`mt-1 text-2xl font-semibold ${dados.saldoPrevistoFimMes != null && dados.saldoPrevistoFimMes < 0 ? "text-red-700" : "text-slate-900"}`}>
                {dados.saldoPrevistoFimMes != null ? brl(dados.saldoPrevistoFimMes) : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">{dados.saldoPrevistoFimMes != null ? "se tudo pendente for pago" : "cadastre suas contas"}</p>
            </Cartao>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {dados.atrasados.quantidade > 0 && (
              <span className="rounded-full bg-red-50 px-3 py-1 text-red-700">
                ⚠ {dados.atrasados.quantidade} atrasada(s) · {brl(dados.atrasados.total)}
              </span>
            )}
            {dados.proximos7Dias.quantidade > 0 && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-800">
                ◷ vence em até 7 dias: {dados.proximos7Dias.quantidade} · {brl(dados.proximos7Dias.total)}
              </span>
            )}
            {correntes.map((c) => (
              <Link key={c.id} href={`/extrato?conta=${c.id}`} className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200">
                <Bolinha cor={c.cor} /> {c.nome}
                {c.padrao && <span className="text-slate-400">(padrão)</span>} {brl(c.saldo)}
              </Link>
            ))}
            <Link href="/contas-fixas" className="rounded-full px-3 py-1 text-blue-600 hover:bg-blue-50">
              ↻ Contas fixas
            </Link>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {secao(
              "Receitas",
              dados.receitasRealizado,
              dados.receitasPrevisto,
              "Nenhuma receita neste mês. Use + Receita (marque “Repetir todo mês” para o salário).",
              dados.receitas.map(linhaMovimento),
            )}
            {secao(
              "Despesas",
              // Agendado (data futura) ainda não saiu - igual ao realizado das receitas no backend.
              dados.despesas.filter((d) => d.pagoEm && d.pagoEm <= hojeIso()).reduce((s, d) => s + d.valor, 0),
              dados.despesas.reduce((s, d) => s + d.valor, 0),
              "Nenhuma despesa de conta neste mês (aluguel, luz, escola...).",
              // Aqui só as fixas (↻). Débito/Pix avulso vive em Lançamentos; fica uma linha de
              // resumo porque ele continua nos totais e no saldo previsto.
              [
                ...dados.despesas.filter((d) => d.recorrenteId != null).map(linhaMovimento),
                ...(avulsas.length > 0
                  ? [
                      <li key="avulsas" className="flex items-center gap-3 border-t border-slate-100 py-2.5 text-sm">
                        <span className="w-11 shrink-0">
                          <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-red-600" />
                        </span>
                        <Link
                          href={`/lancamentos?tipo=debito&de=${mes}-01&ate=${mes}-${String(fimDoMes).padStart(2, "0")}`}
                          className="min-w-0 flex-1 text-slate-700 hover:underline"
                        >
                          Débito/Pix do mês <span className="text-xs text-slate-500">({avulsas.length}) · ver em Lançamentos →</span>
                        </Link>
                        <span className="shrink-0 font-medium text-slate-900">{brl(avulsas.reduce((s, d) => s + d.valor, 0))}</span>
                      </li>,
                    ]
                  : []),
              ],
            )}
          </div>
          <FixasNoCartao o={dados} />
          {secao("Faturas de cartão", totalFaturasPago, totalFaturasPrevisto, "Nenhuma fatura vence neste mês.", dados.faturas.map(linhaFatura))}
          {dados.inicioDoControle && (
            <p className="text-xs text-slate-400">
              O controle começa em {dataBr(dados.inicioDoControle)} (saldo inicial mais antigo): o que venceu antes disso não conta como atraso.
            </p>
          )}
        </div>
      )}

      {form && (
        <FormMovimento
          key={form.m?.id ?? `novo-${form.tipo}`}
          tipo={form.tipo}
          movimento={form.m}
          contas={contas}
          categorias={categorias}
          mesSugerido={mes}
          onFechar={() => setForm(null)}
          onSalvo={() => {
            setForm(null);
            carregar();
          }}
          onCategoriaCriada={recarregarBase}
        />
      )}

      {pagando?.tipo === "movimento" && (
        <ModalPagar
          titulo={`${pagando.m.tipo === "RECEITA" ? "Recebi" : "Paguei"}: ${pagando.m.descricao}`}
          valorSugerido={pagando.m.valor}
          contaSugerida={pagando.m.conta?.id ?? null}
          contas={contas}
          onFechar={() => setPagando(null)}
          onConfirmar={async (p) => {
            await pagarMovimento(pagando.m.id, p);
            setPagando(null);
            carregar();
          }}
        />
      )}
      {pagando?.tipo === "fatura" && (
        <ModalPagar
          titulo={`Pagar fatura ${pagando.f.cartao.nome} · ${mesCurto(pagando.f.competencia)}`}
          valorSugerido={pagando.f.total}
          contaSugerida={pagando.f.contaSugerida?.id ?? null}
          contas={contas}
          onFechar={() => setPagando(null)}
          onConfirmar={async (p) => {
            await pagarFatura(pagando.f.cartao.id!, pagando.f.competencia, p);
            setPagando(null);
            carregar();
          }}
        />
      )}
      {transferindo && (
        <ModalTransferir
          contas={contas}
          onFechar={() => setTransferindo(false)}
          onSalvo={() => {
            setTransferindo(false);
            carregar();
          }}
        />
      )}
    </AppShell>
  );
}
