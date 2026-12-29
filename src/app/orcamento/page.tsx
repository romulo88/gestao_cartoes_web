"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppShell, Titulo } from "@/components/app-shell";
import { ChipSituacao, FormMovimento, ModalPagar, ModalTransferir } from "@/components/orcamento";
import { SeletorMes } from "@/components/seletor-mes";
import { RotuloAcao } from "@/components/rotulo-acao";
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
  carteiraSemUso,
  TIPOS_DIA_A_DIA,
  TipoMovimento,
} from "@/lib/api";
import { brl, dataBr, diaMes, hojeIso, mesAtual, mesCurto, mesLongo } from "@/lib/format";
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

/**
 * Saldo previsto com contexto: em vez de um número (às vezes vermelho) solto, diz com quanto o mês
 * termina ou quanto falta, com a barra do que já foi pago das contas do mês.
 */
function PrevistoComContexto({ previsto, fim, nomeMes, pago, total }: { previsto: number | null; fim: string; nomeMes: string; pago: number; total: number }) {
  const pct = total > 0 ? Math.min(100, (pago / total) * 100) : 0;
  if (previsto == null) {
    return (
      <Cartao className="sm:col-span-2">
        <p className="text-xs font-medium text-slate-500">Saldo previsto em {fim}</p>
        <p className="mt-1 text-2xl font-semibold text-slate-900">—</p>
        <p className="mt-1 text-xs text-slate-500">cadastre suas contas</p>
      </Cartao>
    );
  }
  const falta = previsto < 0;
  return (
    <Cartao className={`sm:col-span-2 ${falta ? "border-amber-200" : ""}`}>
      <p className={`text-[11px] font-semibold uppercase tracking-wide ${falta ? "text-amber-700" : "text-emerald-700"}`}>
        {falta ? "Falta dinheiro" : "Sobra no fim do mês"}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        {falta ? `Para pagar tudo o que vence até ${fim}, faltam` : `Se tudo o que falta for pago, você termina ${nomeMes} com`}
      </p>
      <p className={`mt-1 text-3xl font-bold tabular-nums ${falta ? "text-amber-700" : "text-slate-900"}`}>{brl(Math.abs(previsto))}</p>
      {total > 0 && (
        <>
          <div className={`mt-3 h-2 overflow-hidden rounded-full ${falta ? "bg-amber-100" : "bg-slate-100"}`}>
            <div className={`h-full rounded-full ${falta ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            {Math.round(pct)}% das contas do mês já pagas ({brl(pago)} de {brl(total)})
          </p>
        </>
      )}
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
  const despesasFixas = (dados?.despesas ?? []).filter((d) => d.recorrenteId != null);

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
            {m.situacao === "ATRASADO" && <span className="mr-1.5 rounded bg-amber-50 px-1.5 py-px font-medium text-amber-800">venceu</span>}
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
              className={`rounded-full border px-2.5 py-0.5 text-xs hover:bg-slate-50 ${m.situacao === "ATRASADO" ? "border-amber-300 text-amber-800" : "border-slate-300 text-slate-900"}`}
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
          {f.situacao === "ATRASADO" && !f.pagamento && <span className="mr-1.5 rounded bg-amber-50 px-1.5 py-px font-medium text-amber-800">venceu</span>}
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
            className={`rounded-full border px-2.5 py-0.5 text-xs hover:bg-slate-50 ${f.situacao === "ATRASADO" ? "border-amber-300 text-amber-800" : "border-slate-300 text-slate-900"}`}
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
              <RotuloAcao acao="entrada">Receita</RotuloAcao>
            </Button>
            <Button variant="secondary" onClick={() => setForm({ tipo: "DESPESA", m: null })}>
              <RotuloAcao acao="saida">Despesa</RotuloAcao>
            </Button>
            <Button variant="secondary" onClick={() => setTransferindo(true)}>
              <RotuloAcao acao="transferir">Transferir</RotuloAcao>
            </Button>
          </>
        }
      >
        Meu mês
      </Titulo>
      <Erro mensagem={erro} />

      {dados && contas.every(carteiraSemUso) && (
        <Cartao className="mb-6 border-blue-200 bg-blue-50">
          <p className="text-sm text-slate-700">
            Comece cadastrando suas contas (banco, poupança, carteira) com o saldo de hoje - é a partir dele que o saldo é calculado.{" "}
            <Link href="/contas" className="font-medium text-blue-700 hover:underline">
              Cadastrar contas →
            </Link>
          </p>
        </Cartao>
      )}

      {dados && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <PrevistoComContexto
              previsto={dados.saldoPrevistoFimMes}
              fim={`${String(fimDoMes).padStart(2, "0")}/${mes.slice(5, 7)}`}
              nomeMes={mesLongo(mes).split(" ")[0]}
              pago={dados.despesasRealizado}
              total={dados.despesasPrevisto}
            />
            <Cartao>
              <p className="text-xs font-medium text-slate-500">{correntes.some((c) => c.tipo === "DINHEIRO") ? "Saldo em contas correntes e carteira hoje" : "Saldo nas contas correntes hoje"}</p>
              <p className={`mt-1 text-2xl font-semibold tabular-nums ${dados.saldoHoje < 0 ? "text-amber-700" : "text-slate-900"}`}>{brl(dados.saldoHoje)}</p>
            </Cartao>
            <Cartao>
              <p className="text-xs font-medium text-slate-500">Receitas de {mesCurto(mes)}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{brl(dados.receitasPrevisto)}</p>
              <p className="mt-1 text-xs text-slate-500">recebido {brl(dados.receitasRealizado)}</p>
            </Cartao>
            <Cartao>
              <p className="text-xs font-medium text-slate-500">Despesas + faturas</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{brl(dados.despesasPrevisto)}</p>
              <p className="mt-1 text-xs text-slate-500">pago {brl(dados.despesasRealizado)}</p>
            </Cartao>
          </div>

          {/* Um aviso só (âmbar) no lugar dos chips vermelhos: vencidas sem "Paguei" costumam ser esquecimento. */}
          {dados.atrasados.quantidade > 0 && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 font-bold text-amber-800">!</span>
              <p className="min-w-0 text-slate-800">
                <strong>
                  {dados.atrasados.quantidade === 1 ? "1 conta venceu e não foi marcada como paga" : `${dados.atrasados.quantidade} contas venceram e não foram marcadas como pagas`}
                </strong>
                <span className="text-amber-800"> · {brl(dados.atrasados.total)}</span>
                <span className="block text-xs text-slate-600">
                  Se já pagou, toque em “Paguei”/“Pagar” na linha marcada “venceu” (as de meses anteriores ficam no mês em que venceram).
                </span>
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2 text-xs">
            {dados.proximos7Dias.quantidade > 0 && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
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
              "Nenhuma receita neste mês. Use o botão Receita (marque “Repetir todo mês” para o salário).",
              dados.receitas.map(linhaMovimento),
            )}
            {secao(
              "Despesas",
              // Agendado (data futura) ainda não saiu - igual ao realizado das receitas no backend.
              despesasFixas.filter((d) => d.pagoEm && d.pagoEm <= hojeIso()).reduce((s, d) => s + d.valor, 0),
              despesasFixas.reduce((s, d) => s + d.valor, 0),
              "Nenhuma despesa fixa neste mês (aluguel, luz, escola...).",
              // Só as fixas (↻): débito/Pix avulso fica em Lançamentos. Ele continua no
              // "Despesas + faturas" e no saldo previsto (o dinheiro saiu da conta).
              despesasFixas.map(linhaMovimento),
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
