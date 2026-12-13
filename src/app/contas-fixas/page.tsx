"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { AppShell, Titulo } from "@/components/app-shell";
import { SelectConta } from "@/components/orcamento";
import { SeletorCategoria } from "@/components/seletor-categoria";
import { Bolinha, Button, Campo, Cartao, Erro, Input, InputValor, Modal, Select } from "@/components/ui";
import {
  atualizarContaFixa,
  Categoria,
  Compra,
  Conta,
  ContaFixa,
  ContaFixaRequest,
  criarContaFixa,
  excluirContaFixa,
  listarCompras,
  listarContas,
  listarContasFixas,
  listarRecorrencias,
  Recorrencia,
  TipoMovimento,
} from "@/lib/api";
import { brl, lerValor, mesAtual, mesCurto, valorParaInput } from "@/lib/format";
import { useDadosBase } from "@/lib/use-dados-base";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

/** Receitas e despesas que se repetem todo mês (salário, aluguel, luz...). */
export default function ContasFixasPage() {
  const sessao = useSessaoObrigatoria();
  const { categorias, recarregar } = useDadosBase(!!sessao);
  const [lista, setLista] = useState<ContaFixa[] | null>(null);
  const [contas, setContas] = useState<Conta[]>([]);
  const [recorrentesFixas, setRecorrentesFixas] = useState<Recorrencia[] | null>(null);
  const [comprasFixas, setComprasFixas] = useState<Compra[] | null>(null);
  const [editando, setEditando] = useState<ContaFixa | "nova" | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function carregar() {
    listarContasFixas().then(setLista).catch((e) => setErro(e.message));
    listarContas().then(setContas).catch(() => setContas([]));
  }

  // Despesas fixas que estão no cartão: recorrências fixas em vigor e compras marcadas "fixa"
  // com parcela a vencer. Só para ver - editam-se em Recorrentes e Lançamentos.
  useEffect(() => {
    if (!sessao) return;
    listarRecorrencias()
      .then((rs) => setRecorrentesFixas(rs.filter((r) => r.fixa && r.ativa && !r.encerrada)))
      .catch(() => setRecorrentesFixas([]));
    (async () => {
      const todas: Compra[] = [];
      for (let pagina = 0; ; pagina++) {
        const p = await listarCompras({ fixas: true, emAberto: true, pagina });
        // Filtra aqui também: um backend sem o parâmetro `fixas` devolve todas as compras.
        todas.push(...p.itens.filter((c) => c.fixa && c.recorrenciaId == null));
        if (pagina + 1 >= p.totalPaginas) break;
      }
      return todas;
    })()
      .then(setComprasFixas)
      .catch(() => setComprasFixas([]));
  }, [sessao]);

  useEffect(() => {
    if (sessao) carregar();
  }, [sessao]);

  if (!sessao) return null;

  const ativas = (lista ?? []).filter((f) => f.ativa);
  const receitas = ativas.filter((f) => f.tipo === "RECEITA").reduce((s, f) => s + f.valor, 0);
  const despesas = ativas.filter((f) => f.tipo === "DESPESA").reduce((s, f) => s + f.valor, 0);
  const qtd = (tipo: TipoMovimento) => ativas.filter((f) => f.tipo === tipo).length;
  const fixasCartao = totalFixasNoCartao(recorrentesFixas, comprasFixas);

  const grupo = (tipo: TipoMovimento, titulo: string, total: number) => {
    const itens = (lista ?? []).filter((f) => f.tipo === tipo);
    return (
      <Cartao className="!p-0">
        <h2 className="flex items-baseline justify-between gap-3 px-5 pt-4 text-sm font-semibold text-slate-900">
          {titulo}
          <span className={tipo === "RECEITA" ? "text-emerald-700" : "text-slate-900"}>{brl(total)}</span>
        </h2>
        <ul className="mt-2 divide-y divide-slate-100">
          {itens.map((f) => (
            <li key={f.id}>
              <button onClick={() => setEditando(f)} className={`flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50 ${f.ativa ? "" : "opacity-60"}`}>
                <span className="w-14 shrink-0 text-xs text-slate-500">dia {f.diaVencimento}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-900">{f.descricao}</span>
                  <span className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                    {f.categoria && <Bolinha cor={f.categoria.cor} />}
                    {[f.categoria?.nome, f.conta?.nome ?? "conta padrão", f.fim ? `até ${mesCurto(f.fim)}` : null, f.ativa ? null : "pausada"]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className={`shrink-0 text-sm ${tipo === "RECEITA" ? "text-emerald-700" : "text-slate-900"}`}>{brl(f.valor)}</span>
              </button>
            </li>
          ))}
          {itens.length === 0 && <li className="px-5 py-3 text-sm text-slate-400">Nenhuma.</li>}
        </ul>
      </Cartao>
    );
  };

  return (
    <AppShell sessao={sessao}>
      <Titulo acoes={<Button onClick={() => setEditando("nova")}>+ Nova conta fixa</Button>}>Contas fixas</Titulo>
      {!editando && <Erro mensagem={erro} />}
      <p className="mb-4 text-sm text-slate-500">
        Cadastre uma vez: todo mês ela aparece em Meu mês como pendente, esperando o “Paguei”/“Recebi”.
      </p>
      {lista && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Cartao>
            <p className="text-xs font-medium text-slate-500">Receitas por mês</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-700">{brl(receitas)}</p>
            <p className="mt-1 text-xs text-slate-500">{qtd("RECEITA")} ativa(s)</p>
          </Cartao>
          <Cartao>
            <p className="text-xs font-medium text-slate-500">Despesas por mês</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{brl(despesas)}</p>
            <p className="mt-1 text-xs text-slate-500">{qtd("DESPESA")} ativa(s)</p>
          </Cartao>
          <Cartao>
            <p className="text-xs font-medium text-slate-500">Fixas no cartão</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{fixasCartao != null ? brl(fixasCartao) : "—"}</p>
            <p className="mt-1 text-xs text-slate-500">por mês · já nas faturas</p>
          </Cartao>
          {/* Mesma conta do "Custo fixo do mês" do Orçamento: despesas fixas da conta + fixas no cartão. */}
          <Cartao className="!border-slate-300 !bg-slate-50">
            <p className="text-xs font-medium text-slate-500">Total das fixas</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{fixasCartao != null ? brl(despesas + fixasCartao) : "—"}</p>
            <p className={`mt-1 text-xs ${fixasCartao != null && receitas - despesas - fixasCartao < 0 ? "text-red-700" : "text-slate-500"}`}>
              {fixasCartao != null ? `despesas + cartão · sobra ${brl(receitas - despesas - fixasCartao)} das receitas` : "despesas + cartão"}
            </p>
          </Cartao>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        {grupo("RECEITA", "Receitas", receitas)}
        {grupo("DESPESA", "Despesas", despesas)}
      </div>
      <FixasNoCartao recorrentes={recorrentesFixas} compras={comprasFixas} />

      {editando && (
        <FormContaFixa
          key={editando === "nova" ? "nova" : editando.id}
          fixa={editando === "nova" ? null : editando}
          contas={contas}
          categorias={categorias}
          onCategoriaCriada={recarregar}
          onFechar={() => setEditando(null)}
          onSalvo={() => {
            setEditando(null);
            carregar();
          }}
        />
      )}
    </AppShell>
  );
}

/** Por mês: recorrência pelo valor mensal (anual / 12), compra pelo valor da parcela. null = carregando. */
function totalFixasNoCartao(recorrentes: Recorrencia[] | null, compras: Compra[] | null): number | null {
  if (!recorrentes || !compras) return null;
  return recorrentes.reduce((s, r) => s + r.valorMensal, 0) + compras.reduce((s, c) => s + c.valorParcela, 0);
}

/** Recorrências e compras de cartão marcadas como despesa fixa. Ficam fora dos totais acima:
 * o valor já entra na fatura (igual a "Fixas no cartão" do Orçamento). */
function FixasNoCartao({ recorrentes, compras }: { recorrentes: Recorrencia[] | null; compras: Compra[] | null }) {
  const total = totalFixasNoCartao(recorrentes, compras);
  if (!recorrentes || !compras || total == null) return null;

  const linha = (key: string, href: string, descricao: string, detalhe: (string | null)[], cartao: Compra["cartao"], valor: number) => (
    <li key={key}>
      <Link href={href} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-slate-900">{descricao}</span>
          <span className="flex items-center gap-1.5 truncate text-xs text-slate-500">
            <Bolinha cor={cartao.cor} />
            {[cartao.nome, ...detalhe].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="shrink-0 text-sm text-slate-900">{brl(valor)}</span>
      </Link>
    </li>
  );

  return (
    <Cartao className="mt-5 !p-0">
      <h2 className="flex items-baseline justify-between gap-3 px-5 pt-4 text-sm font-semibold text-slate-900">
        Fixas no cartão
        <span>{brl(total)}</span>
      </h2>
      <p className="px-5 text-xs text-slate-500">
        Recorrências e compras marcadas como despesa fixa. Já estão nas faturas, por isso ficam fora dos totais de despesas.
      </p>
      <ul className="mt-2 divide-y divide-slate-100">
        {recorrentes.map((r) =>
          linha(
            `r${r.id}`,
            "/recorrentes",
            r.descricao,
            [r.periodicidade === "ANUAL" ? `anual de ${brl(r.valor)}` : "recorrente mensal", r.dataFim ? `até ${mesCurto(r.dataFim.slice(0, 7))}` : null],
            r.cartao,
            r.valorMensal,
          ),
        )}
        {compras.map((c) =>
          linha(
            `c${c.id}`,
            "/lancamentos",
            c.descricao,
            [c.qtdParcelas > 1 ? `${c.parcelasRestantes} de ${c.qtdParcelas} parcelas a vencer` : "à vista", `até ${mesCurto(c.ultimaFatura.slice(0, 7))}`],
            c.cartao,
            c.valorParcela,
          ),
        )}
        {recorrentes.length + compras.length === 0 && (
          <li className="px-5 py-3 text-sm text-slate-400">Nenhuma. Marque “Despesa fixa” numa compra parcelada ou numa assinatura do cartão.</li>
        )}
      </ul>
    </Cartao>
  );
}

function FormContaFixa({
  fixa,
  contas,
  categorias,
  onCategoriaCriada,
  onFechar,
  onSalvo,
}: {
  fixa: ContaFixa | null;
  contas: Conta[];
  categorias: Categoria[];
  onCategoriaCriada: () => void;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const [tipo, setTipo] = useState<TipoMovimento>(fixa?.tipo ?? "DESPESA");
  const [descricao, setDescricao] = useState(fixa?.descricao ?? "");
  const [valor, setValor] = useState(fixa ? valorParaInput(fixa.valor) : "");
  const [dia, setDia] = useState(fixa ? String(fixa.diaVencimento) : "");
  const [categoriaId, setCategoriaId] = useState<number | "">(fixa?.categoria?.id ?? "");
  const [contaId, setContaId] = useState<number | "">(fixa?.conta?.id ?? "");
  const [inicio, setInicio] = useState(fixa?.inicio ?? mesAtual());
  const [fim, setFim] = useState(fixa?.fim ?? "");
  const [ativa, setAtiva] = useState(fixa?.ativa ?? true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const v = lerValor(valor);
    if (!v || v <= 0) return setErro("Informe um valor válido.");
    const req: ContaFixaRequest = {
      tipo,
      descricao: descricao.trim(),
      categoriaId: categoriaId === "" ? null : categoriaId,
      valor: v,
      diaVencimento: Number(dia),
      contaId: contaId === "" ? null : contaId,
      inicio,
      fim: fim || null,
      ativa,
    };
    setSalvando(true);
    setErro(null);
    try {
      if (fixa) await atualizarContaFixa(fixa.id, req);
      else await criarContaFixa(req);
      onSalvo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar.");
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!fixa || !confirm(`Excluir a conta fixa "${fixa.descricao}"? Os meses já pagos continuam; os pendentes dos próximos meses somem.`)) return;
    setSalvando(true);
    try {
      await excluirContaFixa(fixa.id);
      onSalvo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível excluir.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={fixa ? "Editar conta fixa" : "Nova conta fixa"} aberto onFechar={onFechar}>
      <form onSubmit={salvar} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Tipo">
            <Select
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value as TipoMovimento);
                setCategoriaId("");
              }}
              disabled={!!fixa}
            >
              <option value="DESPESA">Despesa</option>
              <option value="RECEITA">Receita</option>
            </Select>
          </Campo>
          <Campo label="Descrição">
            <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} required maxLength={160} placeholder="Ex.: Aluguel" autoFocus />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Valor (R$)" dica="Valor de cada mês">
            <InputValor value={valor} onChange={setValor} required />
          </Campo>
          <Campo label="Dia do vencimento">
            <Input type="number" min={1} max={31} value={dia} onChange={(e) => setDia(e.target.value)} required />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Categoria">
            <SeletorCategoria
              valor={categoriaId}
              categorias={categorias}
              tipo={tipo === "RECEITA" ? "RECEITA" : "DESPESA"}
              onChange={setCategoriaId}
              onCriada={onCategoriaCriada}
            />
          </Campo>
          <Campo label="Conta">
            <SelectConta contas={contas} valor={contaId} onChange={setContaId} vazio="Conta padrão" />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="A partir de">
            <Input type="month" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
          </Campo>
          <Campo label="Até (opcional)">
            <Input type="month" value={fim} onChange={(e) => setFim(e.target.value)} min={inicio} />
          </Campo>
        </div>
        {fixa && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={ativa} onChange={(e) => setAtiva(e.target.checked)} className="h-4 w-4 accent-slate-900" />
            Ativa (pausada não gera os próximos meses)
          </label>
        )}
        {fixa && <p className="text-xs text-slate-400">Mudanças valem daqui para frente: os meses ainda não pagos acompanham; os pagos ficam como estão.</p>}
        <Erro mensagem={erro} />
        <div className="flex items-center justify-between gap-2 pt-1">
          {fixa ? (
            <Button type="button" variant="danger" onClick={excluir} disabled={salvando}>
              Excluir
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
