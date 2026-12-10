"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { agruparPorCategoria, BarraLimite, BarrasCategorias, GraficoMeses, GraficoReceitasDespesas, RoscasPorCartao } from "@/components/graficos";
import { Bolinha, Cartao, COR_DEBITO, COR_FATURA_PAGA, COR_RECEITA, COR_TRANSFERENCIA, Quadradinho } from "@/components/ui";
import { TIPOS_DIA_A_DIA } from "@/lib/api";
import type { Atividade, Conta, Dashboard, FaturasDoMes, Movimento, ProximoMesPainel, ReceitasDespesasMes } from "@/lib/api";
import { brl, diaMes, mesAtual, mesCurto, somarMeses } from "@/lib/format";

/**
 * Tudo o que já vence no mês seguinte (despesas + faturas que vencem nele) contra as receitas
 * previstas - para ajustar os gastos do mês atual. Leva ao Orçamento aberto nesse mês.
 */
function CardProximoMes({ o }: { o: ProximoMesPainel }) {
  const despesas = o.despesas.reduce((s, m) => s + m.valor, 0);
  const faturas = o.faturas.reduce((s, f) => s + (f.pagamento ? f.pagamento.valor : f.total), 0);
  const abertas = o.faturas.filter((f) => f.aberta && !f.pagamento).length;
  const devido = despesas + faturas;
  const folga = o.receitasPrevisto - devido;
  return (
    <Link href={`/orcamento?mes=${o.mes}`} className="block rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 hover:bg-slate-50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Já devo em {mesCurto(o.mes)}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{brl(devido)}</p>
          <p className="mt-1 text-xs text-slate-500">
            despesas {brl(despesas)} · faturas {brl(faturas)}
          </p>
        </div>
        <span className="shrink-0 text-sm text-blue-600">Ver →</span>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Receitas previstas {brl(o.receitasPrevisto)} ·{" "}
        <span className={folga < 0 ? "font-medium text-red-700" : "font-medium text-emerald-700"}>
          {folga < 0 ? `faltam ${brl(-folga)}` : `sobram ${brl(folga)}`}
        </span>
      </p>
      {abertas > 0 && (
        <p className="mt-1 text-xs text-amber-700">
          {abertas === 1 ? "1 fatura ainda aberta: pode crescer" : `${abertas} faturas ainda abertas: podem crescer`} com as compras de agora.
        </p>
      )}
    </Link>
  );
}

/** Total das despesas mensais (aluguel, escola...) do mês, quanto já foi pago e o que falta. */
function CardDespesasMensais({ mes, itens }: { mes: string; itens: Movimento[] }) {
  const proximo = mes !== mesAtual();
  const total = itens.reduce((s, m) => s + m.valor, 0);
  const pagas = itens.filter((m) => m.situacao === "PAGO");
  const pago = pagas.reduce((s, m) => s + m.valor, 0);
  const atrasadas = itens.filter((m) => m.situacao === "ATRASADO").length;
  const pendentes = itens.length - pagas.length;
  return (
    <Link href="/contas-fixas" className="block rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 hover:bg-slate-50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Despesas mensais de {mesCurto(mes)}
            {proximo && <span className="ml-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">{mesCurto(mesAtual())} tudo pago ✓</span>}
          </p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{itens.length ? brl(total) : "—"}</p>
          <p className="mt-1 text-xs text-slate-500">
            {itens.length === 0
              ? "Nenhuma cadastrada. Use + Despesa mensal (aluguel, escola, luz...)."
              : `${itens.length} conta(s) · pago ${brl(pago)}${pendentes ? ` · falta ${brl(total - pago)} (${pendentes})` : " · tudo pago"}`}
            {atrasadas > 0 && <span className="ml-1.5 text-red-700">· ⚠ {atrasadas} atrasada(s)</span>}
          </p>
        </div>
        <span className="shrink-0 text-sm text-blue-600">Ver →</span>
      </div>
      {itens.length > 0 && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${total > 0 ? Math.min(100, (pago / total) * 100) : 0}%` }} />
        </div>
      )}
    </Link>
  );
}

/**
 * Conteúdo do painel (números, cartões, gráfico, categorias). Usado pelo painel do dono e
 * pela visualização por link (`somenteLeitura`: sem links para telas que pedem login).
 */
export function PainelVisao({
  dados,
  atual,
  onEscolherMes,
  faturas,
  contas,
  recentes,
  despesasMensais,
  proximoMes,
  receitasDespesas,
  somenteLeitura = false,
}: {
  dados: Dashboard;
  atual: string | null;
  /** Gráfico "Receitas x Despesas" (undefined = não mostra, caso do link compartilhado). */
  receitasDespesas?: ReceitasDespesasMes[] | null;
  onEscolherMes: (mes: string) => void;
  /** Itens das faturas do mês: hint das categorias e roscas por cartão (null = sem esses extras). */
  faturas: FaturasDoMes | null;
  /** Saldos no topo (undefined = não mostra a seção, caso do link compartilhado). */
  contas?: Conta[] | null;
  /** "Últimos 7 dias" (undefined = não mostra a seção, caso do link compartilhado). */
  recentes?: Atividade[] | null;
  /** Meses das contas fixas de despesa no mês corrente (undefined = não mostra, caso do link). */
  despesasMensais?: { mes: string; itens: Movimento[] } | null;
  /** Orçamento do mês seguinte, para o card "Já devo em..." (undefined = não mostra, caso do link). */
  proximoMes?: ProximoMesPainel | null;
  somenteLeitura?: boolean;
}) {
  const itensPorCategoria = useMemo(() => (faturas ? agruparPorCategoria(faturas) : null), [faturas]);
  const variacao = dados.totalMesAnterior > 0 ? ((dados.totalMes - dados.totalMesAnterior) / dados.totalMesAnterior) * 100 : null;
  const contasAtivas = (contas ?? []).filter((c) => c.ativa);
  // Dia a dia (corrente + dinheiro) em destaque; poupança e investimento em "Demais contas".
  const correntes = contasAtivas.filter((c) => TIPOS_DIA_A_DIA.includes(c.tipo));
  const demais = contasAtivas.filter((c) => !TIPOS_DIA_A_DIA.includes(c.tipo));
  const soma = (l: Conta[]) => l.reduce((s, c) => s + c.saldo, 0);
  const pilula = (c: Conta) => (
    <Link
      key={c.id}
      href={`/extrato?conta=${c.id}`}
      className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-200"
    >
      <Bolinha cor={c.cor} /> {c.nome}
      <span className={`font-medium ${c.saldo < 0 ? "text-red-700" : "text-slate-900"}`}>{brl(c.saldo)}</span>
    </Link>
  );

  return (
    <div className="space-y-6">
      {/* Saldos das contas (só no painel do dono - o link compartilhado não recebe `contas`). */}
      {contas && (
        <Cartao>
          {contasAtivas.length === 0 ? (
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Saldo nas contas correntes hoje</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">—</p>
              </div>
              <Link href="/contas" className="text-sm text-blue-600 hover:underline">
                Cadastre suas contas para ver os saldos →
              </Link>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">Saldo nas contas correntes hoje</p>
                  <p className={`mt-1 text-2xl font-semibold ${soma(correntes) < 0 ? "text-red-700" : "text-slate-900"}`}>
                    {correntes.length ? brl(soma(correntes)) : "—"}
                  </p>
                </div>
                {correntes.length > 0 && <div className="flex flex-wrap gap-2">{correntes.map(pilula)}</div>}
              </div>
              {demais.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-slate-100 pt-3">
                  <p className="text-sm text-slate-500">
                    Demais contas: <strong className={soma(demais) < 0 ? "text-red-700" : "text-slate-900"}>{brl(soma(demais))}</strong>
                  </p>
                  <div className="flex flex-wrap gap-2">{demais.map(pilula)}</div>
                </div>
              )}
            </>
          )}
        </Cartao>
      )}

      {/* Despesas mensais (contas fixas) do mês e o que já se deve no mês seguinte; cada card é um link. */}
      {(despesasMensais || proximoMes) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {despesasMensais && <CardDespesasMensais mes={despesasMensais.mes} itens={despesasMensais.itens} />}
          {proximoMes && <CardProximoMes o={proximoMes} />}
        </div>
      )}

      {/* Números do mês */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Cartao>
          <p className="text-xs font-medium text-slate-500">Faturas de {mesCurto(dados.competencia)}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{brl(dados.totalMes)}</p>
          {variacao != null && (
            <p className="mt-1 text-xs text-slate-500">
              {variacao >= 0 ? "▲" : "▼"} {Math.abs(variacao).toFixed(0)}% vs. {mesCurto(dados.serie[5]?.competencia ?? dados.competencia)}
            </p>
          )}
        </Cartao>
        <Cartao>
          <p className="text-xs font-medium text-slate-500">Já comprometido a partir de {mesCurto(somarMeses(dados.competencia, 1))}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{brl(dados.comprometidoFuturo)}</p>
          <p className="mt-1 text-xs text-slate-500">parcelas que ainda vão cair</p>
        </Cartao>
      </div>

      {/* Um cartão por cartão */}
      {dados.cartoes.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {dados.cartoes.map((c) => {
            const conteudo = (
              <Cartao className={`h-full ${somenteLeitura ? "" : "transition hover:border-slate-300"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    <Bolinha cor={c.cartao.cor} className="h-3 w-3" />
                    {c.cartao.nome}
                  </span>
                  <span className="text-xs text-slate-400">
                    fecha {diaMes(c.dataFechamento)} · vence {diaMes(c.dataVencimento)}
                  </span>
                </div>
                <p className="mt-3 text-xl font-semibold text-slate-900">{brl(c.totalMes)}</p>
                <div className="mt-3">
                  {c.limite != null ? (
                    <BarraLimite usado={c.emAberto} limite={c.limite} />
                  ) : (
                    <p className="text-xs text-slate-400">{brl(c.emAberto)} a vencer · sem limite cadastrado</p>
                  )}
                </div>
              </Cartao>
            );
            return somenteLeitura ? (
              <div key={c.cartao.id}>{conteudo}</div>
            ) : (
              <Link key={c.cartao.id} href={`/faturas?mes=${dados.competencia}`} className="block">
                {conteudo}
              </Link>
            );
          })}
        </div>
      )}

      {recentes && <UltimosDias itens={recentes} />}

      {/* Categoria primeiro: à esquerda no desktop, em cima no celular. */}
      <div className="grid items-start gap-6 lg:grid-cols-5">
        <Cartao className="lg:col-span-2">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Por categoria</h2>
            {!somenteLeitura && (
              <Link href="/categorias" className="text-xs text-blue-600 hover:underline">
                limites
              </Link>
            )}
          </div>
          <BarrasCategorias categorias={dados.categorias} itens={itensPorCategoria} />
        </Cartao>
        <Cartao className="lg:col-span-3">
          <h2 className="mb-5 text-sm font-semibold text-slate-900">Faturas mês a mês</h2>
          <GraficoMeses
            serie={dados.serie}
            cartoes={dados.cartoes.map((c) => c.cartao)}
            mesSelecionado={dados.competencia}
            mesAtual={atual ?? dados.competencia}
            onEscolherMes={onEscolherMes}
          />
        </Cartao>
      </div>

      {receitasDespesas && receitasDespesas.length > 0 && (
        <Cartao>
          <h2 className="mb-5 text-sm font-semibold text-slate-900">Receitas x Despesas</h2>
          <GraficoReceitasDespesas meses={receitasDespesas} mesAtual={mesAtual()} />
        </Cartao>
      )}

      {/* Só aparece com gasto no mês (e só se os itens das faturas carregaram). */}
      {faturas && faturas.faturas.some((f) => f.itens.length > 0) && (
        <Cartao>
          <h2 className="mb-5 text-sm font-semibold text-slate-900">Categorias por cartão</h2>
          <RoscasPorCartao faturas={faturas} />
        </Cartao>
      )}
    </div>
  );
}

const ROTULO_TIPO: Record<Atividade["tipo"], string> = {
  COMPRA: "Compra",
  RECEITA: "Receita",
  DESPESA: "Despesa",
  FATURA: "Fatura paga",
  TRANSFERENCIA: "Transferência",
};
/** Mesma ideia de Lançamentos: bolinha = compra no cartão (cor do cartão); quadradinho = conta. */
const COR_QUADRADINHO: Record<Exclude<Atividade["tipo"], "COMPRA">, string> = {
  DESPESA: COR_DEBITO,
  TRANSFERENCIA: COR_TRANSFERENCIA,
  RECEITA: COR_RECEITA,
  FATURA: COR_FATURA_PAGA,
};
const LEGENDA: { tipo: Exclude<Atividade["tipo"], "COMPRA">; nome: string }[] = [
  { tipo: "DESPESA", nome: "débito/Pix" },
  { tipo: "TRANSFERENCIA", nome: "transferência" },
  { tipo: "RECEITA", nome: "receita" },
  { tipo: "FATURA", nome: "fatura paga" },
];

function Marcador({ item }: { item: Atividade }) {
  return item.tipo === "COMPRA" ? (
    <Bolinha cor={item.cor ?? "#94a3b8"} className="h-3 w-3" />
  ) : (
    <Quadradinho cor={COR_QUADRADINHO[item.tipo]} />
  );
}

const DIAS_SEMANA =["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
/** Itens mostrados antes do "Ver tudo". */
const VISIVEIS = 10;

/** "Hoje", "Ontem" ou "ter, 18/11" (sem passar por fuso: a data vem como 2026-11-18). */
function rotuloDia(iso: string): string {
  const [a, m, d] = iso.split("-").map(Number);
  const data = new Date(a, m - 1, d);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const diff = Math.round((hoje.getTime() - data.getTime()) / 86_400_000);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return `${DIAS_SEMANA[data.getDay()]}, ${diaMes(iso)}`;
}

/** O que aconteceu nos últimos 7 dias: compras, receitas/despesas pagas, faturas pagas e
 * transferências, agrupado por dia. */
function UltimosDias({ itens }: { itens: Atividade[] }) {
  const [tudo, setTudo] = useState(false);
  const visiveis = tudo ? itens : itens.slice(0, VISIVEIS);
  const saiu = itens.filter((i) => i.sentido === "SAIDA").reduce((s, i) => s + i.valor, 0);
  const entrou = itens.filter((i) => i.sentido === "ENTRADA").reduce((s, i) => s + i.valor, 0);

  // Agrupa mantendo a ordem (já vem do mais recente para o mais antigo).
  const grupos: { dia: string; itens: Atividade[] }[] = [];
  for (const i of visiveis) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.dia === i.data) ultimo.itens.push(i);
    else grupos.push({ dia: i.data, itens: [i] });
  }

  return (
    <Cartao>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-slate-900">Últimos 7 dias</h2>
        {itens.length > 0 && (
          <p className="text-xs text-slate-500">
            saiu <strong className="text-slate-900">{brl(saiu)}</strong>
            {entrou > 0 && (
              <>
                {" "}
                · entrou <strong className="text-emerald-700">{brl(entrou)}</strong>
              </>
            )}
          </p>
        )}
      </div>
      {itens.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">Nada nos últimos 7 dias.</p>
      ) : (
        <div className="mt-3 space-y-4">
          {/* Legenda só com os tipos que aparecem na lista. */}
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            {itens.some((i) => i.tipo === "COMPRA") && (
              <span className="flex items-center gap-1.5">
                <Bolinha cor="#94a3b8" /> cartão
              </span>
            )}
            {LEGENDA.filter((l) => itens.some((i) => i.tipo === l.tipo)).map((l) => (
              <span key={l.tipo} className="flex items-center gap-1.5">
                <Quadradinho cor={COR_QUADRADINHO[l.tipo]} /> {l.nome}
              </span>
            ))}
          </p>
          {grupos.map((g) => (
            <div key={g.dia}>
              <p className="mb-1 text-xs font-medium text-slate-500">{rotuloDia(g.dia)}</p>
              <ul>
                {g.itens.map((i) => (
                  <li key={`${i.tipo}-${i.id}`} className="flex items-center gap-3 border-t border-slate-100 py-2 text-sm">
                    <Marcador item={i} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-slate-900">{i.descricao}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {[ROTULO_TIPO[i.tipo], i.detalhe].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-right ${
                        i.sentido === "ENTRADA" ? "text-emerald-700" : i.sentido === "NEUTRO" ? "text-slate-500" : "text-slate-900"
                      }`}
                    >
                      {i.sentido === "ENTRADA" ? "+ " : i.sentido === "SAIDA" ? "− " : ""}
                      {brl(i.valor)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {itens.length > VISIVEIS && (
            <button onClick={() => setTudo((t) => !t)} className="text-xs text-blue-600 hover:underline">
              {tudo ? "Mostrar menos" : `Ver tudo (${itens.length})`}
            </button>
          )}
        </div>
      )}
    </Cartao>
  );
}
