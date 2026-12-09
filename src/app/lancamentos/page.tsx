"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell, Titulo } from "@/components/app-shell";
import { FormCompra } from "@/components/form-compra";
import { Bolinha, Button, Cartao, Erro, Input, Select } from "@/components/ui";
import { Compra, listarCompras, Pagina } from "@/lib/api";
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

/** Atalhos de período (pela data da compra). Calculados na hora do clique/desenho. */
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

export default function LancamentosPage() {
  const sessao = useSessaoObrigatoria();
  const { cartoes, categorias, recarregar } = useDadosBase(!!sessao);
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [cartaoId, setCartaoId] = useState<number | null>(null);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [emAberto, setEmAberto] = useState(false);
  // Período pela data da COMPRA (yyyy-mm-dd); vazio = sem limite daquele lado.
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [pagina, setPagina] = useState(0);
  const [dados, setDados] = useState<Pagina<Compra> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState<{ aberto: boolean; compra: Compra | null }>({ aberto: false, compra: null });

  // Busca só depois de parar de digitar.
  useEffect(() => {
    const t = setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(0);
    }, 350);
    return () => clearTimeout(t);
  }, [busca]);

  const carregar = useCallback(() => {
    listarCompras({ busca: buscaAplicada, cartaoId, categoriaId, emAberto, de, ate, pagina })
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
  }, [buscaAplicada, cartaoId, categoriaId, emAberto, de, ate, pagina]);

  useEffect(() => {
    if (sessao) carregar();
  }, [sessao, carregar]);

  if (!sessao) return null;

  function periodo(novoDe: string, novoAte: string) {
    setDe(novoDe);
    setAte(novoAte);
    setPagina(0);
  }

  return (
    <AppShell sessao={sessao}>
      <Titulo acoes={<Button onClick={() => setForm({ aberto: true, compra: null })}>+ Nova compra</Button>}>Lançamentos</Titulo>

      {/* Filtros numa linha só, acima da lista */}
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_180px_180px_auto]">
        <Input placeholder="Buscar descrição" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <Select value={cartaoId ?? ""} onChange={(e) => {
            setCartaoId(e.target.value ? Number(e.target.value) : null);
            setPagina(0);
          }}>
          <option value="">Todos os cartões</option>
          {cartoes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Select>
        <Select value={categoriaId ?? ""} onChange={(e) => {
            setCategoriaId(e.target.value ? Number(e.target.value) : null);
            setPagina(0);
          }}>
          <option value="">Todas as categorias</option>
          {categorias.filter((c) => c.tipo === "DESPESA").map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 whitespace-nowrap px-2 text-sm text-slate-600">
          <input type="checkbox" checked={emAberto} onChange={(e) => {
              setEmAberto(e.target.checked);
              setPagina(0);
            }} className="h-4 w-4 accent-slate-900" />
          Só com parcelas a vencer
        </label>
      </div>

      {/* Período pela data da compra. A fatura de cada uma aparece na própria linha. */}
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

      <Erro mensagem={erro} />

      {dados && (
        <Cartao className="!p-0">
          {dados.itens.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Nenhuma compra encontrada.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {dados.itens.map((c) => (
                <li key={c.id}>
                  <button onClick={() => setForm({ aberto: true, compra: c })} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-slate-50">
                    <Bolinha cor={c.cartao.cor} className="h-3 w-3" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                        <span className="truncate">{c.descricao}</span>
                        {c.recorrenciaId != null && (
                          <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700" title="Lançada por uma recorrência">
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
              ))}
            </ul>
          )}
          {dados.totalPaginas > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
              <span>
                {dados.totalItens} compras · página {dados.pagina + 1} de {dados.totalPaginas}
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
    </AppShell>
  );
}
