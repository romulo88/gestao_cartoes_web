"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell, Titulo } from "@/components/app-shell";
import { FormCompra } from "@/components/form-compra";
import { FormMovimento } from "@/components/orcamento";
import { RotuloAcao } from "@/components/rotulo-acao";
import { Bolinha, Button, Cartao, COR_DEBITO, COR_TRANSFERENCIA, Erro, Input, Quadradinho, Select } from "@/components/ui";
import {
  Compra,
  Conta,
  excluirTransferencia,
  Lancamento,
  listarContas,
  listarLancamentos,
  Movimento,
  Pagina,
  TipoLancamento,
  TransferenciaItem,
} from "@/lib/api";
import { brl, dataBr, hojeIso, mesAtual, mesCurto, somarMeses } from "@/lib/format";
import { useDadosBase } from "@/lib/use-dados-base";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

/** Último dia do mês "yyyy-mm". */
function fimDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(a, m, 0).getDate()).padStart(2, "0")}`;
}

/** Data de hoje menos N dias, em yyyy-mm-dd (hora local). */
function diasAtras(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Atalhos de período. Calculados na hora do clique/desenho. */
const ATALHOS: { nome: string; datas: () => [string, string] }[] = [
  { nome: "Este mês", datas: () => [`${mesAtual()}-01`, fimDoMes(mesAtual())] },
  {
    nome: "Mês passado",
    datas: () => {
      const m = somarMeses(mesAtual(), -1);
      return [`${m}-01`, fimDoMes(m)];
    },
  },
  { nome: "Últimos 30 dias", datas: () => [diasAtras(29), hojeIso()] },
];

/**
 * Filtro "de onde": "" = tudo; "CARTAO" = só cartões; "c:<id>" = um cartão; "DEBITO"; "TRANSFERENCIA".
 * Vem também da URL (?tipo=debito&de=&ate=, link do Orçamento).
 */
function origemDaUrl(tipo: string | null): string {
  const t = (tipo ?? "").toUpperCase();
  return t === "DEBITO" || t === "TRANSFERENCIA" || t === "CARTAO" ? t : "";
}
const dataValida = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "");

export default function LancamentosPage() {
  return (
    <Suspense>
      <LancamentosConteudo />
    </Suspense>
  );
}

function LancamentosConteudo() {
  const params = useSearchParams();
  const sessao = useSessaoObrigatoria();
  const { cartoes, categorias, recarregar } = useDadosBase(!!sessao);
  const [contas, setContas] = useState<Conta[]>([]);
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [origem, setOrigem] = useState(() => origemDaUrl(params.get("tipo")));
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [emAberto, setEmAberto] = useState(false);
  // Período (yyyy-mm-dd); vazio = sem limite daquele lado.
  const [de, setDe] = useState(() => dataValida(params.get("de")));
  const [ate, setAte] = useState(() => dataValida(params.get("ate")));
  const [pagina, setPagina] = useState(0);
  const [dados, setDados] = useState<Pagina<Lancamento> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState<{ aberto: boolean; compra: Compra | null }>({ aberto: false, compra: null });
  const [debito, setDebito] = useState<Movimento | null>(null);
  const [novoDebito, setNovoDebito] = useState(false);

  // Busca só depois de parar de digitar.
  useEffect(() => {
    const t = setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(0);
    }, 350);
    return () => clearTimeout(t);
  }, [busca]);

  useEffect(() => {
    if (sessao) listarContas().then(setContas).catch(() => {});
  }, [sessao]);

  const cartaoId = origem.startsWith("c:") ? Number(origem.slice(2)) : null;
  const tipo: TipoLancamento | null = cartaoId != null ? "CARTAO" : origem ? (origem as TipoLancamento) : null;

  const carregar = useCallback(() => {
    listarLancamentos({ tipo, busca: buscaAplicada, cartaoId, categoriaId, emAberto, de, ate, pagina })
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
  }, [tipo, buscaAplicada, cartaoId, categoriaId, emAberto, de, ate, pagina]);

  useEffect(() => {
    if (sessao) carregar();
  }, [sessao, carregar]);

  if (!sessao) return null;

  function periodo(novoDe: string, novoAte: string) {
    setDe(novoDe);
    setAte(novoAte);
    setPagina(0);
  }

  async function excluir(t: TransferenciaItem) {
    if (!confirm(`Excluir a transferência de ${dataBr(t.data)} (${brl(t.valor)}) de ${t.origem.nome} para ${t.destino.nome}?`)) return;
    try {
      await excluirTransferencia(t.id);
      carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível excluir.");
    }
  }

  const hoje = hojeIso();

  function linha(l: Lancamento) {
    if (l.tipo === "CARTAO") {
      const c = l.compra;
      return (
        <li key={`c${c.id}`}>
          <button onClick={() => setForm({ aberto: true, compra: c })} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-slate-50">
            <Bolinha cor={c.cartao.cor} className="h-3 w-3" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <span className="truncate">{c.descricao}</span>
                {c.recorrenciaId != null && (
                  <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700" title="Lançada por uma assinatura">
                    ↻ recorrente
                  </span>
                )}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {dataBr(c.dataCompra)} · {c.cartao.nome}
                {c.categoria && <> · {c.categoria.nome}</>}
                {" · "}
                {c.qtdParcelas > 1 ? `${mesCurto(c.primeiraFatura)} a ${mesCurto(c.ultimaFatura)}` : `fatura ${mesCurto(c.primeiraFatura)}`}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-semibold text-slate-900">{brl(c.valorTotal)}</p>
              <p className="text-xs text-slate-500">
                {c.qtdParcelas > 1 ? `${c.qtdParcelas}x ${brl(c.valorParcela)}` : "à vista"}
                {c.qtdParcelas > 1 && c.parcelasRestantes > 0 && <span className="text-blue-600"> · faltam {c.parcelasRestantes}</span>}
              </p>
            </div>
          </button>
        </li>
      );
    }
    if (l.tipo === "DEBITO") {
      const m = l.movimento;
      const agendado = m.vencimento > hoje;
      return (
        <li key={`d${m.id}`}>
          <button onClick={() => setDebito(m)} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-slate-50">
            <Quadradinho cor={COR_DEBITO} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <span className="truncate">{m.descricao}</span>
                {agendado && (
                  <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">◷ agendado</span>
                )}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {dataBr(m.vencimento)} · Débito/Pix{m.conta && <> · {m.conta.nome}</>}
                {m.categoria && <> · {m.categoria.nome}</>}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-semibold text-slate-900">{brl(m.valor)}</p>
              <p className="text-xs text-slate-500">débito</p>
            </div>
          </button>
        </li>
      );
    }
    const t = l.transferencia;
    return (
      <li key={`t${t.id}`}>
        <button onClick={() => excluir(t)} title="Clique para excluir" className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-slate-50">
          <Quadradinho cor={COR_TRANSFERENCIA} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{t.descricao || "Transferência"}</p>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {dataBr(t.data)} · {t.origem.nome} → {t.destino.nome}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-semibold text-slate-600">{brl(t.valor)}</p>
            <p className="text-xs text-slate-500">transferência</p>
          </div>
        </button>
      </li>
    );
  }

  return (
    <AppShell sessao={sessao}>
      <Titulo
        acoes={
          <>
            <Button onClick={() => setForm({ aberto: true, compra: null })}>
              <RotuloAcao acao="cartao">Cartão</RotuloAcao>
            </Button>
            <Button variant="secondary" onClick={() => setNovoDebito(true)}>
              <RotuloAcao acao="saida">Débito/Pix</RotuloAcao>
            </Button>
          </>
        }
      >
        Gastos
      </Titulo>

      {/* Filtros numa linha só, acima da lista */}
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_180px_180px_auto]">
        <Input placeholder="Buscar descrição" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <Select
          value={origem}
          onChange={(e) => {
            setOrigem(e.target.value);
            setPagina(0);
          }}
          aria-label="Cartão, débito ou transferência"
        >
          <option value="">Tudo</option>
          <option value="CARTAO">Todos os cartões</option>
          {cartoes.map((c) => (
            <option key={c.id} value={`c:${c.id}`}>
              {c.nome}
            </option>
          ))}
          <option value="DEBITO">Débito/Pix</option>
          <option value="TRANSFERENCIA">Transferências</option>
        </Select>
        <Select
          value={categoriaId ?? ""}
          onChange={(e) => {
            setCategoriaId(e.target.value ? Number(e.target.value) : null);
            setPagina(0);
          }}
        >
          <option value="">Todas as categorias</option>
          {categorias
            .filter((c) => c.tipo === "DESPESA")
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
        </Select>
        <label className="flex items-center gap-2 whitespace-nowrap px-2 text-sm text-slate-600" title="Só compras no cartão">
          <input
            type="checkbox"
            checked={emAberto}
            onChange={(e) => {
              setEmAberto(e.target.checked);
              setPagina(0);
            }}
            className="h-4 w-4 accent-slate-900"
          />
          Só com parcelas a vencer
        </label>
      </div>

      {/* Período pela data do lançamento. A fatura de cada compra aparece na própria linha. */}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <label className="flex items-center gap-2">
          De
          <Input type="date" value={de} max={ate || undefined} onChange={(e) => periodo(e.target.value, ate)} className="!w-auto" aria-label="Data inicial" />
        </label>
        <label className="flex items-center gap-2">
          até
          <Input type="date" value={ate} min={de || undefined} onChange={(e) => periodo(de, e.target.value)} className="!w-auto" aria-label="Data final" />
        </label>
        <span className="flex flex-wrap gap-1.5">
          {ATALHOS.map((a) => {
            const [d, t] = a.datas();
            const ativo = de === d && ate === t;
            return (
              <button
                key={a.nome}
                type="button"
                onClick={() => periodo(d, t)}
                aria-pressed={ativo}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  ativo ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                {a.nome}
              </button>
            );
          })}
          {(de || ate) && (
            <button type="button" onClick={() => periodo("", "")} className="px-2 py-1 text-xs text-blue-600 hover:underline">
              Limpar datas
            </button>
          )}
        </span>
      </div>

      <p className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <Bolinha cor="#94a3b8" /> cartão
        </span>
        <span className="flex items-center gap-1.5">
          <Quadradinho cor={COR_DEBITO} /> débito/Pix
        </span>
        <span className="flex items-center gap-1.5">
          <Quadradinho cor={COR_TRANSFERENCIA} /> transferência entre contas
        </span>
      </p>

      <Erro mensagem={erro} />

      {dados && (
        <Cartao className="!p-0">
          {dados.itens.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Nenhum lançamento encontrado.</p>
          ) : (
            <ul className="divide-y divide-slate-100">{dados.itens.map(linha)}</ul>
          )}
          {dados.totalPaginas > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
              <span>
                {dados.totalItens} lançamentos · página {dados.pagina + 1} de {dados.totalPaginas}
              </span>
              <span className="flex gap-2">
                <Button variant="secondary" className="!px-4 !py-1.5" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>
                  Anterior
                </Button>
                <Button
                  variant="secondary"
                  className="!px-4 !py-1.5"
                  disabled={pagina + 1 >= dados.totalPaginas}
                  onClick={() => setPagina((p) => p + 1)}
                >
                  Próxima
                </Button>
              </span>
            </div>
          )}
        </Cartao>
      )}

      <FormCompra
        key={form.aberto ? (form.compra?.id ?? "nova") : "fechado"}
        aberto={form.aberto}
        compra={form.compra}
        cartoes={cartoes}
        categorias={categorias}
        onFechar={() => setForm({ aberto: false, compra: null })}
        onSalvo={() => {
          setForm({ aberto: false, compra: null });
          carregar();
        }}
        onCategoriaCriada={recarregar}
      />

      {novoDebito && (
        <FormMovimento
          key={`novo-${contas.length}`}
          tipo="DESPESA"
          modo="debito"
          movimento={null}
          contas={contas}
          categorias={categorias}
          mesSugerido={mesAtual()}
          onFechar={() => setNovoDebito(false)}
          onSalvo={() => {
            setNovoDebito(false);
            carregar();
          }}
          onCategoriaCriada={recarregar}
        />
      )}

      {debito && (
        <FormMovimento
          key={debito.id}
          tipo="DESPESA"
          movimento={debito}
          contas={contas}
          categorias={categorias}
          mesSugerido={debito.vencimento.slice(0, 7)}
          onFechar={() => setDebito(null)}
          onSalvo={() => {
            setDebito(null);
            carregar();
          }}
          onCategoriaCriada={recarregar}
        />
      )}
    </AppShell>
  );
}
