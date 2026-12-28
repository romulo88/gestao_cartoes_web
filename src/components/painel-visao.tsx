"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { agruparPorCategoria, BarrasCategorias, GraficoMeses, GraficoReceitasDespesas, RoscasPorCartao } from "@/components/graficos";
import { Bolinha, Cartao, COR_DEBITO, COR_FATURA_PAGA, COR_RECEITA, COR_TRANSFERENCIA, Quadradinho } from "@/components/ui";
import { CartaoCredito } from "@/components/cartao-credito";
import { ordenarContas } from "@/components/lista-contas";
import { carteiraSemUso, TIPOS_DIA_A_DIA } from "@/lib/api";
import type { Atividade, Conta, Dashboard, FaturasDoMes, Movimento, ProximoMesPainel, ReceitasDespesasMes, ResumoMesPainel } from "@/lib/api";
import { brl, diaMes, mesAtual, mesCurto, mesLongo, somarMeses } from "@/lib/format";

/** Ícones de traço dos cards (SVG próprio, sem biblioteca). */
const ICONES = {
  fixas: <path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />,
  proximo: <path d="M5 12h14M13 6l6 6-6 6" />,
  fatura: (
    <>
      <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
      <path d="M2.5 10h19" />
    </>
  ),
  parcelas: <path d="M4 6h16M4 12h16M4 18h10" />,
};

/** Quadradinho colorido com o ícone, no canto dos cards. */
function IconeCard({ icone, tom }: { icone: keyof typeof ICONES; tom: string }) {
  return (
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tom}`}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {ICONES[icone]}
      </svg>
    </span>
  );
}

/** Cabeçalho comum dos cards pequenos: ícone + rótulo (+ "Ver →" quando é link). */
function TopoCard({ icone, tom, children, link = false }: { icone: keyof typeof ICONES; tom: string; children: ReactNode; link?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <IconeCard icone={icone} tom={tom} />
      <p className="min-w-0 flex-1 text-xs font-medium text-slate-500">{children}</p>
      {link && <span className="shrink-0 text-sm text-blue-600">Ver →</span>}
    </div>
  );
}

/**
 * Destaque do topo do painel: como está o mês de hoje - saldo, o que ainda entra e sai até o
 * fim do mês e com quanto ele termina (mesma conta do saldo previsto em Meu mês).
 */
function DestaqueMes({ mes, r, correntes, demais }: { mes: string; r: ResumoMesPainel; correntes: Conta[]; demais: Conta[] }) {
  const fim = `${new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate()}/${mes.slice(5, 7)}`;
  const sai = r.saiDespesas + r.saiFaturas;
  const pagoPct = r.contasDoMes > 0 ? Math.min(100, (r.contasPagas / r.contasDoMes) * 100) : 0;
  const falta = r.saldoPrevisto < 0;
  const nomeMes = mesLongo(mes).split(" ")[0];
  // Dinheiro na carteira é do dia a dia: já está no saldo; aqui só mostra a divisão.
  const carteira = correntes.filter((c) => c.tipo === "DINHEIRO");
  const emDinheiro = carteira.reduce((s, c) => s + c.saldo, 0);
  const pilula = (c: Conta) => (
    <Link
      key={c.id}
      href={`/extrato?conta=${c.id}`}
      className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-slate-200 hover:bg-white/20"
    >
      <Bolinha cor={c.cor} /> {c.nome}
      <span className={`font-medium tabular-nums ${c.saldo < 0 ? "text-amber-300" : "text-white"}`}>{brl(c.saldo)}</span>
    </Link>
  );
  return (
    <section className="rounded-3xl bg-slate-900 p-5 text-white sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-300">Como está {nomeMes}</h2>
        <Link href={`/orcamento?mes=${mes}`} className="text-xs text-blue-300 hover:text-blue-200">
          Abrir Meu mês →
        </Link>
      </div>
      <div className="mt-4 grid gap-5 sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-400">{carteira.length > 0 ? "Saldo em contas correntes e carteira hoje" : "Saldo nas contas correntes hoje"}</p>
          <p className={`mt-1 text-3xl font-bold tracking-tight tabular-nums ${r.saldoHoje < 0 ? "text-amber-300" : ""}`}>{brl(r.saldoHoje)}</p>
          {carteira.length > 0 && (
            <p className="mt-1 text-xs text-slate-400">
              contas correntes {brl(r.saldoHoje - emDinheiro)} · carteira {brl(emDinheiro)}
            </p>
          )}
        </div>
        <div>
          <p className="text-xs text-slate-400">Ainda entra até {fim}</p>
          <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-emerald-300">+ {brl(r.entra)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Ainda sai até {fim}</p>
          <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-orange-300">− {brl(sai)}</p>
          {sai > 0 && (
            <p className="mt-1 text-xs text-slate-400">
              contas {brl(r.saiDespesas)} · faturas {brl(r.saiFaturas)}
            </p>
          )}
        </div>
      </div>
      {correntes.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{correntes.map(pilula)}</div>}
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-slate-800 px-4 py-4 sm:px-5">
        <div className="min-w-[200px] flex-1">
          <div className="flex flex-wrap justify-between gap-x-4 text-xs text-slate-300">
            <span>{falta ? "Falta para fechar o mês" : "Sobra prevista no fim do mês"}</span>
            {r.contasDoMes > 0 && <span>{Math.round(pagoPct)}% das contas do mês já pagas</span>}
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-700">
            <div className="h-full rounded-full bg-blue-400" style={{ width: `${pagoPct}%` }} />
          </div>
        </div>
        <p className={`text-2xl font-bold tabular-nums ${falta ? "text-amber-300" : "text-white"}`}>{brl(Math.abs(r.saldoPrevisto))}</p>
      </div>
      {demais.length > 0 && (
        <p className="mt-3 text-xs text-slate-400">
          Em investimentos e poupanças:{" "}
          <Link
            href="/contas"
            title="Ver em Bancos"
            className="inline-block py-1 font-medium text-slate-200 tabular-nums underline decoration-slate-500 underline-offset-4 hover:text-white hover:decoration-white"
          >
            {brl(demais.reduce((s, c) => s + c.saldo, 0))}
          </Link>
        </p>
      )}
    </section>
  );
}

/** Gráficos de análise, recolhidos por padrão (a escolha fica guardada no aparelho). */
const CHAVE_ANALISES = "painel.analises";
function Analises({ children }: { children: ReactNode }) {
  // Só desenha no navegador (o painel espera a sessão), então dá para ler o storage direto.
  const [aberto, setAberto] = useState(() => typeof window !== "undefined" && localStorage.getItem(CHAVE_ANALISES) === "1");
  const alternar = () => {
    setAberto((a) => {
      localStorage.setItem(CHAVE_ANALISES, a ? "0" : "1");
      return !a;
    });
  };
  return (
    <section className="space-y-6">
      <button
        onClick={alternar}
        aria-expanded={aberto}
        className="flex w-full items-center justify-between rounded-2xl border border-dashed border-slate-300 px-5 py-4 text-left text-sm hover:bg-white"
      >
        <span>
          <span className="font-semibold text-slate-900">Gráficos</span>
          <span className="ml-2 text-slate-500">faturas mês a mês, receitas x despesas, categorias por cartão</span>
        </span>
        <span className="shrink-0 text-blue-600">{aberto ? "Esconder ▲" : "Mostrar ▼"}</span>
      </button>
      {aberto && children}
    </section>
  );
}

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
      <TopoCard icone="proximo" tom="bg-amber-100 text-amber-800" link>
        Já devo em {mesCurto(o.mes)}
      </TopoCard>
      <p className="mt-3 text-2xl font-semibold tabular-nums text-slate-900">{brl(devido)}</p>
      <p className="mt-1 text-xs text-slate-500">
        despesas {brl(despesas)} · faturas {brl(faturas)}
      </p>
      <p className="mt-2 text-xs text-slate-500">
        Receitas previstas {brl(o.receitasPrevisto)} ·{" "}
        <span className={folga < 0 ? "font-medium text-amber-700" : "font-medium text-emerald-700"}>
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
      <TopoCard icone="fixas" tom="bg-indigo-100 text-indigo-800" link>
        Despesas mensais de {mesCurto(mes)}
        {proximo && <span className="ml-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">{mesCurto(mesAtual())} tudo pago ✓</span>}
      </TopoCard>
      <p className="mt-3 text-2xl font-semibold tabular-nums text-slate-900">{itens.length ? brl(total) : "—"}</p>
      <p className="mt-1 text-xs text-slate-500">
        {itens.length === 0
          ? "Nenhuma cadastrada. Cadastre em Contas fixas (aluguel, escola, luz...)."
          : `${itens.length} conta(s) · pago ${brl(pago)}${pendentes ? ` · falta ${brl(total - pago)} (${pendentes})` : " · tudo pago"}`}
        {atrasadas > 0 && <span className="ml-1.5 font-medium text-amber-700">· {atrasadas} vencida(s) sem marcar</span>}
      </p>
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
  resumo,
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
  /** Destaque "Como está o mês" (undefined = não mostra, caso do link; null = sem contas). */
  resumo?: { mes: string; r: ResumoMesPainel | null } | null;
  somenteLeitura?: boolean;
}) {
  const itensPorCategoria = useMemo(() => (faturas ? agruparPorCategoria(faturas) : null), [faturas]);
  const variacao = dados.totalMesAnterior > 0 ? ((dados.totalMes - dados.totalMesAnterior) / dados.totalMesAnterior) * 100 : null;
  const contasAtivas = (contas ?? []).filter((c) => c.ativa);
  // Dia a dia (corrente + dinheiro) em destaque; poupança e investimento em "Demais contas".
  // A carteira aparece mesmo zerada: lembra que dinheiro vivo também é para ser controlado.
  const correntes = ordenarContas(contasAtivas.filter((c) => TIPOS_DIA_A_DIA.includes(c.tipo)));
  const demais = contasAtivas.filter((c) => !TIPOS_DIA_A_DIA.includes(c.tipo));

  const graficoMeses = (
    <Cartao>
      <h2 className="mb-5 text-sm font-semibold text-slate-900">Faturas mês a mês</h2>
      <GraficoMeses
        serie={dados.serie}
        cartoes={dados.cartoes.map((c) => c.cartao)}
        mesSelecionado={dados.competencia}
        mesAtual={atual ?? dados.competencia}
        onEscolherMes={onEscolherMes}
      />
    </Cartao>
  );
  const outrosGraficos = (
    <>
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
    </>
  );

  return (
    <div className="space-y-6">
      {/* Destaque do mês de hoje (só no painel do dono - o link compartilhado não recebe `resumo`). */}
      {resumo !== undefined && contas !== undefined && (
        resumo?.r ? (
          <DestaqueMes mes={resumo.mes} r={resumo.r} correntes={correntes} demais={demais} />
        ) : contas && contasAtivas.every(carteiraSemUso) ? (
          <Cartao>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div>
                <p className="text-xs font-medium text-slate-500">{correntes.length > 0 ? "Saldo na carteira hoje" : "Saldo nas contas correntes hoje"}</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{correntes.length > 0 ? brl(0) : "—"}</p>
              </div>
              <Link href="/contas" className="text-sm text-blue-600 hover:underline">
                Cadastre suas contas e o dinheiro da carteira para ver como está o mês →
              </Link>
            </div>
          </Cartao>
        ) : null
      )}

      {/* Cards pequenos: contas fixas, mês seguinte, faturas do mês e parcelas a vencer. */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {despesasMensais && <CardDespesasMensais mes={despesasMensais.mes} itens={despesasMensais.itens} />}
        {proximoMes && <CardProximoMes o={proximoMes} />}
        <Cartao>
          <TopoCard icone="fatura" tom="bg-emerald-100 text-emerald-800">
            Faturas de {mesCurto(dados.competencia)}
          </TopoCard>
          <p className="mt-3 text-2xl font-semibold tabular-nums text-slate-900">{brl(dados.totalMes)}</p>
          {variacao != null && (
            <p className="mt-1 text-xs text-slate-500">
              {variacao >= 0 ? "▲" : "▼"} {Math.abs(variacao).toFixed(0)}% vs. {mesCurto(dados.serie[5]?.competencia ?? dados.competencia)}
            </p>
          )}
        </Cartao>
        <Cartao>
          <TopoCard icone="parcelas" tom="bg-slate-100 text-slate-700">
            Já comprometido a partir de {mesCurto(somarMeses(dados.competencia, 1))}
          </TopoCard>
          <p className="mt-3 text-2xl font-semibold tabular-nums text-slate-900">{brl(dados.comprometidoFuturo)}</p>
          <p className="mt-1 text-xs text-slate-500">parcelas que ainda vão cair</p>
        </Cartao>
      </div>

      {/* Um cartão por cartão */}
      {dados.cartoes.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {dados.cartoes.map((c) => {
            const conteudo = (
              <CartaoCredito
                nome={c.cartao.nome}
                cor={c.cartao.cor}
                competencia={dados.competencia}
                totalMes={c.totalMes}
                limite={c.limite}
                emAberto={c.emAberto}
                dataFechamento={c.dataFechamento}
                dataVencimento={c.dataVencimento}
                clicavel={!somenteLeitura}
              />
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

      {/* Categoria à esquerda, últimos 7 dias à direita (no celular, um embaixo do outro). */}
      <div className="grid items-start gap-6 lg:grid-cols-5">
        <Cartao className="lg:col-span-2">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Para onde foi</h2>
            {!somenteLeitura && (
              <Link href="/categorias" className="text-xs text-blue-600 hover:underline">
                limites
              </Link>
            )}
          </div>
          <BarrasCategorias categorias={dados.categorias} itens={itensPorCategoria} />
        </Cartao>
        {recentes ? <div className="lg:col-span-3">{<UltimosDias itens={recentes} />}</div> : <div className="lg:col-span-3">{graficoMeses}</div>}
      </div>

      {/* Painel do dono: gráficos recolhidos em "Gráficos". Link compartilhado: tudo aberto. */}
      {recentes ? (
        <Analises>
          {graficoMeses}
          {outrosGraficos}
        </Analises>
      ) : (
        outrosGraficos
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
